/**
 * What the journal's service boundary is allowed to fail with.
 *
 * Errors are split by what the reader can do about them rather than by what went
 * wrong underneath. A read failure is worth retrying. A validation failure
 * needs a correction. A database write failure means words were not saved and
 * may clear on another attempt.
 *
 * `message` is written to be shown. A database error underneath carries a
 * connection string and a statement, neither of which belongs on a page or in a
 * response, so the cause is logged and the message is not built from it.
 */

import { Schema } from 'effect';

export const journalWriteMessage =
  'This entry could not be saved. Your words are still here; check your connection.';
export const journalWriteConflictMessage =
  'This day was changed somewhere else, so your latest words are not saved yet. They are still on this page.';

export class JournalReadError extends Schema.TaggedError<JournalReadError>()(
  'JournalReadError',
  { message: Schema.String, cause: Schema.Defect() },
) {}

export class JournalWriteError extends Schema.TaggedError<JournalWriteError>()(
  'JournalWriteError',
  { message: Schema.String, cause: Schema.Defect() },
) {}

export class JournalWriteConflictError extends Schema.TaggedError<JournalWriteConflictError>()(
  'JournalWriteConflictError',
  { message: Schema.String },
) {}

export class JournalValidationError extends Schema.TaggedError<JournalValidationError>()(
  'JournalValidationError',
  { message: Schema.String, cause: Schema.optionalKey(Schema.Defect()) },
) {}

export const journalReadError = (cause: unknown): JournalReadError =>
  new JournalReadError({
    message: 'The journal could not be read. Trying again usually works.',
    cause,
  });

export const journalWriteError = (cause: unknown): JournalWriteError =>
  new JournalWriteError({
    message: journalWriteMessage,
    cause,
  });

export const journalWriteConflictError = (): JournalWriteConflictError =>
  new JournalWriteConflictError({
    message: journalWriteConflictMessage,
  });

/**
 * Why an agent note wasn't written. The message is stored and shown on the
 * day's page, so it must not carry credentials, prompts, or journal text.
 */
export class AgentNoteGenerationError extends Schema.TaggedError<AgentNoteGenerationError>()(
  'AgentNoteGenerationError',
  { message: Schema.String, cause: Schema.optionalKey(Schema.Defect()) },
) {}
