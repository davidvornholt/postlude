/**
 * Writes the day in brief, and on a Sunday the week's note with it in the same
 * answer, with Claude Opus 5.6 through the Claude API.
 *
 * The endpoint is fixed here rather than taken from the environment, so a
 * stray `ANTHROPIC_BASE_URL` can't send the journal text anywhere else.
 *
 * No failure that reaches the log or the page carries the prompt, the journal
 * text, the answer, or a credential.
 */

import Anthropic from '@anthropic-ai/sdk';
import {
  Data,
  Duration,
  Effect,
  Layer,
  Option,
  Redacted,
  Schedule,
  Schema,
} from 'effect';

import { agentNotePromptOf } from '../agent-note-prompt.ts';
import { dayBriefTextOf, weekNoteTextOf } from '../agent-note-text.ts';
import { AgentNoteGenerationError } from '../errors/journal-errors.ts';
import { notConfiguredMessage } from '../evening-messages.ts';
import {
  AgentNoteGenerator,
  type AgentNoteInput,
} from './agent-note-generator.ts';

const requestedModel = 'claude-opus-5-6';

/**
 * Lets the API retry a policy decline on the fallback model it picks for the
 * kind of decline, so the texts don't fail on a false refusal.
 */
const serverSideFallbackBeta = 'server-side-fallback-2026-07-01';

/** Display names for the requested model and the fallbacks the API allows it. */
const modelNames = new Map([
  [requestedModel, 'Claude Opus 5.6'],
  ['claude-opus-5-5', 'Claude Opus 5.5'],
  ['claude-opus-5', 'Claude Opus 5'],
  ['claude-opus-4-8', 'Claude Opus 4.8'],
]);

const modelNameOf = (model: string) => modelNames.get(model) ?? model;

/**
 * High effort, because the week's note looks for patterns across four weeks,
 * which is where more thinking pays.
 */
const effort = 'high';

/**
 * Room for the thinking high effort does and for both texts, which at their
 * character limits take about 3,000 tokens in German.
 */
const outputTokens = 32_000;

/**
 * How long one attempt may take. Thinking at high effort and writing both
 * texts can take several minutes. The request isn't streamed, so an attempt
 * stays under the ten minutes the API allows a request that isn't, and two
 * attempts with the wait between them still finish inside `agentNoteTimeout`.
 */
const attemptMinutes = 9;
const attemptTimeout = Duration.minutes(attemptMinutes);

const retrySchedule = Schedule.max([
  Schedule.exponential(Duration.seconds(2)),
  Schedule.recurs(1),
]);

const text = { type: 'string' } as const;

/** The answer's shape, which the API holds the model to. */
const answerFormatOf = (withNote: boolean) =>
  ({
    type: 'json_schema',
    schema: {
      type: 'object',
      properties: withNote ? { note: text, brief: text } : { brief: text },
      required: withNote ? ['note', 'brief'] : ['brief'],
      additionalProperties: false,
    },
  }) as const;

const decodeAnswer = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      note: Schema.optionalKey(Schema.String),
      brief: Schema.String,
    }),
  ),
);

export const accessDeniedMessage =
  'The model service refused access, so nothing was written. Its spending limit may have been reached, or its credentials need attention.';
export const requestFailedMessage =
  'The model service could not answer just now. Ask again to retry.';
export const unusableAnswerMessage =
  "The model's answer could not be used. Ask again to retry.";

export type MessageRequest =
  Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

/** Sends one Messages request; the signal aborts it. */
export type CreateMessage = (
  request: MessageRequest,
  signal: AbortSignal,
) => Promise<Anthropic.Beta.BetaMessage>;

/**
 * What of a failed request may be logged. An SDK error can echo the request,
 * so only its name, HTTP status and request ID are kept, which are enough to
 * find the request in the Claude Console.
 */
type FailureSummary = {
  readonly name: string;
  readonly status: number | null;
  readonly requestId: string | null;
};

type FailureKind = 'refused' | 'transient' | 'failed';

class RequestFailure extends Data.TaggedError('RequestFailure')<{
  readonly kind: FailureKind;
  readonly summary: FailureSummary;
}> {}

/**
 * The SDK wraps errors from opening the request as `APIConnectionError`, but a
 * connection lost while the answer is read reaches us unwrapped. Bun reports
 * that as an error with this code, whether the server reset the connection or
 * closed it early, mid-body or mid-chunk.
 */
const connectionLostWhileReading = (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === 'ECONNRESET';

const kindOf = (error: unknown): FailureKind => {
  if (
    error instanceof Anthropic.AuthenticationError ||
    error instanceof Anthropic.PermissionDeniedError ||
    // A billing refusal is a 402. Its subclasses for specific error codes
    // carry their own names.
    error instanceof Anthropic.PaymentRequiredError
  ) {
    return 'refused';
  }
  if (
    error instanceof Anthropic.RateLimitError ||
    error instanceof Anthropic.InternalServerError ||
    error instanceof Anthropic.APIConnectionError ||
    error instanceof Anthropic.RequestTimeoutError ||
    connectionLostWhileReading(error)
  ) {
    return 'transient';
  }
  return 'failed';
};

const failureOf = (error: unknown) =>
  new RequestFailure({
    kind: kindOf(error),
    summary: {
      name: error instanceof Error ? error.name : typeof error,
      status:
        error instanceof Anthropic.APIError && error.status !== undefined
          ? error.status
          : null,
      requestId:
        error instanceof Anthropic.APIError ? (error.requestID ?? null) : null,
    },
  });

const attemptTimedOut = new RequestFailure({
  kind: 'transient',
  summary: { name: 'TimeoutError', status: null, requestId: null },
});

const generationErrorOf = (failure: RequestFailure) =>
  new AgentNoteGenerationError({
    message:
      failure.kind === 'refused' ? accessDeniedMessage : requestFailedMessage,
    cause: failure.summary,
  });

const requestOf = (input: AgentNoteInput): MessageRequest => {
  const prompt = agentNotePromptOf(input);
  return {
    model: requestedModel,
    max_tokens: outputTokens,
    thinking: { type: 'adaptive' },
    output_config: { effort, format: answerFormatOf(input.week !== null) },
    system: prompt.system,
    messages: [
      { role: 'user', content: [{ type: 'text', text: prompt.data }] },
    ],
    betas: [serverSideFallbackBeta],
    fallbacks: 'default',
  };
};

/**
 * The texts of a finished turn. A refusal, which the fallback model declined too, or an answer cut off by
 * the token cap gives none. A fallback that took over mid-answer leaves no
 * part of the declined answer in a response that isn't streamed, so every text
 * block is the answering model's.
 */
const textsOf = (response: Anthropic.Beta.BetaMessage) => {
  if (response.stop_reason !== 'end_turn') {
    return;
  }
  const answer = response.content
    .flatMap((block) => (block.type === 'text' ? [block.text] : []))
    .join('');
  return Option.getOrUndefined(decodeAnswer(answer));
};

/** The answer as Postlude stores it, if every text asked for is usable. */
const draftOf = (response: Anthropic.Beta.BetaMessage, withNote: boolean) => {
  const texts = textsOf(response);
  const weekNote = withNote ? weekNoteTextOf(texts?.note ?? '') : null;
  const brief = dayBriefTextOf(texts?.brief ?? '');
  return weekNote === undefined || brief === undefined
    ? Effect.fail(
        new AgentNoteGenerationError({
          message: unusableAnswerMessage,
          cause: { stopReason: response.stop_reason },
        }),
      )
    : Effect.succeed({ weekNote, brief, model: modelNameOf(response.model) });
};

export const claudeAgentNoteGenerator = (createMessage: CreateMessage) =>
  AgentNoteGenerator.of({
    generate: (input) =>
      Effect.tryPromise({
        try: (signal) => createMessage(requestOf(input), signal),
        catch: failureOf,
      }).pipe(
        Effect.timeoutOrElse({
          duration: attemptTimeout,
          orElse: () => Effect.fail(attemptTimedOut),
        }),
        Effect.retry({
          schedule: retrySchedule,
          while: (failure) => failure.kind === 'transient',
        }),
        Effect.mapError(generationErrorOf),
        Effect.flatMap((response) => draftOf(response, input.week !== null)),
      ),
  });

export const agentNoteGeneratorFor = (
  apiKey: Redacted.Redacted<string> | undefined,
  createMessageWith: (apiKey: Redacted.Redacted<string>) => CreateMessage,
) =>
  apiKey === undefined
    ? AgentNoteGenerator.of({
        generate: () =>
          Effect.fail(
            new AgentNoteGenerationError({ message: notConfiguredMessage }),
          ),
      })
    : claudeAgentNoteGenerator(createMessageWith(apiKey));

/** The Claude API itself; see the module comment. */
const apiBaseUrl = 'https://api.anthropic.com';

/** Sends through the Anthropic SDK; tests pass a `fetch` for the network. */
export const claudeCreateMessage = (
  apiKey: Redacted.Redacted<string>,
  fetch?: typeof globalThis.fetch,
): CreateMessage => {
  const client = new Anthropic({
    apiKey: Redacted.value(apiKey),
    baseURL: apiBaseUrl,
    // Effect owns the retries; the SDK's timeout matches one attempt.
    maxRetries: 0,
    timeout: Duration.toMillis(attemptTimeout),
    // `ANTHROPIC_LOG=debug` would log each request, journal text included.
    logLevel: 'warn',
    fetch,
  });
  return (request, signal) => client.beta.messages.create(request, { signal });
};

/**
 * The production generator. The environment is read when the journal runtime
 * is built, not when this module is imported.
 */
export const agentNoteGeneratorLayer = Layer.effect(
  AgentNoteGenerator,
  Effect.promise(() => import('#/shared/env.ts')).pipe(
    Effect.map(({ env }) =>
      agentNoteGeneratorFor(
        env.ANTHROPIC_API_KEY === undefined
          ? undefined
          : Redacted.make(env.ANTHROPIC_API_KEY),
        claudeCreateMessage,
      ),
    ),
  ),
);
