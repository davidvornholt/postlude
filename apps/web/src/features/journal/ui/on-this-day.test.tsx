import { expect, it } from 'bun:test';

import { renderInRouter } from '#/shared/testing/render-in-router.tsx';
import {
  attributeValue,
  openingTag,
  plainText,
} from '#/shared/testing/rendered-html.ts';
import { OnThisDay } from './on-this-day.tsx';

const today = '2027-03-04';
const leapDayNote =
  'Written on a leap day, and shown on February 28 because this year has no February 29.';
const button = /<button\b(?<attributes>[^>]*)>/gu;
const tag = /<[^>]+>/gu;

/** What each chevron that opens a year is named. */
const toggleNames = (html: string): ReadonlyArray<string> =>
  Array.from(html.matchAll(button), (match) =>
    attributeValue(match.groups?.attributes ?? '', 'aria-label'),
  );

it('names a leap day read on February 28 by its own date and says why it is there', async () => {
  const html = await renderInRouter(
    <OnThisDay
      anniversaries={[
        {
          date: '2024-02-29',
          journalMarkdown: 'The extra day went to the garden.',
          leapDayOnFebruary28: true,
          scriptureMarkdown: '',
          yearsAgo: 3,
          words: 6,
        },
        {
          date: '2024-02-28',
          journalMarkdown: 'The usual last day of February.',
          scriptureMarkdown: '',
          yearsAgo: 3,
          words: 6,
        },
      ]}
      today={today}
    />,
  );
  const text = plainText(html);

  // Each year is opened by its own date, so the two lines of 2024 differ.
  expect(toggleNames(html)).toEqual([
    'Show Thursday, February 29, 2024',
    'Show Wednesday, February 28, 2024',
  ]);
  // The leap day's line says which day it is, and its link leads to it.
  expect(text).toContain(
    '2024Feb 29The extra day went to the garden.Open Thursday, February 29, 2024',
  );
  expect(html).toContain('href="/day/2024-02-29"');
  // The open year says why it is there, and only the leap day's does.
  expect(text.split(leapDayNote)).toHaveLength(2);
  expect(text.split('Feb 29')).toHaveLength(2);
  expect(text).toContain(
    '2024The usual last day of February.Open Wednesday, February 28, 2024',
  );
});

it('folds each year to its opening and keeps a studied topic', async () => {
  const html = await renderInRouter(
    <OnThisDay
      anniversaries={[
        {
          date: '2025-11-07',
          journalMarkdown: '',
          scriptureMarkdown: '',
          scriptureTopic: 'Patience',
          yearsAgo: 1,
          words: 0,
        },
      ]}
      today="2026-11-07"
    />,
  );
  const text = plainText(html);

  const toggle = openingTag(html, 'button');
  const bodyId = attributeValue(toggle, 'aria-controls');
  const body = html
    .match(tag)
    ?.find((opening) => opening.includes(`id="${bodyId}"`));

  // Folded, the year's words are on the page but out of reach until opened.
  expect(attributeValue(toggle, 'aria-expanded')).toBe('false');
  expect(bodyId).not.toBe('');
  expect(body).toContain(' inert=""');
  // The folded year shows the topic as its opening, and the open year shows
  // it as the morning's study.
  expect(text.split('Patience')).toHaveLength(3);
  expect(text).toContain('2025PatienceOpen Friday, November 7, 2025');
  expect(html).toContain('href="/day/2025-11-07"');
});

it('shows a year’s brief on its line in place of its opening words', async () => {
  const html = await renderInRouter(
    <OnThisDay
      anniversaries={[
        {
          date: '2025-11-07',
          journalMarkdown: 'The opening words of that day.',
          scriptureMarkdown: '',
          yearsAgo: 1,
          words: 6,
          brief: { text: 'A day of rain and long reading.', lang: 'en' },
        },
      ]}
      today="2026-11-07"
    />,
  );
  const text = plainText(html);

  // The year is still opened by its date alone.
  expect(toggleNames(html)).toEqual(['Show Friday, November 7, 2025']);
  // The line is cut where it ends, so the open year gives the brief in full
  // and says whose words it is.
  expect(text).toContain(
    '2025A day of rain and long reading.Open Friday, November 7, 2025',
  );
  expect(text).toContain(
    'In brief, written by an agentA day of rain and long reading.',
  );
  expect(text.split('A day of rain and long reading.')).toHaveLength(3);
  expect(html.split('lang="en">A day of rain and long reading.')).toHaveLength(
    3,
  );
  // The opening words are left to the open year.
  expect(text.split('The opening words of that day.')).toHaveLength(2);
});

it('says when no earlier year has this date', async () => {
  const html = await renderInRouter(
    <OnThisDay anniversaries={[]} today="2026-11-07" />,
  );

  expect(plainText(html)).toContain(
    'On this dayNothing was written on this date in an earlier year.',
  );
  expect(html).not.toContain('aria-expanded');
});
