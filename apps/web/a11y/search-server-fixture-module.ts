import type {
  SearchHit,
  SearchResults,
} from '../src/features/journal/search-contract.ts';
import { searchTerms } from '../src/features/journal/search-query.ts';
import type { JournalStreetView } from '../src/features/journal/services/calendar-fns.ts';
import { searchHitFixture } from '../src/features/journal/testing/search-hit-fixture.ts';
import type { SearchPageView } from '../src/features/journal/ui/search-state.ts';
import type {
  SearchFixtureOutcome,
  SearchPageFixtureWindow,
} from './search-page-fixture-contract.ts';

const today = '2026-08-26';
const foundDate = '2026-03-01';
/** The days a limited answer found and had no room to list. */
const unlistedDates = ['2025-12-14', '2026-02-10'] as const;
const fixtureDelayMs = 120;
const words = 42;
const longTokenRepeat = 45;
const longToken = `rain${'water'.repeat(longTokenRepeat)}`;

const hit = (query: string, date: string = foundDate): SearchHit =>
  searchHitFixture(searchTerms(query))({
    date,
    journalText: `The private ${longToken} returned after dusk.`,
    scriptureText: '',
    scriptureReferenceText: '',
    words,
  });

const multiSourceHit = (query: string): SearchHit =>
  searchHitFixture(searchTerms(query))({
    date: foundDate,
    journalText: 'Rain returned after dusk.',
    scriptureText: 'Mercy met the morning.',
    scriptureReferenceText: 'Sprüche 12:5',
    words,
  });

const unicodeHit = (query: string): SearchHit =>
  searchHitFixture(searchTerms(query))({
    date: foundDate,
    journalText: 'İstanbul after dusk.',
    scriptureText: 'Μια σκέψη τελικός.',
    scriptureReferenceText: '',
    words,
  });

/** A journal of two years, so the street has a row for each. */
export const searchFixtureStreet: JournalStreetView = {
  today,
  earliest: '2025-11-03',
  days: [
    {
      date: '2025-11-03',
      journalWords: 310,
      scriptureWords: 0,
      energy: 'drained',
    },
    {
      date: '2025-12-14',
      journalWords: 96,
      scriptureWords: 40,
      energy: 'fresh',
    },
    {
      date: '2026-02-10',
      journalWords: 540,
      scriptureWords: 0,
      energy: 'fresh',
    },
    { date: foundDate, journalWords: words, scriptureWords: 0, energy: 'okay' },
    {
      date: '2026-08-25',
      journalWords: 0,
      scriptureWords: 0,
      energy: 'drained',
    },
    { date: today, journalWords: 180, scriptureWords: 25, energy: null },
  ],
};

export const searchFixtureAnswer = (
  query: string,
  limited: boolean,
  multiSource = false,
): SearchResults => ({
  query,
  today,
  terms: searchTerms(query),
  found: limited ? [...unlistedDates, foundDate] : [foundDate],
  hits: [multiSource ? multiSourceHit(query) : hit(query)],
  limited,
});

export const searchFixtureView = (
  outcome: Exclude<SearchFixtureOutcome, 'loading'>,
  query: string,
): SearchPageView => {
  if (outcome === 'authentication') {
    return { state: 'authentication-required', query };
  }
  if (outcome === 'error') {
    return { state: 'failed', query };
  }
  if (outcome === 'empty') {
    return {
      state: 'answered',
      results: {
        query,
        today,
        terms: searchTerms(query),
        found: [],
        hits: [],
        limited: false,
      },
    };
  }
  return {
    state: 'answered',
    results: searchFixtureAnswer(query, outcome === 'limited'),
  };
};

export const searchJournalFn = async ({
  data,
}: {
  readonly data: { readonly q?: string; readonly month?: string };
}): Promise<unknown> => {
  const config = (globalThis as unknown as SearchPageFixtureWindow)
    .postludeSearchPageFixture;
  const query = data.q ?? '';
  if (config.outcome === 'loading') {
    return new Promise(() => undefined);
  }
  await new Promise((resolve) => setTimeout(resolve, fixtureDelayMs));
  if (config.outcome === 'error') {
    return new Response('private fixture detail', { status: 500 });
  }
  if (config.outcome === 'authentication') {
    return new Response('Not authorized.', { status: 401 });
  }
  const view = searchFixtureView(config.outcome, query);
  if (view.state !== 'answered') {
    throw new Error('A failed fixture must reject before producing a view.');
  }
  if (config.outcome === 'multi-source') {
    return searchFixtureAnswer(query, false, true);
  }
  if (config.outcome === 'unicode') {
    return { ...searchFixtureAnswer(query, false), hits: [unicodeHit(query)] };
  }
  const { month } = data;
  if (month === undefined) {
    return view.results;
  }
  // A house was chosen: every found day of its month is listed, in full.
  return {
    ...view.results,
    month,
    hits: view.results.found
      .filter((date) => date.startsWith(month))
      .map((date) => hit(query, date)),
    limited: false,
  };
};
