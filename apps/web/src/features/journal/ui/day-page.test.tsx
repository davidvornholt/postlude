/**
 * What a day's page shows before a single key is pressed.
 *
 * The page is rendered on the server, which is also the state a reader sees for
 * the moment before the editor attaches — so this is both the markup test and
 * the test that the entry is legible without JavaScript having done anything.
 *
 * The production-route browser scan stops at the sign-in page because getting
 * past it needs a real GitHub OAuth round trip. An isolated browser fixture
 * hydrates this same component for computed style, keyboard, and accessibility
 * checks. This test owns the server markup before hydration and the day's
 * route-independent content rules.
 */

import { expect, it } from 'bun:test';
import {
  attributeValue,
  elementAttributes,
  plainText,
} from '#/shared/testing/rendered-html.ts';
import type { WeekView } from '../services/week-fns.ts';
import { emptyEvening, testTimeZone } from '../testing/evening-view.ts';
import {
  entryOn,
  renderDay,
  renderDayWith,
  today,
} from './day-page-test-support.tsx';

/** The opening tag of a step of the week above the day, found by its name. */
const weekStep = (html: string, label: string): string =>
  html.match(new RegExp(`<a[^>]*aria-label="${label}"[^>]*>`, 'u'))?.[0] ?? '';

/**
 * The attributes of a day's link in the week above the day, found by what it
 * reads as: its label, then the month and year and what its window shows.
 * Today's link holds both ways it says so, in its label where that has room
 * and after it where it has none, and a screen shows one of them.
 */
const weekDay = (html: string, name: string): string =>
  elementAttributes(html, 'a', name);

const todayInWeek = 'Wed 26 · Today, August 2026';

const weekFloorPattern = /<nav aria-label="Week \d+".*?<\/nav>/su;

/** The week above the day: its seven windows and the steps at its ends. */
const weekFloor = (html: string): string =>
  weekFloorPattern.exec(html)?.[0] ?? '';

const headingSequence = (html: string): ReadonlyArray<string> =>
  Array.from(
    html.matchAll(/<(?<tag>h[1-6])[^>]*>(?<text>.*?)<\/h[1-6]>/gsu),
    (match) =>
      `${match.groups?.tag ?? ''}: ${plainText(match.groups?.text ?? '')}`,
  );

it('names the day in full, and how long ago it was', async () => {
  const html = await renderDay(entryOn({ date: '2026-08-24' }));

  // The title breaks after the weekday, and still reads as the whole date.
  expect(headingSequence(html)[0]).toBe('h1: Monday, August 24, 2026');
  expect(html).toContain('2 days ago');
});

/*
 * The week that holds the day stands above it as seven windows. Each leads to
 * its day's room, and its name says what its light shows: how much was
 * written, the energy it was rated at and whether it is closed, or that the
 * day has not begun. Today keeps the canonical root address.
 */
const storedWeek: WeekView = {
  days: [
    {
      closed: true,
      date: '2026-08-24',
      energy: 'fresh',
      journalWords: 300,
      scriptureWords: 12,
    },
    {
      closed: false,
      date: today,
      energy: null,
      journalWords: 0,
      scriptureWords: 0,
    },
    {
      closed: false,
      date: '2026-08-28',
      energy: null,
      journalWords: 40,
      scriptureWords: 0,
    },
  ],
  timeZone: testTimeZone,
};

it('shows the week above the day, each day a way into its room', async () => {
  const html = await renderDayWith(
    entryOn(),
    emptyEvening(today),
    [],
    storedWeek,
  );
  const floor = weekFloor(html);

  expect(floor).toContain('aria-label="Week 35"');
  expect(
    weekDay(floor, 'Mon 24, August 2026, 312 words, energy fresh, closed'),
  ).toContain('href="/day/2026-08-24"');
  expect(weekDay(floor, 'Tue 25, August 2026, nothing written')).toContain(
    'href="/day/2026-08-25"',
  );
  const todayLink = weekDay(floor, `${todayInWeek}, nothing written`);
  expect(todayLink).toContain('href="/"');
  expect(todayLink).toContain('aria-current="page"');
  expect(floor.match(/aria-current=/gu)?.length).toBe(1);
  // The days ahead lead to their rooms too, and show what was written ahead.
  expect(weekDay(floor, 'Thu 27, August 2026, not begun yet')).toContain(
    'href="/day/2026-08-27"',
  );
  expect(weekDay(floor, 'Fri 28, August 2026, 40 words')).toContain(
    'href="/day/2026-08-28"',
  );
  // Seven days and the two steps.
  expect(floor.match(/<a\b/gu)?.length).toBe(9);
});

/*
 * The open day's window shows the page as it stands, so words not saved yet
 * already count, whatever the week was read with.
 */
it('names the open day by what is on the page, not by what was stored', async () => {
  const html = await renderDayWith(
    entryOn({ journalMarkdown: 'A **long** evening.' }),
    emptyEvening(today),
    [],
    storedWeek,
  );

  expect(weekDay(html, `${todayInWeek}, 3 words`)).toContain('href="/"');
});

it('names the days by their dates alone when the week could not be read', async () => {
  const html = await renderDayWith(
    entryOn({ date: '2026-08-24' }),
    emptyEvening('2026-08-24'),
    [],
    'unavailable',
  );
  const floor = weekFloor(html);

  expect(weekDay(floor, 'Tue 25, August 2026')).toContain(
    'href="/day/2026-08-25"',
  );
  expect(weekDay(floor, todayInWeek)).toContain('href="/"');
  // The open day is on the page, so its own window is still known.
  expect(weekDay(floor, 'Mon 24, August 2026, nothing written')).toContain(
    'href="/day/2026-08-24"',
  );
});

/*
 * A step of a week lands on the same weekday and never past today: the week
 * that holds today has no next week, and its step says so instead of leaving.
 */
it('steps a week back from today and offers no week ahead', async () => {
  const html = await renderDay(entryOn());
  const next = weekStep(html, 'Next week');

  expect(weekStep(html, 'Previous week')).toContain('href="/day/2026-08-19"');
  expect(next).toContain('aria-disabled="true"');
  expect(next).not.toContain('href=');
});

it('steps from an earlier week to the same weekday of the next, or to today where that day has not begun', async () => {
  const monday = await renderDay(entryOn({ date: '2026-08-17' }));
  const friday = await renderDay(entryOn({ date: '2026-08-21' }));

  expect(weekStep(monday, 'Next week')).toContain('href="/day/2026-08-24"');
  expect(weekStep(friday, 'Next week')).toContain('href="/"');
});

/*
 * A day ahead of today is a legitimate draft surface, reached from the week,
 * the calendar or the keyboard. Its own window leads to it, and today is one
 * press back.
 */
it('labels a future day and keeps its dated address', async () => {
  const html = await renderDay(
    entryOn({ date: '2026-08-27', journalMarkdown: 'Already planned.' }),
  );
  const floor = weekFloor(html);

  expect(html).toContain('Tomorrow');
  expect(weekDay(floor, 'Thu 27, August 2026, 2 words')).toContain(
    'href="/day/2026-08-27"',
  );
  expect(weekDay(floor, `${todayInWeek}, nothing written`)).toContain(
    'href="/"',
  );
  expect(weekStep(floor, 'Previous week')).toContain('href="/day/2026-08-20"');
  expect(weekStep(floor, 'Next week')).toContain('aria-disabled="true"');
});

it('dims the previous-week step at the start of the journal calendar', async () => {
  const html = await renderDay(entryOn({ date: '0001-01-01' }));
  const previous = weekStep(html, 'Previous week');

  expect(headingSequence(html)[0]).toBe('h1: Monday, January 1, 1');
  expect(previous).toContain('aria-disabled="true"');
  expect(previous).not.toContain('href=');
  expect(weekStep(html, 'Next week')).toContain('href="/day/0001-01-08"');
});

it('renders supported low years without changing their calendar day', async () => {
  const year99 = await renderDay(entryOn({ date: '0099-01-01' }));
  const year100 = await renderDay(entryOn({ date: '0100-01-01' }));

  expect(headingSequence(year99)[0]).toBe('h1: Thursday, January 1, 99');
  expect(year99).toContain('href="/day/0098-12-31"');
  expect(headingSequence(year100)[0]).toBe('h1: Friday, January 1, 100');
  expect(year100).toContain('href="/day/0099-12-31"');
});

/**
 * The entry, before the editor exists. ProseMirror needs a live document to
 * attach to and has none while the page is being rendered, so an entry that
 * were left to the editor alone would arrive as an empty page and fill in
 * afterwards — and would be an empty page for good if the script never ran.
 */
it('renders the writing before the editor attaches', async () => {
  const html = await renderDay(
    entryOn({
      journalMarkdown: 'A **long** evening.\n\nThen a second thought.',
      scriptureMarkdown: 'On mercy.',
    }),
  );

  expect(html).toContain('<p>A <strong>long</strong> evening.</p>');
  expect(html).toContain('<p>Then a second thought.</p>');
  expect(html).toContain('<p>On mercy.</p>');
});

it('keeps entry headings below the page and section headings', async () => {
  const html = await renderDay(
    entryOn({
      journalMarkdown:
        '# Evening thought\n\n## What stayed\n\n- A **clear** thought\n- [A source](https://example.com)\n\n```ts\nconst kept = true;\n```',
      scriptureMarkdown: '# Morning thought\n\n## What opened',
    }),
  );

  expect(headingSequence(html)).toEqual([
    'h1: Wednesday, August 26, 2026',
    'h2: Morning scripture',
    'h3: Morning thought',
    'h4: What opened',
    'h2: Rate the day',
    'h2: Day report',
    'h2: Evening',
    'h3: Evening thought',
    'h4: What stayed',
    'h2: End of the day',
    'h2: Agent note',
    'h2: On this day',
  ]);
  expect(html).toContain('<strong>clear</strong>');
  expect(html).toContain('<a href="https://example.com">A source</a>');
  expect(html).toContain('<pre><code>const kept = true;</code></pre>');
});

/*
 * The passage opens at bibleserver in the NeÜ. The reference is stored broken
 * into parts and reassembled here, so what the page links to is what the parser
 * understood rather than the line that happened to be typed.
 */
it('links a stored reference to the passage it names', async () => {
  const html = await renderDay(
    entryOn({
      scriptureReference: {
        book: 'Proverbs',
        chapter: 12,
        verseStart: 5,
        verseEnd: 13,
      },
    }),
  );
  const link = elementAttributes(
    html,
    'a',
    'Read Proverbs 12:5-13 on bibleserver.com',
  );

  expect(attributeValue(link, 'href')).toBe(
    'https://www.bibleserver.com/Ne%C3%9C/Spr%C3%BCche12%2C5-13',
  );
  expect(link).toContain('rel="noreferrer"');
});

it('offers no passage link on a day with no reference', async () => {
  expect(await renderDay(entryOn())).not.toContain('bibleserver.com');
});

/*
 * A morning spent on a topic rather than a passage keeps the topic as it was
 * written, in the same field, and says what it was kept as.
 */
it('opens a stored topic in the line it was written in', async () => {
  const html = await renderDay(entryOn({ scriptureTopic: 'Forgiveness' }));

  expect(html).toContain('>Forgiveness</textarea>');
  expect(plainText(html)).toContain('Kept as a topic');
  expect(html).not.toContain('bibleserver.com');
});

it('ends on the same date in the years before the day being read', async () => {
  const html = await renderDayWith(
    entryOn({ date: '2026-08-24' }),
    emptyEvening('2026-08-24'),
    [
      {
        date: '2025-08-24',
        journalMarkdown: 'The year before.',
        scriptureMarkdown: '',
        yearsAgo: 1,
        words: 3,
      },
    ],
  );
  const text = plainText(html);

  expect(text).toContain('On this dayThe same date, in earlier years.');
  // One line for the year: the year, its opening words and the way there.
  expect(text).toContain('2025The year before.Open Sunday, August 24, 2025');
  expect(html).toContain('href="/day/2025-08-24"');
  // The memories come last, after the writing and the close.
  expect(text.indexOf('Why you did what you did')).toBeLessThan(
    text.indexOf('End of the day'),
  );
  expect(text.indexOf('End of the day')).toBeLessThan(
    text.indexOf('On this day'),
  );
});

/*
 * The counts are the writer's own running total, and they are counted from the
 * markdown rather than read from the row, so they are already right for text
 * that has not been saved yet. Markup does not count: three words of prose
 * behind two asterisks are three words.
 */
it('counts the prose rather than the markup', async () => {
  const html = await renderDay(
    entryOn({ journalMarkdown: 'A **long** evening.' }),
  );

  expect(html).toContain('3 words');
});
