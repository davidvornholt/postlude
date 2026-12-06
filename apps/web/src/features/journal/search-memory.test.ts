import { afterEach, expect, it } from 'bun:test';

import type { SearchResults } from './search-contract.ts';
import {
  forgetSearch,
  forgetSearchAtSignOut,
  rememberedSearch,
  searchAsked,
} from './search-memory.ts';

const answer: SearchResults = {
  query: 'rain',
  today: '2026-08-26',
  terms: ['rain'],
  found: ['2026-03-01'],
  hits: [],
  limited: false,
};

afterEach(forgetSearch);

it('does not remember an answer that arrives after the reader signed out', async () => {
  const response = Promise.withResolvers<SearchResults>();
  const asked = response.promise.then(searchAsked());
  forgetSearchAtSignOut();
  response.resolve(answer);
  await asked;
  expect(rememberedSearch()).toBeUndefined();
});

it('remembers an answer to a search asked after signing out', () => {
  forgetSearchAtSignOut();
  searchAsked()(answer);
  expect(rememberedSearch()).toEqual(answer);
});

/*
 * The page forgets on its own when an answer has no words or fails. That is
 * not a sign-out, and an answer still on its way is the newer one.
 */
it("remembers an answer that arrives after the page's own forgetting", () => {
  const remember = searchAsked();
  forgetSearch();
  remember(answer);
  expect(rememberedSearch()).toEqual(answer);
});
