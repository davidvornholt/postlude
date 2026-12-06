import { journalMonthLabel } from '../calendar.ts';
import { journalCountLabel } from '../journal-labels.ts';
import type { SearchResults } from '../search-contract.ts';

const one = 1;

/**
 * An answer in a sentence: how many days hold the words, and how many of
 * those are listed when a month was chosen. It is short, because it is read
 * out when the answer arrives.
 */
export const searchStatus = (results: SearchResults): string => {
  if (results.terms.length === 0) {
    return results.query === '' ? '' : 'Search needs a word.';
  }
  const found = results.found.length;
  if (found === 0) {
    return 'No days found.';
  }
  const total = `${journalCountLabel(found, 'day')} found.`;
  if (results.month === undefined) {
    return total;
  }
  const listed = results.hits.length;
  return `${total} ${listed} ${listed === one ? 'is' : 'are'} in ${journalMonthLabel(results.month)}.`;
};
