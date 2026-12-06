import { expect, it } from 'bun:test';

import { renderInRouter } from '#/shared/testing/render-in-router.tsx';
import {
  classNames,
  elementAttributes,
  openingTag,
} from '#/shared/testing/rendered-html.ts';
import { readingMeasureClass } from '#/shared/ui/design-classes.ts';
import type { SearchResults } from '../search-contract.ts';
import { SearchPage } from './search-page.tsx';

const today = '2026-08-26';
const results: SearchResults = {
  query: '',
  today,
  terms: [],
  found: [],
  hits: [],
  limited: false,
};
const search = () => Promise.reject(new Error('SSR does not submit a search.'));
const html = await renderInRouter(
  <SearchPage
    search={search}
    street={{ today, earliest: undefined, days: [] }}
    view={{ state: 'answered', results }}
  />,
);
const measureNames = readingMeasureClass.split(' ');

it('keeps the search field inside the shared reading measure', () => {
  const formClasses = classNames(openingTag(html, 'form'));

  for (const name of measureNames) {
    expect(formClasses.has(name)).toBe(true);
  }
});

it('keeps what the page says under its field inside the shared reading measure', () => {
  const answerClasses = classNames(
    elementAttributes(
      html,
      'p',
      'Every evening you have written is searchable. A word is matched from its beginning, so “rain” also finds “rainy”.',
    ),
  );

  for (const name of measureNames) {
    expect(answerClasses.has(name)).toBe(true);
  }
});
