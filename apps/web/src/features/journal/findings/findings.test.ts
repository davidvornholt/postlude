import { describe, expect, it } from 'bun:test';

import type { InsightsView } from '../insights-view.ts';
import {
  allTimeOf,
  blankDay,
  sampleInsightsView,
  sampleJournal,
} from '../testing/insights-view.ts';
import {
  sampleInsightsMonth,
  sampleInsightsWeek,
} from '../testing/insights-week-month.ts';
import type { Finding, FindingId } from './finding.ts';

const today = '2026-08-26';
const journal = sampleJournal(today, 900, 20_260_826);
const year = sampleInsightsView(journal, { kind: 'year', year: 2026 }, today);
const allTime = sampleInsightsView(journal, allTimeOf(journal, today), today);
const august = sampleInsightsView(
  journal,
  { kind: 'month', month: '2026-08' },
  today,
);
/** The week before the one the journal ends in. */
const lastWeek = sampleInsightsView(
  journal,
  { kind: 'week', start: '2026-08-17' },
  today,
);
const views: ReadonlyArray<InsightsView> = [
  year,
  allTime,
  august,
  lastWeek,
  sampleInsightsMonth,
  sampleInsightsWeek,
];

const idsOf = (view: InsightsView) =>
  view.findings.map((finding) => finding.id);

const findingOf = (view: InsightsView, id: FindingId): Finding => {
  const finding = view.findings.find((item) => item.id === id);
  if (finding === undefined) {
    throw new Error(`The range has no ${id} finding.`);
  }
  return finding;
};

const sentencesOf = (finding: Finding): string =>
  [finding.answer, finding.headline, finding.detail].join(' ');

const causal =
  /\b(?:because|causes?d?|leads? to|led to|makes? you|made you|due to|thanks to|results? in|so that|therefore)\b/iu;

type Part = ReturnType<typeof findingOf>['parts'][number];

/** The days a part names, or none where it draws something else. */
const namedDaysOf = (part: Part | undefined) =>
  part?.picture.kind === 'days' ? part.picture.days : [];

const mostOftenNamed = /, most often [A-Z][a-z]+ \(\d+\)\.$/u;

describe('the questions a range is asked', () => {
  it('asks a year and all time everything, in the order the page lists it', () => {
    const asked: ReadonlyArray<FindingId> = [
      'lights-out',
      'repeat',
      'progress-energy',
      'landed',
      'screen',
      'words',
      'week',
      'year',
      'morning',
      'books',
      'runs',
      'evening',
      'day-after',
    ];
    expect(idsOf(year)).toEqual([...asked, 'year-earlier']);
    // All time has no year before it to set itself against.
    expect(idsOf(allTime)).toEqual([...asked]);
  });

  it('asks a week what a week can answer', () => {
    expect(idsOf(lastWeek)).toEqual([
      'lights-out',
      'usual',
      'words',
      'records',
      'screen',
      'evening',
      'books',
      'year-earlier',
    ]);
    expect(findingOf(lastWeek, 'words').question).toBe(
      'Which words are new this week?',
    );
    expect(findingOf(lastWeek, 'usual').question).toBe(
      'How does this week compare with your usual?',
    );
  });

  it('asks a month for its records and its usual too', () => {
    expect(idsOf(august)).toContain('usual');
    expect(idsOf(august)).toContain('records');
    expect(idsOf(august)).not.toContain('week');
    expect(idsOf(august)).not.toContain('year');
  });

  it('leaves out a question the range has no data for at all', () => {
    // The hand-made week is the whole of its journal: nothing came before it.
    expect(idsOf(sampleInsightsWeek)).not.toContain('usual');
    expect(idsOf(sampleInsightsWeek)).not.toContain('year-earlier');
  });

  it('asks nothing of a journal that holds nothing', () => {
    const empty = sampleInsightsView([], { kind: 'year', year: 2026 }, today);
    expect(empty.findings).toEqual([]);
    expect(empty.standouts).toEqual([]);
  });

  it('gives every question an answer and says what it rests on', () => {
    for (const view of views) {
      for (const finding of view.findings) {
        expect(finding.question.endsWith('?')).toBe(true);
        expect(finding.answer.endsWith('.')).toBe(true);
        expect(finding.basis).not.toBe('');
        // The picture the headline points at exists wherever there is one.
        expect(finding.headlinePart).toBeLessThan(
          Math.max(1, finding.parts.length),
        );
      }
    }
  });
});

describe('what stands out', () => {
  it('is three findings at most, the strongest first', () => {
    for (const view of views) {
      expect(view.standouts.length).toBeLessThanOrEqual(3);
      const strengths = view.standouts.map(
        (id) => findingOf(view, id).strength,
      );
      expect(strengths).toEqual([...strengths].sort((a, b) => b - a));
      const strongestLeftOut = Math.max(
        0,
        ...view.findings
          .filter((finding) => !view.standouts.includes(finding.id))
          .filter((finding) => !finding.thin)
          .map((finding) => finding.strength),
      );
      expect(Math.min(1, ...strengths)).toBeGreaterThanOrEqual(
        Math.min(1, strongestLeftOut),
      );
    }
  });

  it('never holds a finding that rests on too few days or found nothing', () => {
    for (const view of views) {
      for (const id of view.standouts) {
        const finding = findingOf(view, id);
        expect(finding.thin).toBe(false);
        expect(finding.strength).toBeGreaterThan(0);
        expect(finding.parts.length).toBeGreaterThan(0);
      }
    }
  });

  it('finds the ways the made-up journal leans', () => {
    expect(year.standouts).toEqual(['words', 'lights-out', 'evening']);
    expect(findingOf(year, 'lights-out').answer).toBe('Usually at 22:48.');
    expect(findingOf(year, 'lights-out').headline).toBe(
      'On drained days the light went out 47 min later than on fresh ones (23:27 against 22:41, on 23 and 22 days).',
    );
    expect(findingOf(year, 'screen').headline).toBe(
      'Drained days had 2 h 34 min more screen time than fresh ones (7 h 37 min against 5 h 3 min, on 20 and 21 days).',
    );
    expect(findingOf(year, 'words').answer).toBe(
      'leicht, Sonne and draußen mark fresh days; zäh, Bildschirm and Kopfschmerzen mark drained ones.',
    );
  });

  it('leaves a range without a clear finding with nothing standing out', () => {
    expect(sampleInsightsWeek.standouts).toEqual([]);
    expect(sampleInsightsMonth.standouts).toEqual([]);
  });
});

describe('honesty', () => {
  it('says there are too few days instead of comparing a handful', () => {
    const thin = sampleInsightsMonth.findings.filter((finding) => finding.thin);
    expect(thin.map((finding) => finding.id)).toEqual([
      'words',
      'repeat',
      'progress-energy',
      'landed',
      'morning',
      'day-after',
    ]);
    for (const finding of thin) {
      expect(finding.strength).toBe(0);
      expect(finding.answer.startsWith('Too')).toBe(true);
    }
    expect(findingOf(sampleInsightsMonth, 'repeat')).toMatchObject({
      answer: 'Too few days to say.',
      detail: 'The month has 11 days you would repeat and 3 you would not.',
      parts: [],
    });
  });

  it('does not call a word new while little was written before the range', () => {
    expect(findingOf(sampleInsightsWeek, 'words')).toMatchObject({
      thin: true,
      answer: 'Too little was written before this week to call a word new.',
    });
  });

  it('calls groups that lie close about the same, with their figures', () => {
    const answer = findingOf(year, 'year-earlier');
    expect(answer.detail).toContain(
      'were about the same in the close time, the length of the entry, the share of fresh days and screen time.',
    );
    expect(answer.detail).toContain(
      'The close time: 22:48 against 22:52, on 91 and 78 days.',
    );
    expect(answer.strength).toBe(0);
  });

  it('says the days are too few to tell where a wide gap rests on few of them', () => {
    const july = sampleInsightsView(
      journal,
      { kind: 'month', month: '2026-07' },
      today,
    );
    expect(findingOf(july, 'morning')).toMatchObject({
      answer:
        'Too few days to tell whether days with a morning scripture and days without differ in the length of the entry.',
      detail:
        'The length of the entry: 378 words against 657 words, on 8 and 12 days.',
      strength: 0,
      thin: false,
    });
  });

  it('says that no weekday or month stands out where none does', () => {
    expect(findingOf(year, 'week').answer).toBe(
      'No weekday stands out for how often you write (between 14 of 34 Mondays and 20 of 34 Wednesdays).',
    );
    expect(findingOf(year, 'year').detail).toContain(
      'No month stands out for fresh days.',
    );
    expect(findingOf(year, 'year').strength).toBe(0);
  });

  it('never says that one thing brings about another', () => {
    for (const view of views) {
      for (const finding of view.findings) {
        expect(sentencesOf(finding)).not.toMatch(causal);
        for (const part of finding.parts) {
          expect(`${part.heading} ${part.caption}`).not.toMatch(causal);
        }
      }
    }
  });

  it('counts only the days that have begun', () => {
    const future = [
      ...journal,
      {
        ...blankDay('2026-08-27'),
        journalWords: 5000,
        energy: 'fresh' as const,
        writeMinute: 0,
        text: 'Morgenland',
      },
    ];
    const withFuture = sampleInsightsView(
      future,
      { kind: 'year', year: 2026 },
      today,
    );
    expect(withFuture.summary).toEqual(year.summary);
    expect(withFuture.findings).toEqual(year.findings);
  });

  it('compares day metrics only under the newest version', () => {
    // The first half of the journal's reports is version 1, and the screen
    // finding rests on the second half alone.
    expect(findingOf(allTime, 'screen').basis).toBe(
      '357 measured days, since Jun 2, 2025',
    );
  });
});

describe('runs and records', () => {
  it('names the longest run, the longest dark stretch and the run under way', () => {
    const runs = findingOf(year, 'runs');
    expect(runs.answer).toBe(
      'The longest run was 11 written days in a row, from May 18 to May 28.',
    );
    expect(runs.detail).toContain(
      'The longest dark stretch was 15 days, from Feb 21 to Mar 7.',
    );
    expect(runs.detail).toContain('The run you are on is 5 days long.');
    const [run] = runs.parts;
    const days = namedDaysOf(run);
    expect(days).toHaveLength(11);
    expect(days[0]).toMatchObject({ date: '2026-05-18', label: 'May 18' });
  });

  it('says a date with its year only where the range spans several', () => {
    expect(findingOf(allTime, 'runs').answer).toBe(
      'The longest run was 18 written days in a row, from Jul 4, 2024 to Jul 21, 2024.',
    );
  });

  it('does not count a morning that only names its passage as a written day', () => {
    // In the hand-made month the weekends hold no words, though some note a
    // passage, so no run crosses a weekend and no dark day is in a run.
    const runs = findingOf(sampleInsightsMonth, 'runs');
    expect(runs.answer).toBe(
      'The longest run was 5 written days in a row, from Oct 5 to Oct 9.',
    );
    expect(runs.detail).toContain(
      'The longest dark stretch was 2 days, from Oct 3 to Oct 4.',
    );
  });

  it('names the days that hold a week’s records', () => {
    const records = findingOf(sampleInsightsWeek, 'records');
    expect(records.answer).toBe('The longest entry was 730 words, on Oct 26.');
    expect(records.detail).toContain(
      'The latest close was at 00:35, on Oct 28.',
    );
    expect(records.detail).toContain(
      'The earliest close was at 22:10, on Oct 26.',
    );
  });
});

describe('the night', () => {
  it('lays the closed days along the evening, past midnight after eleven', () => {
    const [night, pastMidnight] = findingOf(
      sampleInsightsWeek,
      'lights-out',
    ).parts;
    const picture = night?.picture.kind === 'night' ? night.picture : undefined;
    expect(picture?.columns.join('')).toHaveLength(3);
    expect(picture?.per).toBe(1);
    expect(pastMidnight?.heading).toBe('Past midnight');
    expect(namedDaysOf(pastMidnight).map((day) => day.date)).toEqual([
      '2026-10-28',
    ]);
  });
});

describe('what was read in the morning', () => {
  it('names the book read most only where one is ahead', () => {
    expect(findingOf(year, 'books').answer).toMatch(mostOftenNamed);
    // Two books, one morning each.
    expect(findingOf(sampleInsightsWeek, 'books').answer).toBe(
      '2 mornings in 2 of the 66 books.',
    );
  });

  it('names a single book as the only one', () => {
    const mornings = (['2026-08-24', '2026-08-25', '2026-08-26'] as const).map(
      (date) => ({
        ...blankDay(date),
        scriptureWords: 40,
        hasScripture: true,
        scriptureBook: 'Psalms',
        morningMinute: 180,
      }),
    );
    const view = sampleInsightsView(
      mornings,
      { kind: 'week', start: '2026-08-24' },
      today,
    );
    expect(findingOf(view, 'books').answer).toBe(
      '3 mornings in 1 of the 66 books: Psalms.',
    );
  });
});
