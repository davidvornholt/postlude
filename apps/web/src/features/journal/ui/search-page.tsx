/**
 * Private journal search at `/search`.
 *
 * The page is the journal's street with a field above it. The words to find
 * are the largest thing on the page, an answer puts out every light on the
 * street except those of the days that hold them, and the found days are
 * listed below with the lines that explain each one.
 *
 * The field owns the query in memory after hydration. A native form submits
 * the same words in a POST body, so neither path puts journal language in the
 * address or syncable URL history. Only an address someone wrote with `?q=`
 * carries words in. A local browser can retain a POST body for navigation
 * recovery. Results never replace the field, which keeps the writer's input
 * and focus in place while the answer below it changes.
 */

import {
  type ChangeEvent,
  type SubmitEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { PageFrame } from '#/shared/ui/page-frame.tsx';
import type { JournalMonth } from '../calendar.ts';
import { searchFailureKind } from '../errors/search-errors.ts';
import { searchQueryLengthLimit } from '../search-contract.ts';
import {
  forgetSearch,
  rememberedSearch,
  searchAsked,
} from '../search-memory.ts';
import type { JournalStreetView } from '../services/calendar-fns.ts';
import { searchResponseOf } from '../services/search-response.ts';
import { SearchAnswer } from './search-answer.tsx';
import { SearchForm } from './search-form.tsx';
import { SearchResults } from './search-results.tsx';
import {
  pendingFrom,
  queryOf,
  type SearchCall,
  type SearchPageView,
  type SearchState,
  streetAnswerOf,
  wasAsked,
} from './search-state.ts';
import { SearchStreet } from './search-street.tsx';

/**
 * A page loaded with nothing asked opens on the last answer, if the reader
 * has one from before they left for a day (`search-memory.ts`).
 */
const openingView = (view: SearchPageView): SearchPageView => {
  const remembered = rememberedSearch();
  return view.state === 'answered' &&
    view.results.query === '' &&
    remembered !== undefined
    ? { state: 'answered', results: remembered }
    : view;
};

type SearchPageProps = {
  readonly search: SearchCall;
  readonly street: JournalStreetView;
  readonly view: SearchPageView;
};

export const SearchPage = ({ search, street, view }: SearchPageProps) => {
  const fieldId = useId();
  const errorId = useId();
  const formId = useId();
  const fieldRef = useRef<HTMLInputElement>(null);
  const signInRef = useRef<HTMLAnchorElement>(null);
  const [state, setState] = useState<SearchState>(() => openingView(view));
  const [query, setQuery] = useState(() => queryOf(openingView(view)));

  useEffect(() => {
    if (state.state === 'authentication-required') {
      signInRef.current?.focus();
    }
  }, [state.state]);

  const ask = async (nextQuery: string, month?: JournalMonth) => {
    if (nextQuery.length > searchQueryLengthLimit) {
      setState({ state: 'invalid', query: nextQuery });
      fieldRef.current?.focus();
      return;
    }
    setState((current) => pendingFrom(current, nextQuery));
    const rememberAnswer = searchAsked();
    try {
      const response = searchResponseOf(
        await search({
          data: {
            ...(nextQuery === '' ? {} : { q: nextQuery }),
            ...(month === undefined ? {} : { month }),
          },
        }),
      );
      if (response.state === 'answered') {
        if (wasAsked(response.results)) {
          rememberAnswer(response.results);
        } else {
          forgetSearch();
        }
        setState(response);
        return;
      }
      forgetSearch();
      setState({ state: response.state, query: nextQuery });
    } catch (error) {
      forgetSearch();
      setState({
        state:
          searchFailureKind(error) === 'authentication'
            ? 'authentication-required'
            : 'failed',
        query: nextQuery,
      });
    }
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    fieldRef.current?.focus();
    ask(query).catch(() => undefined);
  };
  const change = (event: ChangeEvent<HTMLInputElement>) => {
    const nextQuery = event.target.value;
    setQuery(nextQuery);
    if (state.state === 'pending') {
      return;
    }
    setState(
      nextQuery.length > searchQueryLengthLimit
        ? { state: 'invalid', query: nextQuery }
        : { state: 'ready', query: nextQuery },
    );
  };
  // A house lists its month for the words that were answered, which are the
  // words in the field for as long as the answer stands.
  const chooseMonth = (month: JournalMonth | undefined) => {
    if (state.state === 'answered') {
      ask(state.results.query, month).catch(() => undefined);
    }
  };

  return (
    // The page stands on the wall, like the calendar, and sets its own room
    // above and below, because the shell leaves that to each page.
    <PageFrame className="pt-6 pb-20 sm:pt-8">
      {/* The field is the page's title to the eye. The heading names the
          page for a reader who moves through it by its headings. */}
      <h1 className="sr-only">Search</h1>
      <SearchForm
        errorId={errorId}
        fieldId={fieldId}
        fieldRef={fieldRef}
        formId={formId}
        invalid={state.state === 'invalid'}
        onChange={change}
        onSubmit={submit}
        pending={state.state === 'pending'}
        query={query}
      />

      <div aria-busy={state.state === 'pending'}>
        <SearchAnswer formId={formId} signInRef={signInRef} state={state} />
        <SearchStreet
          answer={streetAnswerOf(state)}
          formId={formId}
          onChoose={chooseMonth}
          street={street}
        />
        {state.state === 'answered' && state.results.hits.length > 0 ? (
          <SearchResults
            dayOn={new Map(street.days.map((day) => [day.date, day]))}
            hits={state.results.hits}
            today={state.results.today}
          />
        ) : null}
      </div>
    </PageFrame>
  );
};
