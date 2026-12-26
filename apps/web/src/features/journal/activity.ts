/** The two word counts a day is weighed by. */
export type WordCounts = {
  readonly journalWords: number;
  readonly scriptureWords: number;
};

/** How much was written on a day: all of it, both sections. */
export const dayWords = (day: WordCounts): number =>
  day.journalWords + day.scriptureWords;
