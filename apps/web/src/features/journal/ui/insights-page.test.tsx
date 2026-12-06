/**
 * Insights as it reaches the page, server-rendered, for an invented journal.
 *
 * These pages sit behind the sign-in, so the browser accessibility suite in
 * `a11y/routes.a11y.ts` never reaches them without a real GitHub OAuth round
 * trip. What matters about each range (the opening sentence, the days it
 * draws, what stands out, every question with its answer, and a structure a
 * screen reader can follow) is asserted here instead.
 */

import { describe, expect, it } from 'bun:test';

import { renderInRouter } from '#/shared/testing/render-in-router.tsx';
import { countElements, plainText } from '#/shared/testing/rendered-html.ts';
import type { InsightsView } from '../insights-view.ts';
import {
  allTimeOf,
  sampleInsightsView,
  sampleJournal,
} from '../testing/insights-view.ts';
import {
  sampleInsightsMonth,
  sampleInsightsWeek,
} from '../testing/insights-week-month.ts';
import { InsightsPage } from './insights-page.tsx';

const today = '2026-08-26';
const journal = sampleJournal(today, 900, 20_260_826);
const yearView = sampleInsightsView(
  journal,
  { kind: 'year', year: 2026 },
  today,
);
const pastYearView = sampleInsightsView(
  journal,
  { kind: 'year', year: 2025 },
  today,
);
const allTimeView = sampleInsightsView(
  journal,
  allTimeOf(journal, today),
  today,
);
const emptyView = sampleInsightsView([], { kind: 'year', year: 2026 }, today);

const render = (view: InsightsView): Promise<string> =>
  renderInRouter(<InsightsPage view={view} />);

const count = (html: string, pattern: RegExp): number =>
  html.match(pattern)?.length ?? 0;

const year = await render(yearView);
const pastYear = await render(pastYearView);
const allTime = await render(allTimeView);
const month = await render(sampleInsightsMonth);
const week = await render(sampleInsightsWeek);
const empty = await render(emptyView);

const questionButton = /<button\b[^>]*aria-expanded="false"[^>]*>/gu;
const openButton = /<button\b[^>]*aria-expanded="true"/gu;
const dayLink = /<a\b[^>]*href="\/day\/2026-10-\d\d"/gu;
const journalWord =
  /<span\b[^>]*class="[^"]*font-serif[^"]*"[^>]*lang="de"[^>]*>leicht<\/span>/u;
const currentYearLink = /<a\b[^>]*aria-current="page"[^>]*>(?:<[^>]*>)*Year/u;
const previousYearLink =
  /<a\b[^>]*aria-label="Previous year"[^>]*href="\/insights\?[^"]*year=2025"|<a\b[^>]*href="\/insights\?[^"]*year=2025"[^>]*aria-label="Previous year"/u;
const nextYearLink = /<a\b[^>]*aria-label="Next year"[^>]*>/u;

describe('the opening sentence', () => {
  it('says how much got written and how the days felt', () => {
    expect(plainText(year)).toContain(
      'So far in 2026 you wrote on 124 of 238 days, about 63,000 words. Most rated days were okay.',
    );
    expect(plainText(pastYear)).toContain(
      'In 2025 you wrote on 174 of 365 days, about 97,000 words.',
    );
    expect(plainText(allTime)).toContain(
      'Since March 2024 you have written on 461 of 900 days, about 246,000 words.',
    );
    expect(plainText(week)).toContain(
      'So far this week you wrote on 3 of 5 days, about 1,400 words.',
    );
  });

  it('counts the rated days by energy under it', () => {
    const text = plainText(year);
    expect(text).toContain('28 drained');
    expect(text).toContain('53 okay');
    expect(text).toContain('25 fresh');
    expect(text).toContain('18 not rated');
  });
});

describe('an empty journal', () => {
  it('says so, draws nothing else and offers no download', () => {
    const text = plainText(empty);
    expect(text).toContain(
      'Nothing written yet. Insights fill in as the days do.',
    );
    expect(text).not.toContain('What stands out');
    expect(text).not.toContain('Everything, by question');
    expect(text).not.toContain('Day by day');
    expect(text).not.toContain('Download the journal');
    expect(count(empty, questionButton)).toBe(0);
  });
});

describe('the days a range draws', () => {
  it('shows a week as its seven days, the ones that have begun as links', () => {
    const text = plainText(week);
    expect(text).toContain('Day by day');
    for (const said of [
      'Mon 26',
      '730 words',
      'Closed 22:10',
      'Fresh · A lot · Yes',
      'Closed 00:35',
      'Thu 29',
      'Not written',
      'Not closed',
      'Sat 31',
      'Sun 1',
    ]) {
      expect(text).toContain(said);
    }
    // Monday to Thursday open their day; today opens the plain address, and
    // the weekend has not begun.
    expect(count(week, dayLink)).toBe(4);
    expect(week).not.toContain('href="/day/2026-10-31"');
    expect(week).not.toContain('href="/day/2026-11-01"');
  });

  it('shows a month as a window a day, each begun day a link named by its date', () => {
    expect(plainText(month)).toContain('Day by day');
    expect(count(month, dayLink)).toBe(29);
    expect(month).toContain('aria-label="Thursday, October 1, 2026"');
    expect(month).not.toContain('href="/day/2026-10-31"');
  });

  it('draws no single day for a year or for all time', () => {
    expect(plainText(year)).not.toContain('Day by day');
    expect(plainText(allTime)).not.toContain('Day by day');
  });
});

describe('what stands out', () => {
  it('sets the three strongest findings large, with how they were chosen', () => {
    const text = plainText(year);
    expect(text).toContain('What stands out');
    for (const id of yearView.standouts) {
      const finding = yearView.findings.find((item) => item.id === id);
      expect(text).toContain(finding?.headline ?? 'missing');
    }
    expect(yearView.standouts).toHaveLength(3);
    expect(text).toContain('A pattern here is not a cause.');
  });

  it('says so where nothing stands out', () => {
    const text = plainText(month);
    expect(text).toContain(
      'Nothing lies far enough from the usual to stand out here. Every question is answered below.',
    );
    expect(text).not.toContain('A pattern here is not a cause.');
  });

  it('sets the journal’s own words in the journal’s face', () => {
    expect(year).toMatch(journalWord);
  });
});

describe('every question', () => {
  const views = [
    [year, yearView],
    [allTime, allTimeView],
    [month, sampleInsightsMonth],
    [week, sampleInsightsWeek],
  ] as const;

  it('is listed with its answer and what the answer rests on', () => {
    for (const [html, view] of views) {
      const text = plainText(html);
      expect(text).toContain('Everything, by question');
      for (const finding of view.findings) {
        expect(text).toContain(finding.question);
        expect(text).toContain(finding.answer);
        expect(text).toContain(finding.basis);
      }
    }
  });

  it('opens in place where it has days to show, and starts closed', () => {
    for (const [html, view] of views) {
      const withPictures = view.findings.filter(
        (finding) => finding.parts.length > 0,
      );
      expect(count(html, questionButton)).toBe(withPictures.length);
      expect(count(html, openButton)).toBe(0);
      for (const finding of withPictures) {
        expect(html).toContain(`aria-controls="answer-${finding.id}"`);
      }
    }
  });

  it('says a question it has too few days for in full, with nothing to open', () => {
    const text = plainText(month);
    expect(text).toContain(
      'Too few days to say. The month has 11 days you would repeat and 3 you would not.',
    );
    expect(month).not.toContain('aria-controls="answer-repeat"');
  });
});

describe('the range controls', () => {
  it('offers the four ranges on one track and marks the one shown', () => {
    const nav = year.slice(year.indexOf('aria-label="Insights range"'));
    const track = nav.slice(0, nav.indexOf('</nav>'));
    expect(plainText(`<nav ${track}</nav>`)).toContain('Week');
    expect(count(track, /<a\b/gu)).toBe(4);
    expect(count(track, /aria-current="page"/gu)).toBe(1);
    expect(track).toMatch(currentYearLink);
    expect(track).toContain('href="/insights?range=all"');
  });

  it('steps back, and keeps a step that cannot be taken in place', () => {
    expect(year).toMatch(previousYearLink);
    const next = nextYearLink.exec(year)?.[0];
    expect(next).toContain('aria-disabled="true"');
    expect(next).not.toContain('href=');
  });

  it('offers the way back to now only on a past range, and numbers a week', () => {
    expect(plainText(pastYear)).toContain('This year');
    expect(plainText(year)).not.toContain('This year');
    expect(plainText(week)).toContain('Week 44');
  });
});

describe('the page structure', () => {
  it('has one heading that names the page and the range', () => {
    for (const html of [year, allTime, month, week, empty]) {
      expect(countElements(html, 'h1')).toBe(1);
    }
    expect(plainText(year)).toContain('Insights: 2026');
    expect(plainText(month)).toContain('Insights: October 2026');
    expect(plainText(allTime)).toContain('Insights: Since March 2024');
  });

  it('keeps the download at the foot, under its own heading', () => {
    const text = plainText(year);
    expect(text).toContain('Your own copy');
    expect(text).toContain('Download the journal');
    expect(text.indexOf('Your own copy')).toBeGreaterThan(
      text.indexOf('Everything, by question'),
    );
  });
});
