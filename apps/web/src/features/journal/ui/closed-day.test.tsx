/**
 * What a closed day shows before any script runs: each part folded to a line,
 * and the evening open on a day that is closed already when it is opened.
 */

import { expect, it } from 'bun:test';

import { attributeValue, plainText } from '#/shared/testing/rendered-html.ts';
import { entryOn, renderDayWith } from './day-page-test-support.tsx';
import {
  closedAt,
  eveningWith,
  renderEvening,
  reportMarker,
} from './evening-test-support.tsx';

/** The chevron that opens a folded row, found by what it is named. */
const foldToggle = (html: string, name: string): string =>
  html.match(new RegExp(`<button[^>]*aria-label="${name}"[^>]*>`, 'u'))?.[0] ??
  '';

/*
 * A day that is closed already when it is opened is there to be read, so its
 * evening stands open and the rows around it are one line each.
 */
it('opens a closed day on its evening, with the morning and the report folded to a line', async () => {
  const html = await renderDayWith(
    entryOn({
      journalMarkdown: 'A long evening.\n\nThen a second thought.',
      revision: 2,
      scriptureMarkdown: 'On mercy.',
      scriptureReference: {
        book: 'Proverbs',
        chapter: 12,
        verseStart: 5,
        verseEnd: 13,
      },
    }),
    eveningWith({
      rating: { energy: 'fresh', progress: 'solid', closedAt },
      report: true,
    }),
  );
  const text = plainText(html);

  expect(
    attributeValue(foldToggle(html, 'Hide the evening'), 'aria-expanded'),
  ).toBe('true');
  expect(
    attributeValue(
      foldToggle(html, 'Show the morning scripture'),
      'aria-expanded',
    ),
  ).toBe('false');
  expect(
    attributeValue(foldToggle(html, 'Show the report'), 'aria-expanded'),
  ).toBe('false');
  // Each folded line says what its row holds.
  expect(text).toContain('Morning scriptureProverbs 12:5-13');
  expect(text).toContain(`Day report${reportMarker}Synthetic Model 1`);
  expect(text).toContain(
    'EveningA long evening. Then a second thought.7 words',
  );
});

it('folds no row of a day that is still open', async () => {
  const html = await renderEvening(
    eveningWith({ rating: { energy: 'fresh', progress: 'solid' } }),
    'A long evening.',
  );

  expect(foldToggle(html, 'Hide the evening')).toBe('');
  expect(foldToggle(html, 'Show the evening')).toBe('');
  expect(foldToggle(html, 'Show the morning scripture')).toBe('');
});
