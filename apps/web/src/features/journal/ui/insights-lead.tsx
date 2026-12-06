/**
 * The range in a sentence or two, before any picture: how much got written
 * and how the days felt. It is what a reader who looks for five seconds takes
 * away, so it is set large as prose, and it says "so far" while the range is
 * still going.
 *
 * Under it the rated days lie side by side as one long window, a stretch of
 * light for each energy, with a legend that carries the counts. The legend is
 * also where the page says once which colour is which energy, for every
 * picture below.
 */

import { energyOptions } from '../evening-labels.ts';
import {
  type InsightsRange,
  rangeIncludes,
  rangeLabel,
  rangeNoun,
} from '../insights-range.ts';
import type { InsightsView, RangeSummary } from '../insights-view.ts';
import { parseJournalDate } from '../journal-day.ts';
import {
  journalCountLabel,
  journalMonthLabel,
  journalNumberLabel,
} from '../journal-labels.ts';
import type { Energy } from '../schemas/day-rating.ts';
import { type WindowLight, windowLightOf } from '../window-light.ts';
import { MiniWindow } from './day-window.tsx';

const leadClass =
  'max-w-[44rem] text-balance font-light text-2xl text-ink leading-tight sm:text-[1.875rem]';

/** Words are said to the nearest hundred or thousand: the lead is a glance. */
const roundTo = [
  { from: 10_000, step: 1000 },
  { from: 1000, step: 100 },
] as const;

const aboutWords = (words: number): string => {
  const rounding = roundTo.find(({ from }) => words >= from);
  return rounding === undefined
    ? journalCountLabel(words, 'word')
    : `about ${journalNumberLabel(Math.round(words / rounding.step) * rounding.step)} words`;
};

const opening = (view: InsightsView, current: boolean): string => {
  const { range } = view;
  if (range.kind === 'all') {
    const { year, month } = parseJournalDate(view.earliest ?? view.today);
    return `Since ${journalMonthLabel(month)} ${year} you have written`;
  }
  if (range.kind === 'week') {
    return current ? 'So far this week you wrote' : 'That week you wrote';
  }
  return `${current ? 'So far in' : 'In'} ${rangeLabel(range)} you wrote`;
};

/** "Most rated days were okay.", or how the two most frequent tie. */
const feltSentence = ({ energy }: RangeSummary): string => {
  const ranked = energyOptions
    .map(({ value, label }) => ({
      count: energy[value],
      label: label.toLowerCase(),
    }))
    .sort((first, second) => second.count - first.count);
  const [most, next] = ranked;
  if (most === undefined || most.count === 0) {
    return '';
  }
  return next !== undefined && next.count === most.count
    ? ` Rated days were as often ${most.label} as ${next.label}.`
    : ` Most rated days were ${most.label}.`;
};

const emptySentence = (range: InsightsRange, current: boolean): string => {
  const noun = rangeNoun(range.kind);
  if (range.kind === 'all') {
    return 'Nothing written yet.';
  }
  return current
    ? `Nothing written yet this ${noun}.`
    : `Nothing was written that ${noun}.`;
};

const leadOf = (view: InsightsView): string => {
  const { range, summary } = view;
  const current = rangeIncludes(range, view.today);
  if (view.earliest === undefined) {
    return 'Nothing written yet. Insights fill in as the days do.';
  }
  if (summary.elapsed === 0) {
    return `This ${rangeNoun(range.kind)} has not started yet.`;
  }
  if (summary.written === 0) {
    return `${emptySentence(range, current)}${feltSentence(summary)}`;
  }
  return `${opening(view, current)} on ${journalNumberLabel(summary.written)} of ${journalCountLabel(summary.elapsed, 'day')}, ${aboutWords(summary.words)}.${feltSentence(summary)}`;
};

type Stretch = {
  readonly key: Energy | 'unrated';
  readonly count: number;
  readonly label: string;
  readonly light: WindowLight;
};

const fillClass: Readonly<Record<WindowLight, string>> = {
  none: 'fill-rating-none',
  low: 'fill-rating-low',
  middle: 'fill-rating-middle',
  high: 'fill-rating-high',
};

const stretchesOf = (summary: RangeSummary): ReadonlyArray<Stretch> =>
  [
    ...energyOptions.map(({ value, label }) => ({
      key: value,
      count: summary.energy[value],
      label: label.toLowerCase(),
      light: windowLightOf(value),
    })),
    {
      key: 'unrated' as const,
      count: summary.unrated,
      label: 'not rated',
      light: 'none' as const,
    },
  ].filter((stretch) => stretch.count > 0);

/** The share of the strip left dark between two stretches of light. */
const gapShare = 0.006;
const legendFill = 0.5;

/**
 * The stretches as one drawing, scaled to the width it is given. Each stretch
 * is as long as its count of days, so the drawing's own units are days.
 */
const MixStrip = ({
  stretches,
}: {
  readonly stretches: ReadonlyArray<Stretch>;
}) => {
  const total = stretches.reduce((sum, { count }) => sum + count, 0);
  const gap = total * gapShare;
  let start = 0;
  const placed = stretches.map((stretch) => {
    const x = start;
    start += stretch.count;
    return { ...stretch, x };
  });
  return (
    <div aria-hidden="true" className="max-w-[30rem] bg-pane p-[3px]">
      <svg
        className="block h-[10px] w-full"
        preserveAspectRatio="none"
        viewBox={`0 0 ${total} 1`}
      >
        <title>How the rated days felt</title>
        {placed.map(({ key, count, light, x }) => (
          <rect
            className={fillClass[light]}
            height="1"
            key={key}
            width={Math.max(0, count - (x + count < total ? gap : 0))}
            x={x}
          />
        ))}
      </svg>
    </div>
  );
};

const EnergyMix = ({ summary }: { readonly summary: RangeSummary }) => {
  const stretches = stretchesOf(summary);
  if (stretches.length === 0) {
    return null;
  }
  return (
    <div className="mt-8">
      <MixStrip stretches={stretches} />
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-ink-muted text-sm">
        {stretches.map(({ key, count, label, light }) => (
          <li className="flex items-center gap-2" key={key}>
            <MiniWindow fill={legendFill} light={light} />
            <span className="tabular-nums">
              {`${journalNumberLabel(count)} ${label}`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const InsightsLead = ({ view }: { readonly view: InsightsView }) => (
  <div>
    <p className={leadClass}>{leadOf(view)}</p>
    {view.earliest === undefined ? null : <EnergyMix summary={view.summary} />}
  </div>
);
