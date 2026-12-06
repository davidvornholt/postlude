/**
 * The search's server function: a typed line in, a page of days out.
 *
 * It carries `sessionRequired` like every other function here. A search result
 * is the journal's prose, so an unguarded one would hand over the contents of a
 * private journal to anyone who could guess a word in it.
 *
 * The database returns bounded windows from stored search evidence. This boundary
 * highlights those windows without loading complete matching entry projections.
 */

import { createServerFn } from '@tanstack/react-start';
import { Effect, Schema } from 'effect';

import { sessionRequired } from '#/shared/auth/auth-middleware.ts';
import { datesInMonth, type JournalMonth } from '../calendar.ts';
import { searchTransportBoundary } from '../errors/search-errors.ts';
import {
  SearchQuery,
  type SearchResults,
  searchHitOf,
} from '../search-contract.ts';
import { searchTerms } from '../search-query.ts';
import { EntrySearch, type SearchSpan } from './entry-search.ts';
import { currentJournalDate } from './journal-fns.ts';
import { runJournalEffect } from './journal-runtime.ts';

/** As many days as one page shows. The writer refines rather than scrolls. */
const searchLimit = 50;

const decodeQuery = Schema.decodeUnknownSync(SearchQuery);

const spanOf = (month: JournalMonth | undefined): SearchSpan | undefined => {
  if (month === undefined) {
    return;
  }
  const dates = datesInMonth(month);
  const [from] = dates;
  const to = dates.at(-1);
  return from === undefined || to === undefined ? undefined : { from, to };
};

/** The report is searched as well as the writing, and its lines are labelled. */
const scope = { dayReport: true } as const;

export const searchJournalFn = createServerFn({ method: 'POST' })
  .middleware([sessionRequired])
  .validator((input: unknown) => decodeQuery(input ?? {}))
  .handler(({ data }): Promise<SearchResults> => {
    const query = data.q ?? '';
    const today = currentJournalDate();
    const terms = searchTerms(query);
    if (terms.length === 0) {
      return Promise.resolve({
        query,
        today,
        terms,
        found: [],
        hits: [],
        limited: false,
      });
    }
    const span = spanOf(data.month);
    return searchTransportBoundary(
      runJournalEffect(
        Effect.gen(function* () {
          const entries = yield* EntrySearch;
          // Every day found is read apart from the listed ones, so the street
          // shows all of them while the list stays one page long.
          const [found, matches] = yield* Effect.all(
            [
              entries.found(terms, scope),
              entries.search(terms, searchLimit, scope, span),
            ],
            { concurrency: 'unbounded' },
          );
          return {
            query,
            today,
            terms,
            found,
            ...(span === undefined ? {} : { month: data.month }),
            hits: matches.map(searchHitOf),
            limited: span === undefined && found.length > matches.length,
          };
        }),
      ),
    );
  });
