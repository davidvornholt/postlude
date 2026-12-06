import {
  isJournalMonth,
  type JournalMonth,
} from '#/features/journal/calendar.ts';
import { searchFailureKind } from '#/features/journal/errors/search-errors.ts';
import { searchQueryLengthLimit } from '#/features/journal/search-contract.ts';
import { searchResponseOf } from '#/features/journal/services/search-response.ts';
import type {
  SearchCall,
  SearchPageView,
} from '#/features/journal/ui/search-state.ts';

export type SearchServerContext = {
  readonly searchView: SearchPageView;
};

type SearchPostInput<Result> = {
  readonly request: Request;
  readonly next: (options: { readonly context: SearchServerContext }) => Result;
};

type SearchRequest = {
  readonly query: string;
  /** The month a house on the street asked for, when one submitted the form. */
  readonly month?: JournalMonth;
};

const requestFrom = async (request: Request): Promise<SearchRequest> => {
  const form = await request.formData();
  const query = form.get('q');
  const month = form.get('month');
  return {
    query: typeof query === 'string' ? query : '',
    ...(typeof month === 'string' && isJournalMonth(month) ? { month } : {}),
  };
};

const searchView = async (
  { query, month }: SearchRequest,
  search: SearchCall,
): Promise<SearchPageView> => {
  if (query.length > searchQueryLengthLimit) {
    return { state: 'invalid', query };
  }
  try {
    const response = searchResponseOf(
      await search({
        data: {
          ...(query === '' ? {} : { q: query }),
          ...(month === undefined ? {} : { month }),
        },
      }),
    );
    return response.state === 'answered'
      ? response
      : { state: response.state, query };
  } catch (error) {
    return {
      state:
        searchFailureKind(error) === 'authentication'
          ? 'authentication-required'
          : 'failed',
      query,
    };
  }
};

export const handleSearchPost = async <Result>(
  { next, request }: SearchPostInput<Result>,
  search: SearchCall,
): Promise<Result> =>
  next({
    context: {
      searchView: await searchView(await requestFrom(request), search),
    },
  });

/**
 * The words a `/search?q=` address asks for. The router reads a query value as
 * JSON where it can, so `?q=1914` arrives as a number; it is still the words.
 */
export const searchAddressQuery = (
  search: Record<string, unknown>,
): { readonly q?: string } => {
  const { q } = search;
  if (typeof q === 'string') {
    return { q };
  }
  return typeof q === 'number' || typeof q === 'boolean'
    ? { q: String(q) }
    : {};
};

export const loadSearchView = (
  serverContext: unknown,
  search: SearchCall,
  addressQuery = '',
): SearchPageView | Promise<SearchPageView> => {
  const context = serverContext as SearchServerContext | undefined;
  return context?.searchView ?? searchView({ query: addressQuery }, search);
};
