/**
 * What Insights says about a range of days: a list of questions, each with a
 * plain answer, what the answer rests on, and pictures of the days behind it.
 *
 * A finding is worked out on the server (`findings.ts`) and sent whole, so the
 * browser draws it without reading a single day. Its pictures are windows, the
 * journal's mark for a day: one small window a day, its light coloured by the
 * energy the day was rated at and standing as high as the value shown.
 */

import type { JournalDate } from '../journal-day.ts';

/** A window's light: not rated, or the low, middle or high step of energy. */
export type LightCode = 'n' | 'l' | 'm' | 'h';

/** A window's light stands at one of these heights, from none to full. */
export const fillSteps = 10;

/** One labelled group of days, each a window. */
export type WindowRow = {
  readonly label: string;
  /** How many days the row holds, as said beside its label: "57 days". */
  readonly count: string;
  /** The group's own figure, such as "22:48" or "fresh on 13 of 27". */
  readonly value: string;
  /** One letter a day, the day's light. */
  readonly lights: string;
  /** One character a day, the height of its light in base 36 of `fillSteps`. */
  readonly fills: string;
};

/** A day named on its own, linked to its page. */
export type NamedDay = {
  readonly date: JournalDate;
  /** The date as the range needs it said: "Jun 12", or with its year. */
  readonly label: string;
  /** What makes the day worth naming: "912 words", "closed 01:35". */
  readonly note: string;
  readonly light: LightCode;
  /** How many slats the day's window lights, none for a day not written. */
  readonly slats: number;
};

export type WordNote = {
  /** The word as it was written most often. */
  readonly word: string;
  readonly note: string;
};

export type WordList = {
  readonly heading: string;
  readonly caption: string;
  readonly words: ReadonlyArray<WordNote>;
};

export type Picture =
  /**
   * Groups of days side by side, one window a day. `written` says the rows
   * are labelled with words from the journal, which are set in its face.
   */
  | {
      readonly kind: 'rows';
      readonly rows: ReadonlyArray<WindowRow>;
      readonly written?: true;
    }
  /**
   * The evening as an axis of quarter hours, with each closed day a window in
   * the quarter it was closed in. `columns` holds one string of lights a
   * quarter, from the sill up; `from` is the first quarter's start in minutes
   * since 04:00.
   */
  | {
      readonly kind: 'night';
      readonly from: number;
      readonly columns: ReadonlyArray<string>;
      /** How many days one window stands for, more than one in a long range. */
      readonly per: number;
      /** The usual close time, as the minutes since 04:00. */
      readonly usual: number;
      /**
       * The quarter hour most days were closed in, as the minutes since 04:00
       * at its start. It is counted from the close times themselves, because
       * the axis gathers days closed before it into its first quarter and a
       * stack can stand for several days.
       */
      readonly busiest: number;
    }
  /** Particular days, each a link to its page. */
  | { readonly kind: 'days'; readonly days: ReadonlyArray<NamedDay> }
  /** Words as they were written, in lists. */
  | { readonly kind: 'words'; readonly lists: ReadonlyArray<WordList> };

/** One picture of a finding, with what it shows said above it. */
export type FindingPart = {
  readonly heading: string;
  /** What one window is and what its height means. */
  readonly caption: string;
  readonly picture: Picture;
};

export type FindingId =
  | 'lights-out'
  | 'repeat'
  | 'progress-energy'
  | 'landed'
  | 'screen'
  | 'words'
  | 'week'
  | 'year'
  | 'morning'
  | 'books'
  | 'runs'
  | 'evening'
  | 'day-after'
  | 'usual'
  | 'records'
  | 'year-earlier';

export type Finding = {
  readonly id: FindingId;
  readonly question: string;
  /** One plain sentence. It never says one thing causes another. */
  readonly answer: string;
  /**
   * The sentence the finding stands out for, which the page sets large when
   * it does. It is the answer unless a further sentence carries the
   * difference: "Usually at 22:47" answers when the light goes out, and what
   * stands out is that drained days end later.
   */
  readonly headline: string;
  /** Which of `parts` shows what the headline says. */
  readonly headlinePart: number;
  /** Further sentences, shown after the answer. */
  readonly detail: string;
  /** What the answer rests on: "194 closed days". */
  readonly basis: string;
  /**
   * The range holds too few days to answer. The question still stands in the
   * list and says so, and never among what stands out.
   */
  readonly thin: boolean;
  /**
   * How far the finding lies from "about the same", weighted by how many days
   * carry it. Zero when nothing differs. Only used to rank.
   */
  readonly strength: number;
  readonly parts: ReadonlyArray<FindingPart>;
};
