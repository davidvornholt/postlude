import { expect, it } from 'bun:test';

import { renderInRouter } from '#/shared/testing/render-in-router.tsx';
import { plainText } from '#/shared/testing/rendered-html.ts';
import type { CalendarYearView } from '../services/calendar-fns.ts';
import { YearStreet } from './year-street.tsx';
import { frontTransitionClass } from './zoom.ts';

const monthsPerYear = 12;

const view: CalendarYearView = {
  days: [
    {
      date: '2026-03-02',
      energy: 'fresh',
      journalWords: 400,
      scriptureWords: 0,
    },
    { date: '2026-03-03', energy: null, journalWords: 150, scriptureWords: 62 },
    // Rated and never written: it lights a window and is not a written day.
    {
      date: '2026-03-04',
      energy: 'drained',
      journalWords: 0,
      scriptureWords: 0,
    },
  ],
  earliest: '2025-03-02',
  today: '2026-08-26',
  year: 2026,
};

/** The opening tag of the link whose accessible name starts with `name`. */
const linkNamed = (html: string, name: string): string =>
  html.match(new RegExp(`<a[^>]*aria-label="${name}[^"]*"[^>]*>`, 'u'))?.[0] ??
  '';

/** A house is the one kind of picture here that is drawn in whole pixels. */
const houses = (html: string): number =>
  html.match(/<svg[^>]*shape-rendering="crispEdges"/gu)?.length ?? 0;

it('draws a year as twelve months, each leading to its front and named by its written days', async () => {
  const html = await renderInRouter(
    <YearStreet cameFrom={undefined} view={view} />,
  );
  const march = linkNamed(html, 'March 2026');

  expect(plainText(html)).toContain('2026');
  expect(houses(html)).toBe(monthsPerYear);
  expect(march).toContain('aria-label="March 2026, 2 of 31 days written"');
  expect(march).toContain('href="/calendar?month=2026-03"');
  expect(html).toContain('February 2026, 0 of 28 days written');
});

it('lights a day’s window in the colour of its energy and leaves days ahead as outlines', async () => {
  const html = await renderInRouter(
    <YearStreet cameFrom={undefined} view={view} />,
  );

  expect(html).toContain('fill-rating-high');
  expect(html).toContain('fill-rating-none');
  expect(html).toContain('fill-rating-low');
  expect(html).toContain('fill-pane-empty');
  // The year runs to December and today is in August.
  expect(html).toContain('fill-none stroke-sill');
});

it('sums up the year so far', async () => {
  const html = await renderInRouter(
    <YearStreet cameFrom={undefined} view={view} />,
  );

  // January 1 to August 26 is 238 days.
  expect(plainText(html)).toContain('2 of 238 days written so far · 612 words');
});

it('leaves days written ahead out of the year so far', async () => {
  const html = await renderInRouter(
    <YearStreet
      cameFrom={undefined}
      view={{
        ...view,
        days: [
          {
            date: '2026-01-01',
            energy: null,
            journalWords: 40,
            scriptureWords: 0,
          },
          {
            date: '2026-01-02',
            energy: null,
            journalWords: 30,
            scriptureWords: 0,
          },
        ],
        today: '2026-01-01',
      }}
    />,
  );

  expect(plainText(html)).toContain('1 of 1 days written so far · 40 words');
});

it('rounds a long year’s words and drops "so far" for a year that is over', async () => {
  const html = await renderInRouter(
    <YearStreet
      cameFrom={undefined}
      view={{
        ...view,
        days: [
          {
            date: '2025-06-01',
            energy: 'okay',
            journalWords: 63_412,
            scriptureWords: 0,
          },
        ],
        year: 2025,
      }}
    />,
  );

  expect(plainText(html)).toContain(
    '1 of 365 days written · about 63,000 words',
  );
  expect(plainText(html)).not.toContain('so far');
});

it('says a year ahead has not begun', async () => {
  const html = await renderInRouter(
    <YearStreet
      cameFrom={undefined}
      view={{ ...view, days: [], year: 2027 }}
    />,
  );

  expect(plainText(html)).toContain('This year has not begun.');
  expect(plainText(html)).toContain('Go to this year');
  expect(html).toContain('href="/calendar?year=2026"');
});

it('marks the current month and none in another year', async () => {
  const current = await renderInRouter(
    <YearStreet cameFrom={undefined} view={view} />,
  );
  const earlier = await renderInRouter(
    <YearStreet cameFrom={undefined} view={{ ...view, year: 2025 }} />,
  );

  expect(linkNamed(current, 'August 2026')).toContain('aria-current="date"');
  expect(linkNamed(current, 'July 2026')).not.toContain('aria-current');
  expect(earlier).not.toContain('aria-current="date"');
  expect(plainText(current)).not.toContain('Go to this year');
});

it('names the house of the month the reader stepped back from, and no other', async () => {
  const back = await renderInRouter(
    <YearStreet cameFrom="2026-03" view={view} />,
  );
  const fresh = await renderInRouter(
    <YearStreet cameFrom={undefined} view={view} />,
  );

  expect(back.split(frontTransitionClass)).toHaveLength(2);
  expect(fresh).not.toContain(frontTransitionClass);
});

it('steps back as far as the first written year and dims the step before it', async () => {
  const first = await renderInRouter(
    <YearStreet cameFrom={undefined} view={{ ...view, year: 2025 }} />,
  );
  const later = await renderInRouter(
    <YearStreet cameFrom={undefined} view={view} />,
  );
  const previous = linkNamed(first, 'Previous year');

  expect(previous).toContain('aria-disabled="true"');
  expect(previous).not.toContain('href=');
  expect(linkNamed(first, 'Next year')).toContain('year=2026');
  expect(linkNamed(later, 'Previous year')).toContain('year=2025');
});
