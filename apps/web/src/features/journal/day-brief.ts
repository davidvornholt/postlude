/**
 * The day in brief, as the calendar and the memories of earlier years show it:
 * the text an agent wrote when the day was closed, and the language it is in.
 */

import { agentTextLanguage } from './journal-language.ts';
import type { EntryPreview } from './schemas/entry-preview.ts';

export type DayBrief = {
  readonly text: string;
  /** The text's language, for its `lang` attribute. */
  readonly lang: string;
};

/** `{ brief }` for a day that has a brief, to spread into its view. */
export const dayBriefFieldOf = (
  entry: EntryPreview,
): { readonly brief?: DayBrief } =>
  entry.brief === undefined
    ? {}
    : {
        brief: {
          text: entry.brief,
          lang: agentTextLanguage(entry.journalMarkdown.trim() === ''),
        },
      };
