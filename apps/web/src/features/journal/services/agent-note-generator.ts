/**
 * The seam where the agent note and the day in brief are written.
 *
 * Postlude decides when a note is needed and stores what comes back.
 * `AgentNotes` asks for a note when a day is closed and when David asks for a
 * new one, and hands this service everything the note may be written from.
 * Writing it, with whichever model and prompt, belongs to the implementation
 * behind this service and to nothing else.
 *
 * An implementation:
 *
 * - provides a layer for `AgentNoteGenerator`;
 * - returns the note and the brief as plain text and names the model that
 *   wrote them;
 * - fails with `AgentNoteGenerationError`, whose message is shown to David, so
 *   it says what went wrong without credentials, prompts, or journal text;
 * - finishes within `agentNoteTimeout`, after which the request is recorded as
 *   failed and its result, if it ever arrives, is dropped.
 *
 * It runs after the request that asked for it has returned, so nothing waits on
 * it, and a newer request for the same day supersedes it.
 */

import { Context, Duration, Effect, Layer } from 'effect';

import { AgentNoteGenerationError } from '../errors/journal-errors.ts';
import { notConfiguredMessage } from '../evening-messages.ts';
import {
  agentNoteTimeoutMinutes,
  type WrapArea,
} from '../schemas/agent-area.ts';
import type { DayOverview } from '../schemas/day-overview.ts';
import type { DayRating } from '../schemas/day-rating.ts';
import type { JournalEntry } from '../schemas/entry.ts';

/** How long one note may take before it counts as failed. */
export const agentNoteTimeout = Duration.minutes(agentNoteTimeoutMinutes);

/** How many earlier days a note is given, for the trends it may mention. */
export const agentNoteHistoryDays = 14;

/** A day before the note's, as the note is given it. */
export type EarlierDay = DayOverview & {
  /** The day in brief written when the day was closed, or null without one. */
  readonly brief: string | null;
};

/** Everything a note may be written from, read together for one day. */
export type AgentNoteInput = {
  readonly date: string;
  /** The day's entry; an empty one, revision 0, if David wrote nothing. */
  readonly entry: JournalEntry;
  readonly rating: DayRating;
  /** The /wrap metrics and report; all null if /wrap hasn't run for the day. */
  readonly wrap: WrapArea;
  readonly dayReport: string | null;
  /** The days before, oldest first, with their briefs but no other prose. */
  readonly history: ReadonlyArray<EarlierDay>;
};

/** Plain text: the page shows both as written, without rendering markup. */
export type AgentNoteDraft = {
  /** What the agent has to say to David about the day. */
  readonly note: string;
  /** A short account of the day, for reading it again years later. */
  readonly brief: string;
  /** The model that wrote both, as the page should name it. */
  readonly model: string;
};

export class AgentNoteGenerator extends Context.Service<
  AgentNoteGenerator,
  {
    readonly generate: (
      input: AgentNoteInput,
    ) => Effect.Effect<AgentNoteDraft, AgentNoteGenerationError>;
  }
>()('journal/AgentNoteGenerator') {
  static readonly notConfigured = Layer.succeed(
    AgentNoteGenerator,
    AgentNoteGenerator.of({
      generate: () =>
        Effect.fail(
          new AgentNoteGenerationError({ message: notConfiguredMessage }),
        ),
    }),
  );
}
