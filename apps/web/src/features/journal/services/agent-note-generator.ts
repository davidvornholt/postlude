/**
 * The seam where the day in brief and the week's note are written.
 *
 * Postlude decides when they are needed and stores what comes back.
 * `AgentNotes` asks for a day's texts when the day is closed and when David
 * asks for new ones, and hands this service everything they may be written
 * from. Every day gets a brief. A Sunday also gets the note on its week.
 * Writing it, with whichever model and prompt, belongs to the implementation
 * behind this service and to nothing else.
 *
 * An implementation:
 *
 * - provides a layer for `AgentNoteGenerator`;
 * - returns the texts as plain text and names the model that wrote them;
 * - fails with `AgentNoteGenerationError`, whose message is shown to David, so
 *   it says what went wrong without credentials, prompts, or journal text;
 * - finishes within `agentNoteTimeout`, after which the request is recorded as
 *   failed and its result, if it ever arrives, is dropped.
 *
 * It runs after the request that asked for it has returned, so nothing waits on
 * it, and a newer request for the same day supersedes it.
 */

import { Context, Duration, type Effect } from 'effect';

import type { AgentNoteGenerationError } from '../errors/journal-errors.ts';
import {
  agentNoteTimeoutMinutes,
  type WrapArea,
} from '../schemas/agent-area.ts';
import type { DayOverview } from '../schemas/day-overview.ts';
import type { DayRating } from '../schemas/day-rating.ts';
import type { JournalEntry } from '../schemas/entry.ts';
import { daysPerWeek } from '../week.ts';

/** How long one request may take before it counts as failed. */
export const agentNoteTimeout = Duration.minutes(agentNoteTimeoutMinutes);

/** How many weeks before its own the week's note is given, to compare with. */
const earlierWeeks = 3;
export const weekNoteEarlierDays = earlierWeeks * daysPerWeek;

/** A day before the one being closed, as the week's note is given it. */
export type EarlierDay = DayOverview & {
  /** The day in brief written when the day was closed, or null without one. */
  readonly brief: string | null;
};

/** A day of the note's own week, which goes in with what David wrote on it. */
export type EarlierWeekDay = EarlierDay & {
  readonly journalMarkdown: string;
};

/** What the week's note is written from, besides its Sunday. */
export type WeekInput = {
  /** Monday to Saturday. */
  readonly days: ReadonlyArray<EarlierWeekDay>;
  /** The days of the weeks before, oldest first. */
  readonly daysBefore: ReadonlyArray<EarlierDay>;
};

/** Everything a day's texts may be written from, read together. */
export type AgentNoteInput = {
  readonly date: string;
  /** The day's entry; an empty one, revision 0, if David wrote nothing. */
  readonly entry: JournalEntry;
  readonly rating: DayRating;
  /** The /wrap metrics and report; all null if /wrap hasn't run for the day. */
  readonly wrap: WrapArea;
  readonly dayReport: string | null;
  /** The week that ends with this day; null on a day that gets only a brief. */
  readonly week: WeekInput | null;
};

/** Plain text: the page shows both as written, without rendering markup. */
export type AgentNoteDraft = {
  /** What the agent has to say to David about the week; null without `week`. */
  readonly weekNote: string | null;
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
>()('journal/AgentNoteGenerator') {}
