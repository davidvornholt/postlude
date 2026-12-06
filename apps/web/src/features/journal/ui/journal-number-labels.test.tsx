import { expect, it } from 'bun:test';

import { renderInRouter } from '#/shared/testing/render-in-router.tsx';
import { plainText } from '#/shared/testing/rendered-html.ts';
import { shiftJournalDate } from '../journal-day.ts';
import {
  allTimeOf,
  blankDay,
  sampleInsightsView,
} from '../testing/insights-view.ts';
import { EntryCounts } from './entry-counts.tsx';
import { InsightsLead } from './insights-lead.tsx';
import { OnThisDay } from './on-this-day.tsx';

const today = '2026-08-26';
const thousand = 1000;
const million = 1_000_000;

it('groups the Insights totals in the journal convention', async () => {
  const journal = [
    { ...blankDay(shiftJournalDate(today, 1 - thousand)), journalWords: 1 },
    { ...blankDay(today), journalWords: million - 1 },
  ];
  const html = await renderInRouter(
    <InsightsLead
      view={sampleInsightsView(journal, allTimeOf(journal, today), today)}
    />,
  );

  expect(plainText(html)).toContain(
    'you have written on 2 of 1,000 days, about 1,000,000 words.',
  );
});

it('groups live word and character counts in the journal convention', async () => {
  const thousandWords = `${'a '.repeat(thousand - 1)}a`;
  const thousandCharacters = 'a'.repeat(thousand);

  expect(
    plainText(await renderInRouter(<EntryCounts markdown={thousandWords} />)),
  ).toContain('1,000 words · 1,999 characters');
  expect(
    plainText(
      await renderInRouter(<EntryCounts markdown={thousandCharacters} />),
    ),
  ).toContain('1 word · 1,000 characters');
});

/*
 * A year is a name, not an amount, so the line of an earlier year is never
 * grouped the way a count is.
 */
it('leaves the year of an anniversary ungrouped, on its line and in its linked date', async () => {
  const html = await renderInRouter(
    <OnThisDay
      anniversaries={[
        {
          date: '1026-08-26',
          journalMarkdown: 'A distant beginning.',
          scriptureMarkdown: '',
          yearsAgo: thousand,
          words: 1,
        },
      ]}
      today={today}
    />,
  );

  expect(plainText(html)).toContain(
    '1026A distant beginning.Open Saturday, August 26, 1026',
  );
  expect(plainText(html)).not.toContain('1,026');
  expect(html).toContain('href="/day/1026-08-26"');
});
