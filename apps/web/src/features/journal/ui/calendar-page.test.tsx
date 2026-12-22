import { expect, it } from 'bun:test';

import { renderInRouter } from '#/shared/testing/render-in-router.tsx';
import { plainText } from '#/shared/testing/rendered-html.ts';
import { journalLanguage } from '../journal-language.ts';
import type { CalendarDay, CalendarView } from '../services/calendar-fns.ts';
import { CalendarPage } from './calendar-page.tsx';
import { roomTransitionClass } from './zoom.ts';

const today = '2026-08-26';
const augustWeeks = 6;

const day = (date: string, fields: Partial<CalendarDay> = {}): CalendarDay => ({
  date,
  energy: null,
  hasEntry: true,
  hasScripture: false,
  journalWords: 0,
  scriptureWords: 0,
  snippet: '',
  ...fields,
});

const view: CalendarView = {
  days: [
    day('2026-08-19', {
      closedAt: '22:10',
      energy: 'fresh',
      journalWords: 100,
      scriptureWords: 20,
      snippet: 'A quiet kind of progress.',
    }),
    day('2026-08-20'),
    day('2026-08-21', { energy: 'drained', hasEntry: false }),
    day('2026-08-25', { hasScripture: true }),
    day('2026-08-27', {
      journalWords: 42,
      snippet: 'A day I am looking forward to.',
    }),
  ],
  earliest: '2025-03-02',
  month: '2026-08',
  today,
};

/** The link whose accessible name starts with `name`, with what it holds. */
const linkNamed = (html: string, name: string): string =>
  html.match(
    new RegExp(`<a[^>]*aria-label="${name}[^"]*"[^>]*>.*?</a>`, 'u'),
  )?.[0] ?? '';

it('marks the day in the address on the front and shows its opening words at the foot', async () => {
  const html = await renderInRouter(
    <CalendarPage requestedDay="2026-08-19" view={view} />,
  );
  const window = linkNamed(html, 'Wednesday, August 19, 2026');

  expect(plainText(html)).toContain('August 2026');
  expect(plainText(html)).toContain('Wednesday, August 19, 2026');
  expect(plainText(html)).toContain('Closed 22:10 · 120 words · Fresh');
  expect(html).toContain(`lang="${journalLanguage}">A quiet kind of progress.`);
  expect(window).toContain('aria-current="date"');
  expect(window).toContain('href="/day/2026-08-19"');
});

it('names the window of the day in the address for the zoom, and no other', async () => {
  const marked = await renderInRouter(
    <CalendarPage requestedDay="2026-08-19" view={view} />,
  );
  const unmarked = await renderInRouter(
    <CalendarPage requestedDay={undefined} view={view} />,
  );

  expect(marked.split(roomTransitionClass)).toHaveLength(2);
  expect(unmarked).not.toContain(roomTransitionClass);
});

it('says in a window’s name what its light shows', async () => {
  const html = await renderInRouter(
    <CalendarPage requestedDay={undefined} view={view} />,
  );

  expect(html).toContain(
    'Wednesday, August 19, 2026, entry available, 120 words, energy fresh',
  );
  expect(html).toContain('Friday, August 21, 2026, no entry, energy drained');
  expect(linkNamed(html, 'Wednesday, August 19, 2026')).toContain(
    'text-rating-high',
  );
  expect(linkNamed(html, 'Friday, August 21, 2026')).toContain(
    'text-rating-low',
  );
});

it('shows a day by its brief, marked as an agent’s, in place of its opening words', async () => {
  const html = await renderInRouter(
    <CalendarPage
      requestedDay="2026-08-19"
      view={{
        ...view,
        days: view.days.map((entry) =>
          entry.date === '2026-08-19'
            ? { ...entry, brief: { text: 'A day in the garden.', lang: 'en' } }
            : entry,
        ),
      }}
    />,
  );

  expect(plainText(html)).toContain(
    'In brief, written by an agentA day in the garden.',
  );
  expect(html).toContain('lang="en">A day in the garden.');
  expect(plainText(html)).not.toContain('A quiet kind of progress.');
});

it('shows a stored future day and keeps it linked to its writing page', async () => {
  const html = await renderInRouter(
    <CalendarPage requestedDay="2026-08-27" view={view} />,
  );

  expect(plainText(html)).toContain('A day I am looking forward to.');
  expect(plainText(html)).toContain('Thursday, August 27, 2026');
  expect(html).toContain('href="/day/2026-08-27"');
  expect(html).toContain(
    'Thursday, August 27, 2026, future day, entry available, 42 words',
  );
});

it('lets a blank future day open as a draft', async () => {
  const html = await renderInRouter(
    <CalendarPage requestedDay="2026-08-28" view={view} />,
  );

  expect(plainText(html)).toContain('Not begun');
  expect(plainText(html)).toContain('Nothing written for this day yet.');
  expect(html).toContain('href="/day/2026-08-28"');
  expect(html).toContain('Friday, August 28, 2026, future day, no entry');
});

it('distinguishes stored Markdown and a noted passage from an unwritten day', async () => {
  const markdown = await renderInRouter(
    <CalendarPage requestedDay="2026-08-20" view={view} />,
  );
  const passage = await renderInRouter(
    <CalendarPage requestedDay="2026-08-25" view={view} />,
  );

  expect(plainText(markdown)).toContain(
    'This day contains Markdown without readable prose.',
  );
  expect(plainText(passage)).toContain(
    'A scripture passage or topic was noted.',
  );
});

it('shows a day that was rated and never written as unwritten', async () => {
  const html = await renderInRouter(
    <CalendarPage requestedDay="2026-08-21" view={view} />,
  );

  expect(plainText(html)).toContain('Drained');
  expect(plainText(html)).toContain('Nothing was written on this day.');
});

it('shows an empty past day and still leads to its writing page', async () => {
  const html = await renderInRouter(
    <CalendarPage requestedDay="2026-08-24" view={view} />,
  );

  expect(plainText(html)).toContain('Not written');
  expect(plainText(html)).toContain('Nothing was written on this day.');
  expect(html).toContain('href="/day/2026-08-24"');
});

it('rests on today, open and still unwritten, when the address names no day', async () => {
  const html = await renderInRouter(
    <CalendarPage requestedDay={undefined} view={view} />,
  );
  const window = linkNamed(html, 'Wednesday, August 26, 2026, today');

  expect(plainText(html)).toContain('Wednesday, August 26, 2026Open');
  expect(plainText(html)).toContain('Nothing written yet today.');
  expect(plainText(html)).not.toContain('Nothing was written on this day.');
  expect(window).toContain('>Today</span>');
  // Today keeps its plain address. This test's router stands at that address,
  // so the link reads as the current page here; on the calendar it is the
  // current date, which the browser specs check.
  expect(window).toContain('href="/"');
  // An open day is seen into: its window shows the room, not dark glass.
  expect(window).toContain('bg-room');
});

it('counts the words of today so far while the day is open', async () => {
  const html = await renderInRouter(
    <CalendarPage
      requestedDay={undefined}
      view={{
        ...view,
        days: [day(today, { journalWords: 106, snippet: 'Still going.' })],
      }}
    />,
  );

  expect(plainText(html)).toContain('Open · 106 words so far');
});

it('sums up a month that holds neither today nor a day from the address', async () => {
  const html = await renderInRouter(
    <CalendarPage
      requestedDay={undefined}
      view={{
        ...view,
        days: [
          day('2026-05-04', { journalWords: 300 }),
          day('2026-05-05', { journalWords: 1200 }),
          day('2026-05-06', { energy: 'okay', hasEntry: false }),
        ],
        month: '2026-05',
      }}
    />,
  );

  expect(plainText(html)).toContain('2 days written · 1,500 words');
  expect(html).not.toContain('aria-current="date"');
});

it('fills out the first and last weeks with the neighbouring months’ days', async () => {
  const html = await renderInRouter(
    <CalendarPage requestedDay={undefined} view={view} />,
  );

  // August 2026 starts on a Saturday and ends on a Monday.
  expect(html.match(/scope="row"/gu)).toHaveLength(augustWeeks);
  expect(html).toContain('href="/day/2026-07-27"');
  expect(html).toContain('href="/day/2026-09-06"');
  expect(plainText(html)).toContain('Week 31');
  expect(plainText(html)).toContain('Week 36');
});

it('dims the step before the first written month instead of dropping it', async () => {
  const html = await renderInRouter(
    <CalendarPage
      requestedDay={undefined}
      view={{ ...view, days: [], month: '2025-03' }}
    />,
  );
  const previous = linkNamed(html, 'Previous month');

  expect(previous).toContain('aria-disabled="true"');
  expect(previous).not.toContain('href=');
  expect(previous).not.toBe('');
  expect(linkNamed(html, 'Next month')).toContain('month=2025-04');
});

it('steps a whole year to the same month, and dims the step past the first written month', async () => {
  const august = await renderInRouter(
    <CalendarPage requestedDay={undefined} view={view} />,
  );
  // The journal starts in March 2025, so February 2026 has no month to step
  // back to a year before it, though the months between them are there.
  const february = await renderInRouter(
    <CalendarPage
      requestedDay={undefined}
      view={{ ...view, days: [], month: '2026-02' }}
    />,
  );

  expect(linkNamed(august, 'Previous year')).toContain('month=2025-08');
  expect(linkNamed(august, 'Next year')).toContain('month=2027-08');
  expect(linkNamed(february, 'Previous year')).toContain(
    'aria-disabled="true"',
  );
  expect(linkNamed(february, 'Previous month')).toContain('month=2026-01');
});

it('offers the way back to today only away from the current month', async () => {
  const away = await renderInRouter(
    <CalendarPage
      requestedDay={undefined}
      view={{ ...view, days: [], month: '2026-05' }}
    />,
  );
  const current = await renderInRouter(
    <CalendarPage requestedDay={undefined} view={view} />,
  );

  expect(plainText(away)).toContain('Go to today');
  expect(away).toContain('href="/calendar?day=2026-08-26&amp;month=2026-08"');
  expect(plainText(current)).not.toContain('Go to today');
});

it('leads out to the year’s street, saying which month it left', async () => {
  const html = await renderInRouter(
    <CalendarPage requestedDay={undefined} view={view} />,
  );

  expect(plainText(html)).toContain('Whole year');
  expect(html).toContain('href="/calendar?month=2026-08&amp;year=2026"');
});
