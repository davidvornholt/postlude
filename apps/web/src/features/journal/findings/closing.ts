/**
 * When the light goes out: the time a day was closed, how that goes with the
 * energy it was rated at, and how the day after a late night was rated.
 */

import { dayMinuteAt } from '../insights-clock.ts';
import { shiftJournalDate } from '../journal-day.ts';
import { journalCountLabel } from '../journal-labels.ts';
import {
  type Closed,
  closedDays,
  type FindingContext,
  findingOf,
  ratedAt,
  tooFew,
} from './context.ts';
import type { Finding, FindingPart } from './finding.ts';
import { nightPictureOf, quarter } from './night.ts';
import { cannotTell, countOf, minutesLabel, timeLabel } from './phrases.ts';
import {
  contrastOf,
  median,
  minimumRecent,
  quantile,
  shareContrastOf,
  shareOf,
} from './stats.ts';
import { litWhere, namedDay, windowRow } from './windows.ts';

const question = 'When does the light go out?';

/** Close times closer than this read as the same time. */
const timeFloor = 10;

const closeOf = (day: Closed): number => day.closeMinute;

type Said = {
  readonly sentence: string;
  readonly strength: number;
  readonly parts: ReadonlyArray<FindingPart>;
};

const nothingSaid: Said = { sentence: '', strength: 0, parts: [] };

/*
 * A light stands between these two close times: at its lowest for the early
 * tenth of the days and full for the late tenth. Measured against the latest
 * night instead, every ordinary evening would stand one step high.
 */
const earlyShare = 0.1;
const lateShare = 0.9;
const lowestLight = 0.1;

const latenessAmong = (
  closed: ReadonlyArray<Closed>,
): ((day: Closed) => number) => {
  const minutes = closed.map(closeOf);
  const early = quantile(minutes, earlyShare);
  const span = Math.max(1, quantile(minutes, lateShare) - early);
  return (day) =>
    Math.min(1, Math.max(lowestLight, (day.closeMinute - early) / span));
};

const energyPart = (closed: ReadonlyArray<Closed>): FindingPart => {
  const height = latenessAmong(closed);
  const rows = (
    [
      ['Fresh', 'fresh'],
      ['Okay', 'okay'],
      ['Drained', 'drained'],
    ] as const
  ).flatMap(([label, energy]) => {
    const days = ratedAt(closed, energy);
    return days.length === 0
      ? []
      : [
          windowRow(
            { label, value: timeLabel(median(days.map(closeOf))), days },
            height,
          ),
        ];
  });
  return {
    heading: 'By energy',
    caption:
      'One window a closed day, by the energy it was rated at. The later the day was closed, the higher its light stands. The time is the middle one of the group.',
    picture: { kind: 'rows', rows },
  };
};

const byEnergy = (closed: ReadonlyArray<Closed>): Said => {
  const drained = ratedAt(closed, 'drained');
  const fresh = ratedAt(closed, 'fresh');
  const contrast = contrastOf(drained.map(closeOf), fresh.map(closeOf), {
    centre: 'median',
    floor: timeFloor,
  });
  if (contrast === undefined) {
    return nothingSaid;
  }
  const times = `${timeLabel(contrast.first)} against ${timeLabel(contrast.second)}, on ${drained.length} and ${fresh.length} days`;
  const alike = contrast.unclear
    ? cannotTell('the light goes out later on drained or on fresh days', times)
    : `On drained and on fresh days it went out at about the same time (${times}).`;
  return {
    sentence: contrast.same
      ? alike
      : `On drained days the light went out ${minutesLabel(contrast.difference)} ${contrast.difference > 0 ? 'later' : 'earlier'} than on fresh ones (${times}).`,
    strength: contrast.strength,
    parts: [energyPart(closed)],
  };
};

const lateCloseShare = 0.75;

/** How the day after a late close was rated, against the day after the others. */
const dayAfter = (
  context: FindingContext,
  closed: ReadonlyArray<Closed>,
): Said => {
  const threshold =
    Math.round(quantile(closed.map(closeOf), lateCloseShare) / quarter) *
    quarter;
  const nextOf = (days: ReadonlyArray<Closed>) =>
    days
      .map((day) => context.on(shiftJournalDate(day.date, 1)))
      .filter((next) => next.energy !== null && next.date <= context.today);
  const afterLate = nextOf(closed.filter((day) => day.closeMinute > threshold));
  const afterOther = nextOf(
    closed.filter((day) => day.closeMinute <= threshold),
  );
  const drained = litWhere<(typeof afterLate)[number]>(
    (day) => day.energy === 'drained',
  );
  const late = shareOf(afterLate, (day) => day.energy === 'drained');
  const other = shareOf(afterOther, (day) => day.energy === 'drained');
  const contrast = shareContrastOf(late, other);
  if (contrast === undefined) {
    return nothingSaid;
  }
  const time = timeLabel(threshold);
  const alike = contrast.unclear
    ? cannotTell(
        `the day after a close past ${time} is rated drained more or less often than after an earlier one`,
        `on ${countOf(late)} and ${countOf(other)} days`,
      )
    : `After a close past ${time} the next day was rated drained about as often as after an earlier one (on ${countOf(late)} and ${countOf(other)} days).`;
  return {
    sentence: contrast.same
      ? alike
      : `After a close past ${time} the next day was rated drained on ${countOf(late)} days, after an earlier one on ${countOf(other)}.`,
    strength: contrast.strength,
    parts: [
      {
        heading: 'The day after',
        caption:
          'One window for each next day that was rated, lit where it was rated drained.',
        picture: {
          kind: 'rows',
          rows: [
            windowRow(
              {
                label: `After a close past ${time}`,
                value: `drained on ${late.hits}`,
                days: afterLate,
              },
              drained,
            ),
            windowRow(
              {
                label: 'After an earlier close',
                value: `drained on ${other.hits}`,
                days: afterOther,
              },
              drained,
            ),
          ],
        },
      },
    ],
  };
};

const midnight = dayMinuteAt(0);
const mostNamedDays = 12;

const pastMidnight = (
  context: FindingContext,
  closed: ReadonlyArray<Closed>,
): ReadonlyArray<FindingPart> => {
  const late = closed.filter((day) => day.closeMinute >= midnight);
  if (late.length === 0) {
    return [];
  }
  const shown = late.slice(-mostNamedDays).reverse();
  const share = `${journalCountLabel(late.length, 'day')} ran past midnight, of ${journalCountLabel(closed.length, 'closed day')}.`;
  return [
    {
      heading: 'Past midnight',
      caption:
        late.length > shown.length
          ? `${share} These are the latest ${shown.length}.`
          : share,
      picture: {
        kind: 'days',
        days: shown.map((day) =>
          namedDay(
            day,
            `closed ${timeLabel(day.closeMinute)}`,
            context.withYear,
          ),
        ),
      },
    },
  ];
};

export const lightsOut = (context: FindingContext): Finding => {
  const closed = closedDays(context.days);
  const basis = journalCountLabel(closed.length, 'closed day');
  if (closed.length < minimumRecent) {
    return tooFew(
      { id: 'lights-out', question, basis },
      `${context.the} has ${basis}.`,
    );
  }
  const energy = byEnergy(closed);
  const after = dayAfter(context, closed);
  const answer = `Usually at ${timeLabel(median(closed.map(closeOf)))}.`;
  const strength = Math.max(energy.strength, after.strength);
  const energyLeads = energy.strength >= after.strength;
  return findingOf({
    id: 'lights-out',
    question,
    answer,
    ...(strength === 0
      ? {}
      : {
          headline: energyLeads ? energy.sentence : after.sentence,
          // The night comes first, then the parts by energy, then the day after.
          headlinePart: energyLeads ? 1 : 1 + energy.parts.length,
        }),
    detail: [energy.sentence, after.sentence]
      .filter((sentence) => sentence !== '')
      .join(' '),
    basis,
    strength,
    parts: [
      {
        heading: 'The night',
        caption:
          'Every closed day is one small window, in the quarter of an hour in which it was closed. A journal day runs until 04:00.',
        picture: nightPictureOf(closed),
      },
      ...energy.parts,
      ...after.parts,
      ...pastMidnight(context, closed),
    ],
  });
};
