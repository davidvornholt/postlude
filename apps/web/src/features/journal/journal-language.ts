/**
 * The language the writing is in, as opposed to the interface around it.
 *
 * The chrome is English and the page says so, but the entries and morning notes
 * are German. Every element that holds the writer's own words carries this, and
 * interface text such as labels, dates, and counts keeps the page's language.
 */
export const journalLanguage = 'de';

/** The page's language, for the interface text that sits inside the writing. */
export const interfaceLanguage = 'en';

/**
 * The language an agent writes about a single day in: the journal's, or English
 * when the day's journal text is empty. A week's note is always in the
 * journal's.
 */
export const agentTextLanguage = (journalIsEmpty: boolean): string =>
  journalIsEmpty ? interfaceLanguage : journalLanguage;
