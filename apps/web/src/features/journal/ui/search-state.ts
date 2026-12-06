/**
 * What the search page can be showing, and what follows from each.
 *
 * The page is loaded with a view: an answer, or the reason there is none. In
 * the browser it also waits for the next words and for their answer.
 */

import type { JournalMonth } from '../calendar.ts';
import type { SearchResults } from '../search-contract.ts';
import { searchStatus } from './search-status.ts';

export type SearchPageView =
  | { readonly state: 'answered'; readonly results: SearchResults }
  | { readonly state: 'authentication-required'; readonly query: string }
  | { readonly state: 'failed'; readonly query: string }
  | { readonly state: 'invalid'; readonly query: string };

export type SearchState =
  | SearchPageView
  | { readonly state: 'ready'; readonly query: string }
  | {
      readonly state: 'pending';
      readonly query: string;
      /**
       * The answer to the same words that was on the page when they were sent
       * again, as they are when a month is chosen. The street keeps showing
       * it, so its lights don't come on and go out again around the wait.
       */
      readonly standing: SearchResults | undefined;
    };

export type SearchCall = (input: {
  readonly data: { readonly q?: string; readonly month?: JournalMonth };
}) => Promise<unknown>;

export const queryOf = (view: SearchPageView): string =>
  view.state === 'answered' ? view.results.query : view.query;

/** Whether an answer answers words. Without words nothing was asked. */
export const wasAsked = (results: SearchResults): boolean =>
  results.terms.length > 0;

/** The answer whose days the street leaves lit, if the page holds one. */
export const streetAnswerOf = (
  state: SearchState,
): SearchResults | undefined => {
  if (state.state === 'answered') {
    return wasAsked(state.results) ? state.results : undefined;
  }
  return state.state === 'pending' ? state.standing : undefined;
};

/** The state that waits for an answer to `query`, coming from `current`. */
export const pendingFrom = (
  current: SearchState,
  query: string,
): SearchState => {
  const answer = streetAnswerOf(current);
  return {
    state: 'pending',
    query,
    standing: answer?.query === query ? answer : undefined,
  };
};

const statusWording = {
  'authentication-required': 'Sign-in required.',
  failed: 'Search failed.',
  invalid: 'Search not sent.',
  pending: 'Searching.',
  ready: '',
} as const;

/** The line that says where the search stands, announced when it changes. */
export const liveStatus = (state: SearchState): string =>
  state.state === 'answered'
    ? searchStatus(state.results)
    : statusWording[state.state];
