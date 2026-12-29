/**
 * How the texts an agent writes about a closed day stand, in words.
 *
 * A text being written says so, and the page looks again on its own. One the
 * writing has moved past says so and offers a new one, and one that couldn't be
 * written gives the reason. Until a model is set up every request ends that
 * way, and that case has calmer words of its own, because nothing is wrong with
 * the day.
 */

import { notConfiguredMessage } from './evening-messages.ts';
import type { AgentNoteView } from './schemas/agent-area.ts';

/** What a state says, and what asking again is called where a closed day offers it. */
export type AgentState = { readonly line?: string; readonly action?: string };

const notSetUpLine =
  'No agent is set up to write about your days yet. Once one is, ask for it here.';

const failedState = (note: AgentNoteView, text: string): AgentState =>
  note.error === notConfiguredMessage
    ? { line: notSetUpLine, action: `Ask for a ${text}` }
    : {
        line: note.error ?? `The ${text} could not be written.`,
        action: `Ask for a new ${text}`,
      };

/** A day opened again has no way to ask, because closing it asks anyway. */
const staleLine = (line: string, closed: boolean) =>
  closed ? line : `${line} Close the day again for a new one.`;

/** How the day in brief stands, on a day that gets nothing else. */
export const briefStateOf = (
  note: AgentNoteView,
  closed: boolean,
): AgentState => {
  // The oldest closed days have a note from before briefs existed.
  const missing: AgentState =
    closed && note.brief === null
      ? { line: 'This day has no brief yet.', action: 'Ask for a brief' }
      : {};
  switch (note.status) {
    case 'pending':
      return {
        line: 'An agent is writing this day in brief. It appears at the top of the day when it is done.',
      };
    case 'failed':
      return failedState(note, 'brief');
    case 'stale':
      return note.brief === null
        ? missing
        : {
            line: staleLine(
              'The writing changed after the day in brief was written.',
              closed,
            ),
            action: 'Ask for a new brief',
          };
    default:
      return missing;
  }
};

/** How the week's note stands, on the Sunday that ends the week. */
export const weekNoteStateOf = (
  note: AgentNoteView,
  closed: boolean,
): AgentState => {
  switch (note.status) {
    case 'pending':
      return {
        line: 'An agent is writing a note on this week. It appears here when it is done.',
      };
    case 'failed':
      return failedState(note, 'note');
    default:
      if (note.weekNote === null) {
        return {
          line: closed
            ? 'This week has no note yet.'
            : 'When you close this Sunday, an agent writes a note on the week from your writing, your ratings and what was measured.',
          action: 'Ask for a note',
        };
      }
      return note.status === 'stale'
        ? {
            line: staleLine(
              note.weekMovedOn
                ? 'Another day of this week was closed after this note was written.'
                : 'The writing changed after this note was written.',
              closed,
            ),
            action: 'Ask for a new note',
          }
        : {};
  }
};
