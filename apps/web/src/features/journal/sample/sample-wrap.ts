/**
 * What /wrap would have stored for a made-up day: its metrics, in the shape
 * `DayMetricsSchema` holds them to, and the sample report that shows them.
 *
 * Version 1 is an older way of measuring the same day that didn't split time
 * into categories, so the review pages have a change of version to show.
 */

import { minutesBetween } from '../day-report-format.ts';
import type { DayMetrics } from '../schemas/day-metrics.ts';
import type { Energy, Progress, RepeatDay } from '../schemas/day-rating.ts';
import { isoAt, isWeekend } from './sample-clock.ts';
import {
  between,
  chance,
  type Random,
  type Span,
  within,
} from './sample-random.ts';

export const reportModel = 'Postlude preview sample';

/** The categories version 2 splits active time into, and their shares of it. */
const categoryShares = [
  { id: 'code', label: 'Coding', share: 0.38 },
  { id: 'writing', label: 'Writing', share: 0.14 },
  { id: 'meetings', label: 'Meetings', share: 0.18 },
  { id: 'mail', label: 'Mail and chat', share: 0.12 },
  { id: 'reading', label: 'Reading', share: 0.1 },
] as const;

const shareSpread = 0.4;
const calendarGapChance = 0.12;
const mailGapChance = 0.08;

type Ranges = {
  readonly startHour: Span;
  readonly endHour: Span;
  readonly active: Span;
  readonly prs: Span;
  readonly mails: Span;
};

const workday: Ranges = {
  startHour: { low: 7, high: 9 },
  endHour: { low: 17, high: 21 },
  active: { low: 280, high: 560 },
  prs: { low: 0, high: 5 },
  mails: { low: 2, high: 14 },
};
const weekend: Ranges = {
  startHour: { low: 9, high: 11 },
  endHour: { low: 14, high: 21 },
  active: { low: 30, high: 180 },
  prs: { low: 0, high: 1 },
  mails: { low: 0, high: 3 },
};
const offComputer: Span = { low: 60, high: 260 };
const appointments: Span = { low: 0, high: 150 };
const lastMinute = 59;

/**
 * How the day was rated, which goes with what was measured: a drained day
 * had more screen time, a day worth repeating more time away from it, and a
 * day of much felt progress more that landed.
 */
export type DayFeel = {
  readonly energy: Energy | null;
  readonly progress: Progress | null;
  readonly repeatDay: RepeatDay | null;
};

const screenBy = { drained: 1.18, okay: 1, fresh: 0.85 } as const;
const awayBy = { no: 0.7, partly: 1, yes: 1.3 } as const;
/** A list rather than an object, because `a_lot` is no property name. */
const landedBy: ReadonlyArray<{
  readonly progress: Progress;
  readonly share: number;
  readonly extra: number;
}> = [
  { progress: 'little', share: 0.3, extra: 0 },
  { progress: 'a_lot', share: 1.6, extra: 1 },
];

const landedOf = (random: Random, span: Span, feel: DayFeel | undefined) => {
  const drawn = within(random, span);
  const shaped = landedBy.find(({ progress }) => progress === feel?.progress);
  return shaped === undefined
    ? drawn
    : Math.round(drawn * shaped.share) + shaped.extra;
};

const categoriesOf = (random: Random, activeMinutes: number) =>
  categoryShares.map(({ id, label, share }) => ({
    id,
    label,
    minutes: Math.round(
      activeMinutes * share * (1 - shareSpread / 2 + random() * shareSpread),
    ),
  }));

/** A source /wrap reads that can be out of reach on a day. */
export type MetricsSource = 'calendar' | 'mail';

export type MetricsInput = {
  readonly random: Random;
  readonly date: string;
  /** The zone the journal keeps its days in. */
  readonly timeZone: string;
  readonly metricsVersion: 1 | 2;
  /** The sources out of reach that day. Left out, a source now and then is. */
  readonly unreachable?: ReadonlyArray<MetricsSource> | undefined;
  /** How the day was rated. Left out, the numbers are drawn without it. */
  readonly feel?: DayFeel | undefined;
};

/** Metrics for `date`, as /wrap would have measured it. */
export const sampleDayMetrics = ({
  random,
  date,
  timeZone,
  metricsVersion,
  unreachable,
  feel,
}: MetricsInput): DayMetrics => {
  const ranges = isWeekend(date) ? weekend : workday;
  const drawnActiveMinutes = Math.round(
    within(random, ranges.active) * screenBy[feel?.energy ?? 'okay'],
  );
  const calendarRead =
    unreachable === undefined
      ? !chance(random, calendarGapChance)
      : !unreachable.includes('calendar');
  const mailRead =
    unreachable === undefined
      ? !chance(random, mailGapChance)
      : !unreachable.includes('mail');
  const appointmentMinutes = calendarRead ? within(random, appointments) : null;
  const firstActivityAt = isoAt(
    date,
    within(random, ranges.startHour),
    between(random, 0, lastMinute),
    timeZone,
  );
  const lastActivityAt = isoAt(
    date,
    within(random, ranges.endHour),
    between(random, 0, lastMinute),
    timeZone,
  );
  // A day is never active for longer than from its first activity to its last.
  const activeMinutes = Math.min(
    drawnActiveMinutes,
    minutesBetween(firstActivityAt, lastActivityAt),
  );
  return {
    metricsVersion,
    day: date,
    activeMinutes,
    firstActivityAt,
    lastActivityAt,
    categories: metricsVersion === 1 ? [] : categoriesOf(random, activeMinutes),
    offComputerMinutes: Math.round(
      within(random, offComputer) * awayBy[feel?.repeatDay ?? 'partly'],
    ),
    appointmentMinutes,
    appointmentOffScreenMinutes:
      appointmentMinutes === null
        ? null
        : Math.round(appointmentMinutes * random()),
    landedPrs: landedOf(random, ranges.prs, feel),
    sentMails: [
      {
        mailbox: 'Work',
        count: mailRead ? within(random, ranges.mails) : null,
      },
      {
        mailbox: 'Personal',
        count: mailRead ? within(random, ranges.mails) : null,
      },
    ],
    coverage: [
      { source: 'activitywatch', status: 'complete' },
      { source: 'calendar', status: calendarRead ? 'complete' : 'unreachable' },
      { source: 'mail', status: mailRead ? 'complete' : 'unreachable' },
    ],
  };
};
