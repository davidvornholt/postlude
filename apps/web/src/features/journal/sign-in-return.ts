/**
 * The way back to a day after signing in again.
 *
 * Words that could not be saved are kept in the tab for their day only
 * (`recoverable-draft.ts`), so signing in has to end on that day for the
 * writer to find them and for the page to guard them again.
 */

import { isJournalDate, type JournalDate } from './journal-day.ts';

const dayPath = /^\/day\/(?<date>[^/]+)\/?$/u;

const journalDateOf = (value: unknown): JournalDate | undefined =>
  typeof value === 'string' && isJournalDate(value) ? value : undefined;

export const dayOfPath = (pathname: string): JournalDate | undefined =>
  journalDateOf(dayPath.exec(pathname)?.groups?.date);

/** The query string comes from the browser, so only a real date counts. */
export const dayOfSearch = (search: unknown): JournalDate | undefined =>
  typeof search === 'object' && search !== null && 'date' in search
    ? journalDateOf(search.date)
    : undefined;

export const signInHref = (date: JournalDate | undefined): string =>
  date === undefined ? '/login' : `/login?date=${date}`;

export const signInReturnPath = (date: JournalDate | undefined): string =>
  date === undefined ? '/' : `/day/${date}`;
