/**
 * What the search page says under its field: where the search stands, in one
 * line, and under it what the reader can do next.
 *
 * The line is a live region, so an answer that arrives without a page load is
 * read out. What stands under it is not, because it is advice and not news.
 * Before anything is asked the line is empty and the page says how to ask.
 */

import type { ReactNode, RefObject } from 'react';
import { ActionAnchor, Button } from '#/shared/ui/action.tsx';
import { readingMeasureClass } from '#/shared/ui/design-classes.ts';
import { journalMonthOf } from '../calendar.ts';
import { journalCountLabel } from '../journal-labels.ts';
import {
  type SearchResults,
  searchAuthenticationMessage,
  searchUnavailableMessage,
} from '../search-contract.ts';
import { liveStatus, type SearchState, wasAsked } from './search-state.ts';

const one = 1;
const adviceClass = [readingMeasureClass, 'text-ink-muted'].join(' ');

const invitation =
  'Every evening you have written is searchable. A word is matched from its beginning, so “rain” also finds “rainy”.';

const litDays = 'The windows left lit hold all of those words.';

/** How to read the street and the list, for an answer that found days. */
const foundAdvice = (results: SearchResults): string => {
  if (results.limited) {
    const listed = results.hits.length;
    return `${litDays} The first ${journalCountLabel(listed, 'day')} ${listed === one ? 'is' : 'are'} listed; select a house to list its month.`;
  }
  const months = new Set(results.found.map(journalMonthOf));
  return months.size > one
    ? `${litDays} Select a house to list only its month.`
    : litDays;
};

const AnswerAdvice = ({
  formId,
  results,
}: {
  readonly formId: string;
  readonly results: SearchResults;
}) => {
  if (!wasAsked(results)) {
    return (
      <p className={adviceClass}>
        {results.query === ''
          ? invitation
          : 'That holds no words to search for. Try a word from the entry you are looking for.'}
      </p>
    );
  }
  if (results.found.length === 0) {
    return (
      <p className={adviceClass}>
        No day holds all of those words. Fewer words, or shorter ones, will find
        more.
      </p>
    );
  }
  return results.month === undefined ? (
    <p className={adviceClass}>{foundAdvice(results)}</p>
  ) : (
    // Without a month in the request, the same form lists every day again.
    <Button form={formId} type="submit" variant="quiet">
      List all days
    </Button>
  );
};

const Recovery = ({
  action,
  children,
}: {
  readonly action: ReactNode;
  readonly children: string;
}) => (
  <>
    <p className={adviceClass}>{children}</p>
    <div className="mt-4">{action}</div>
  </>
);

const adviceOf = (
  state: SearchState,
  formId: string,
  signInRef: RefObject<HTMLAnchorElement | null>,
): ReactNode => {
  switch (state.state) {
    case 'answered':
      return <AnswerAdvice formId={formId} results={state.results} />;
    case 'ready':
      return <p className={adviceClass}>{invitation}</p>;
    case 'failed':
      return (
        <Recovery
          action={
            <Button form={formId} type="submit" variant="quiet">
              Try again
            </Button>
          }
        >
          {searchUnavailableMessage}
        </Recovery>
      );
    case 'authentication-required':
      return (
        <Recovery
          action={
            <ActionAnchor
              className="inline-block"
              href="/login"
              ref={signInRef}
              variant="quiet"
            >
              Sign in again
            </ActionAnchor>
          }
        >
          {searchAuthenticationMessage}
        </Recovery>
      );
    default:
      return null;
  }
};

export const SearchAnswer = ({
  formId,
  signInRef,
  state,
}: {
  readonly formId: string;
  readonly signInRef: RefObject<HTMLAnchorElement | null>;
  readonly state: SearchState;
}) => {
  const status = liveStatus(state);
  return (
    // The room is kept whether or not there is an answer, so the street below
    // stands still when one arrives.
    <div className="mt-5 min-h-24 sm:min-h-20">
      <p
        aria-live="polite"
        className={status === '' ? '' : 'mb-1 font-light text-2xl text-ink'}
        data-search-status={state.state}
      >
        {status}
      </p>
      {adviceOf(state, formId, signInRef)}
    </div>
  );
};
