/**
 * The search page as it reaches the reader, server-rendered.
 *
 * Like Insights, this page sits behind the sign-in, so the browser
 * accessibility suite in `a11y/routes.a11y.ts` never reaches it. What matters
 * most here is what the page says when it has no days to show: not having been
 * asked anything, having been asked something with no words in it, and having
 * been asked something no day answers are three different answers, and only the
 * last one is a search that failed.
 */

import { expect, it } from 'bun:test';

import { renderInRouter } from '#/shared/testing/render-in-router.tsx';
import {
  attributeValue,
  countRecipe,
  elementAttributes,
  openingTag,
  plainText,
} from '#/shared/testing/rendered-html.ts';
import { journalLanguage } from '../journal-language.ts';
import type { SearchHit, SearchResults } from '../search-contract.ts';
import { forgetSearch, searchAsked } from '../search-memory.ts';
import { searchTerms } from '../search-query.ts';
import type { JournalStreetView } from '../services/calendar-fns.ts';
import { searchHitFixture } from '../testing/search-hit-fixture.ts';
import { SearchPage } from './search-page.tsx';
import type { SearchPageView } from './search-state.ts';

const today = '2026-08-26';
const words = 120;
const one = 1;
const two = 2;
const overLimitLength = 201;
const marks = /<mark\b/gu;
const languageAttribute = / lang="/gu;
const search = () => Promise.reject(new Error('SSR does not submit a search.'));

const hit = (
  date: string,
  prose: string,
  terms: ReadonlyArray<string>,
  reference = '',
): SearchHit =>
  searchHitFixture(terms)({
    date,
    words,
    journalText: prose,
    scriptureText: '',
    scriptureReferenceText: reference,
  });

/** Two written days, one in each of the journal's two years. */
const street: JournalStreetView = {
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
      date: '2026-03-01',
      journalWords: words,
      scriptureWords: 0,
      energy: 'fresh',
    },
  ],
};

const answered = (
  query: string,
  hits: ReadonlyArray<SearchHit> = [],
  more: Partial<SearchResults> = {},
): SearchResults => ({
  query,
  today,
  terms: searchTerms(query),
  found: hits.map(({ date }) => date).sort((a, b) => a.localeCompare(b)),
  hits,
  limited: false,
  ...more,
});

const renderView = (view: SearchPageView) =>
  renderInRouter(<SearchPage search={search} street={street} view={view} />);

const render = (results: SearchResults) =>
  renderView({ state: 'answered', results });

const rain = searchTerms('rain');

/*
 * An empty page under a search box reads as a search that found nothing, which
 * is not what has happened before anything is typed.
 */
it('invites a search rather than reporting an empty one', async () => {
  const html = await render(answered(''));
  expect(html).toContain('Every evening you have written is searchable');
  expect(html).not.toContain('No day holds all of those words');
});

it('says a typed line held no words to search for', async () => {
  const html = await render(answered('&&& ?!'));
  expect(html).toContain('That holds no words to search for');
  expect(html).not.toContain('No day holds all of those words');
});

it('says no day answered, and how to ask for more', async () => {
  const html = await render(answered('snow drifts'));
  expect(html).toContain('No day holds all of those words');
  expect(html).toContain('Fewer words, or shorter ones');
});

it('keeps an overlong native submission in the field and describes its error', async () => {
  const query = 'x'.repeat(overLimitLength);
  const html = await renderView({ state: 'invalid', query });
  const input = openingTag(html, 'input');
  const errorId = attributeValue(input, 'aria-describedby');
  expect(attributeValue(input, 'value')).toBe(query);
  expect(attributeValue(input, 'maxLength')).toBe('200');
  expect(attributeValue(input, 'aria-invalid')).toBe('true');
  expect(html).toContain(`id="${errorId}"`);
  expect(html).toContain('Use 200 characters or fewer');
});

it('keeps a failed query ready to retry', async () => {
  const html = await renderView({ state: 'failed', query: 'rain' });
  expect(attributeValue(openingTag(html, 'input'), 'value')).toBe('rain');
  expect(elementAttributes(html, 'button', 'Try again')).toContain(
    'type="submit"',
  );
  expect(html).toContain('Search is unavailable right now');
});

it('lists a found day as a link to the day it was written on', async () => {
  const html = await render(
    answered('rain', [hit('2026-03-01', 'The rain fell all night.', rain)]),
  );
  const link = elementAttributes(
    html,
    'a',
    'Sunday, March 1, 2026EveningThe rain fell all night.',
  );
  expect(attributeValue(link, 'href')).toBe('/day/2026-03-01');
});

/*
 * A tinted background is invisible to a reader who cannot see the tint, so the
 * matched words are an element and a heavier weight as well as a colour.
 */
it('marks the found words as marks rather than as a colour', async () => {
  const html = await render(
    answered('rain more', [
      hit('2026-03-01', 'Rain, and more rain.', searchTerms('rain more')),
    ]),
  );
  expect(html.match(marks)?.length).toBe(two);
  expect(html).toContain('font-medium');
});

it("sets the found writing in the journal's language and its labels and passage references in the page's", async () => {
  const html = await render(
    answered('rain proverbs', [
      hit(
        '2026-03-01',
        'The rain fell.',
        searchTerms('rain proverbs'),
        'Proverbs 12:5-13',
      ),
    ]),
  );
  const [, excerpt = ''] = html.split(`lang="${journalLanguage}">`);
  expect(plainText(excerpt)).toStartWith('The rain fell.');
  expect(plainText(html)).toContain('Proverbs 12:5-13');
  expect(html.match(languageAttribute)?.length).toBe(one);
});

it("marks a day report's words as the agent's", async () => {
  const evening = hit(
    '2026-03-01',
    'The rain fell.',
    searchTerms('rain kestrel'),
  );
  const html = await render(
    answered('rain kestrel', [
      {
        ...evening,
        sources: [
          ...evening.sources,
          {
            kind: 'day-report',
            excerpts: [
              {
                segments: [
                  { at: 0, match: false, text: '09:10–11:45 Fixed the ' },
                  { at: 22, match: true, text: 'kestrel' },
                  { at: 29, match: false, text: ' build.' },
                ],
                start: 'none',
                end: 'none',
              },
            ],
          },
        ],
      },
    ]),
  );
  const text = plainText(html);
  expect(text).toContain(
    'EveningThe rain fell.From the day report09:10–11:45 Fixed the kestrel build.',
  );
  expect(html.match(languageAttribute)?.length).toBe(one);
  const [, report = ''] = html.split('From the day report');
  expect(report).toContain('text-ink-muted');
  expect(report).not.toContain(`lang="${journalLanguage}"`);
});

it('counts one day as a day', async () => {
  const html = await render(
    answered('rain', [hit('2026-03-01', 'The rain fell.', rain)]),
  );
  expect(plainText(html)).toContain(`${one} day found.`);
});

it('counts several days as days', async () => {
  const html = await render(
    answered('rain', [
      hit('2026-03-02', 'More rain.', rain),
      hit('2026-03-01', 'The rain fell.', rain),
    ]),
  );
  expect(plainText(html)).toContain(`${two} days found.`);
});

/*
 * The count is of every day that holds the words. A list that stopped at its
 * limit says how many of them it shows, and how to get to the rest.
 */
it('says how many of the found days a full list shows', async () => {
  const html = await render(
    answered('rain', [hit('2026-03-01', 'The rain fell.', rain)], {
      found: ['2025-11-03', '2026-02-10', '2026-03-01'],
      limited: true,
    }),
  );
  const text = plainText(html);
  expect(text).toContain('3 days found.');
  expect(text).toContain(
    'The first 1 day is listed; select a house to list its month.',
  );
});

/* A result arriving without a page load has to be announced, not just drawn. */
it('answers inside a live region', async () => {
  const html = await render(answered('rain'));
  expect(elementAttributes(html, 'p', 'No days found.')).toContain(
    'aria-live="polite"',
  );
  expect(
    elementAttributes(
      html,
      'p',
      'No day holds all of those words. Fewer words, or shorter ones, will find more.',
    ),
  ).not.toContain('aria-live');
});

/*
 * The street shows a found day by its light, so the page says nothing by the
 * street alone: a house that holds a found day is a button that names its
 * month and its count, and every other house is a picture.
 */
it('makes a button of each house that holds a found day', async () => {
  const html = await render(
    answered('rain', [hit('2026-03-01', 'The rain fell.', rain)]),
  );
  const house = elementAttributes(html, 'button', 'MarMarch 2026, 1 day found');
  expect(attributeValue(house, 'name')).toBe('month');
  expect(attributeValue(house, 'value')).toBe('2026-03');
  expect(attributeValue(house, 'aria-pressed')).toBe('false');
  expect(plainText(html)).not.toContain('November 2025');
});

/*
 * A day can be found through its report alone, and such a day can be older
 * than the first written one. The count includes it, and a full list may have
 * no room for it, so its house is the only way to it.
 */
it('builds a house for a found day older than the first written one', async () => {
  const html = await render(
    answered('kestrel', [], { found: ['2024-12-14'], limited: true }),
  );
  const name = 'December 2024, 1 day found';
  expect(attributeValue(elementAttributes(html, 'button', name), 'value')).toBe(
    '2024-12',
  );
  const [, afterHouse = ''] = html.split('value="2024-12"');
  const [house = ''] = afterHouse.split('</button>');
  expect(countRecipe(house, 'bg-pane text-rating-none')).toBe(one);
  expect(plainText(html)).not.toContain('November 2024');
});

it('builds a house for a found day in a year after the one the page was loaded in', async () => {
  const html = await render(
    answered('kestrel', [], { found: ['2027-01-01'], limited: true }),
  );
  expect(html).toContain('value="2027-01"');
  expect(plainText(html)).toContain('January 2027, 1 day found');
});

it('has no buttons on the street before anything is asked', async () => {
  const html = await render(answered(''));
  expect(html).not.toContain('name="month"');
});

it('marks the house whose month is listed, and offers every day again', async () => {
  const html = await render(
    answered('rain', [hit('2026-03-01', 'The rain fell.', rain)], {
      found: ['2025-11-03', '2026-03-01'],
      month: '2026-03',
    }),
  );
  const text = plainText(html);
  expect(text).toContain('2 days found. 1 is in March 2026.');
  expect(
    attributeValue(
      elementAttributes(html, 'button', 'MarMarch 2026, 1 day found'),
      'aria-pressed',
    ),
  ).toBe('true');
  expect(elementAttributes(html, 'button', 'List all days')).toContain(
    'type="submit"',
  );
});

/*
 * A reader who opens a found day and comes back finds the answer still there,
 * although the address never held the words.
 */
it('opens on the last answer when the reader comes back to it', async () => {
  searchAsked()(
    answered('rain', [hit('2026-03-01', 'The rain fell all night.', rain)]),
  );
  try {
    const html = await render(answered(''));
    expect(attributeValue(openingTag(html, 'input'), 'value')).toBe('rain');
    expect(plainText(html)).toContain('The rain fell all night.');
  } finally {
    forgetSearch();
  }
});
