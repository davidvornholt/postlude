import { expect, it } from 'bun:test';

import { renderInRouter } from '#/shared/testing/render-in-router.tsx';
import { plainText } from '#/shared/testing/rendered-html.ts';
import { journalLanguage } from '../journal-language.ts';
import type { CalendarView } from '../services/calendar-fns.ts';
import { CalendarPage } from './calendar-page.tsx';

const today = '2026-08-26';
const augustPaddingCells = 11;
const view: CalendarView = {
  days: [
    {
      date: '2026-08-19',
      hasScripture: false,
      revision: 2,
      snippet: 'A quiet kind of progress.',
      words: 120,
    },
    {
      date: '2026-08-20',
      hasScripture: false,
      revision: 1,
      snippet: '',
      words: 0,
    },
    {
      date: '2026-08-25',
      hasScripture: true,
      revision: 1,
      snippet: '',
      words: 0,
    },
    {
      date: '2026-08-27',
      hasScripture: false,
      revision: 1,
      snippet: 'A day I am looking forward to.',
      words: 42,
    },
  ],
  earliest: '2025-03-02',
  month: '2026-08',
  today,
};

it('selects a day in the URL-backed month and previews its writing', async () => {
  const html = await renderInRouter(
    <CalendarPage requestedDay="2026-08-19" view={view} />,
  );

  expect(plainText(html)).toContain('August 2026');
  expect(plainText(html)).toContain('Wednesday, August 19, 2026');
  expect(plainText(html)).toContain('A quiet kind of progress.');
  expect(html).toContain(`lang="${journalLanguage}">A quiet kind of progress.`);
  expect(html).toContain('aria-current="date"');
  expect(html).toContain('href="/day/2026-08-19"');
});

it('previews a day by its brief, marked as an agent’s, in place of its opening words', async () => {
  const html = await renderInRouter(
    <CalendarPage
      requestedDay="2026-08-19"
      view={{
        ...view,
        days: view.days.map((day) =>
          day.date === '2026-08-19'
            ? { ...day, brief: { text: 'A day in the garden.', lang: 'en' } }
            : day,
        ),
      }}
    />,
  );

  expect(plainText(html)).toContain(
    'In brief, written by an agentA day in the garden.',
  );
  expect(html).toContain('lang="en">A day in the garden.');
  expect(plainText(html)).not.toContain('A quiet kind of progress.');
  expect(html).toContain('href="/day/2026-08-19"');
});

it('previews a stored future day and keeps it linked to its writing page', async () => {
  const html = await renderInRouter(
    <CalendarPage requestedDay="2026-08-27" view={view} />,
  );

  expect(plainText(html)).toContain('A day I am looking forward to.');
  expect(plainText(html)).toContain('Thursday, August 27, 2026');
  expect(html).toContain('href="/day/2026-08-27"');
  expect(html).toContain(
    'Thursday, August 27, 2026, future day, entry available',
  );
});

it('lets a blank future day open as a draft', async () => {
  const html = await renderInRouter(
    <CalendarPage requestedDay="2026-08-28" view={view} />,
  );

  expect(plainText(html)).toContain('Nothing written for this day yet.');
  expect(html).toContain('href="/day/2026-08-28"');
  expect(html).toContain('Friday, August 28, 2026, future day, no entry');
});

it('distinguishes stored Markdown from an unwritten day', async () => {
  const html = await renderInRouter(
    <CalendarPage requestedDay="2026-08-20" view={view} />,
  );

  expect(plainText(html)).toContain(
    'This day contains Markdown without readable prose.',
  );
});

it('shows the selected empty day and still offers its writing page', async () => {
  const html = await renderInRouter(
    <CalendarPage requestedDay="2026-08-24" view={view} />,
  );

  expect(plainText(html)).toContain('Nothing was written on this day.');
  expect(html).toContain('href="/day/2026-08-24"');
});

it('says today is still unwritten rather than that nothing was written', async () => {
  const html = await renderInRouter(
    <CalendarPage requestedDay={today} view={view} />,
  );

  expect(plainText(html)).toContain('Nothing written yet today.');
  expect(plainText(html)).not.toContain('Nothing was written on this day.');
  expect(html).toContain('href="/"');
});

it('completes the first and last calendar weeks with inert ruled cells', async () => {
  const html = await renderInRouter(
    <CalendarPage requestedDay="2026-08-19" view={view} />,
  );

  expect(html.match(/data-calendar-padding="true"/gu)).toHaveLength(
    augustPaddingCells,
  );
});

const monthStep = (html: string, label: string): string =>
  html.match(new RegExp(`<a[^>]*aria-label="${label}"[^>]*>`, 'u'))?.[0] ?? '';

it('dims the step before the first written month instead of dropping it', async () => {
  const html = await renderInRouter(
    <CalendarPage
      requestedDay={undefined}
      view={{ ...view, days: [], month: '2025-03' }}
    />,
  );
  const previous = monthStep(html, 'Previous month');

  expect(previous).toContain('aria-disabled="true"');
  expect(previous).not.toContain('href=');
  expect(monthStep(html, 'Next month')).toContain('month=2025-04');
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
