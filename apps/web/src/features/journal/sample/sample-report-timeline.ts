/**
 * The timeline of a sample day's report, as /wrap draws one: the day in
 * parts, its moments, its screen time colored by area and its focus, the
 * appointments, pull requests and mail, and the lines of work agents ran on,
 * grouped by area, all made up within the day's first and last activity.
 * Every name in it is made up too, the moments, mail subjects and window
 * titles among them. The block lists every area of the day's metrics, in
 * their order, so an area keeps its color from day to day, as /wrap's do.
 */

import { isoInstantAt } from '../day-report-format.ts';
import type { DayMetrics } from '../schemas/day-metrics.ts';
import type {
  TimelineBlock,
  TimelineGroup,
  TimelineMark,
  TimelineRow,
} from '../schemas/day-report-timeline.ts';
import { type Random, type Span, within } from './sample-random.ts';
import { type SampleArea, screenRowsOf } from './sample-report-screen.ts';

const minuteMs = 60_000;
const minutesPerHour = 60;
const pullRequestNumbers: Span = { low: 100, high: 400 };
/** Where the first run starts, and how far apart the runs start, as shares of the day. */
const firstRunShare = 0.1;
const runSpacing = 0.2;
const runMinutes: Span = { low: 25, high: 80 };
const mostAppointments = 2;
const firstAppointmentShare = 0.2;
const appointmentSpacing = 0.4;
/** Where in a run its prompts are, as shares of it: at its start and halfway. */
const halfway = 0.5;
const promptShares = [0, halfway] as const;

/** A sample day's span and the clock its instants are written in. */
export type SampleSpan = {
  readonly start: number;
  readonly end: number;
  readonly offsetMinutes: number;
  readonly random: Random;
};

const at = (span: SampleSpan, ms: number): string =>
  isoInstantAt(ms, span.offsetMinutes);

/** A moment in the span, `share` of the way through it. */
const through = (span: SampleSpan, share: number): number =>
  span.start +
  Math.round(((span.end - span.start) * share) / minuteMs) * minuteMs;

/** Where the day's parts begin, as shares of its span, and what they are called. */
const intoTheWork = 0.38;
const wrappingUp = 0.72;
const partShares = [0, intoTheWork, wrappingUp] as const;
export const partTitles = [
  'A slow start',
  'Into the work',
  'Wrapping up',
] as const;

export type SamplePart = {
  readonly title: string;
  readonly start: string;
  readonly end: string;
};

export const samplePartsOf = (span: SampleSpan): ReadonlyArray<SamplePart> =>
  partShares.map((share, index) => ({
    title: partTitles[index] ?? `Part ${index + 1}`,
    start: at(span, through(span, share)),
    end: at(span, through(span, partShares[index + 1] ?? 1)),
  }));

/**
 * The lines of work agents ran on, the area of the day's metrics each belongs
 * to, and how many threads, each a run of its own, went into it. A day
 * without the area has none of its lines.
 */
const linesOfWork = [
  { label: 'Draw the report natively', area: 'code', threads: 2 },
  { label: 'Write up the release notes', area: 'writing', threads: 2 },
  { label: 'Read up on the axis', area: 'reading', threads: 1 },
] as const;

/** Notable moments of the day, as shares of it. */
const moments = [
  { share: 0.03, label: 'Coffee and a plan for the day' },
  { share: 0.3, label: 'Chose to color the timeline by area' },
  { share: 0.3, label: 'Found why the axis jumped' },
  { share: 0.5, label: 'A walk in the sun' },
  { share: 0.97, label: 'Called it a day' },
] as const;

const pullRequestTitles = [
  'Draw the day report from its document',
  'Keep the axis labels apart on a phone',
  'Give the sample days a timeline',
  'Name the timeline marks in the legend',
] as const;

/** What each made-up pull request changed, as its card says it. */
const pullRequestSummaries = [
  'The day report is now drawn from the document /wrap stores.',
  'The hours under the timeline no longer run into each other on a phone.',
  'Sample days now have a timeline, so the report can be tried without data.',
  'The legend now names each kind of mark the timeline draws.',
] as const;

const mailSubjects = [
  'Garden plan for Saturday',
  'Re: The shared calendar',
  'Notes from the planning call',
  'Invoice for October',
] as const;

/** A sample pull request, with a number that is the same for the same day. */
export type SamplePullRequest = {
  readonly repository: string;
  readonly number: number;
  readonly title: string;
  readonly summary: string;
  readonly at: string;
};

export const samplePullRequestsOf = (
  span: SampleSpan,
  count: number,
): ReadonlyArray<SamplePullRequest> =>
  Array.from({ length: count }, (_, index) => ({
    repository: index % 2 === 0 ? 'postlude' : 'agent-skills',
    number: within(span.random, pullRequestNumbers),
    title: pullRequestTitles[index % pullRequestTitles.length] ?? 'A change',
    summary:
      pullRequestSummaries[index % pullRequestSummaries.length] ??
      'It changed the day report.',
    at: at(span, through(span, (index + 1) / (count + 1))),
  }));

/** A run of a thread, with its prompts; the day's first run lands its first pull request. */
const runMarks = (
  span: SampleSpan,
  run: number,
  landed: ReadonlyArray<SamplePullRequest>,
): ReadonlyArray<TimelineMark> => {
  const start = through(span, firstRunShare + run * runSpacing);
  const minutes = within(span.random, runMinutes);
  const [first] = landed;
  const lands =
    run === 0 && first !== undefined
      ? {
          pullRequests: [
            {
              repository: first.repository,
              number: first.number,
              title: first.title,
            },
          ],
        }
      : {};
  return [
    {
      kind: 'run',
      start: at(span, start),
      end: at(span, start + minutes * minuteMs),
      ...lands,
    },
    ...promptShares.map((share, prompt) => ({
      kind: 'prompt' as const,
      at: at(span, start + Math.round(share * minutes) * minuteMs),
      ...(run === 2 && prompt === 1 ? { fromPhone: true } : {}),
    })),
  ];
};

/** A row for each line of work in an area the day has. */
const lineRows = (
  span: SampleSpan,
  areas: ReadonlyArray<SampleArea>,
  landed: ReadonlyArray<SamplePullRequest>,
): ReadonlyArray<TimelineRow> => {
  let run = 0;
  return linesOfWork.flatMap((line) => {
    const area = areas.find(({ id }) => id === line.area);
    if (area === undefined) {
      return [];
    }
    const marks = Array.from({ length: line.threads }, () => {
      run += 1;
      return runMarks(span, run - 1, landed);
    }).flat();
    return [
      {
        label: line.label,
        note: line.threads === 1 ? '1 thread' : `${line.threads} threads`,
        area: area.label,
        marks,
      },
    ];
  });
};

const appointmentTitles = ['Planning call', 'Review', 'Dentist'] as const;

const appointmentMarks = (
  span: SampleSpan,
  minutes: number,
): ReadonlyArray<TimelineMark> => {
  const count =
    minutes === 0
      ? 0
      : Math.min(mostAppointments, 1 + Math.floor(minutes / minutesPerHour));
  return Array.from({ length: count }, (_, index) => {
    const start = through(
      span,
      firstAppointmentShare + index * appointmentSpacing,
    );
    return {
      kind: 'appointment',
      title: appointmentTitles[index] ?? 'Appointment',
      start: at(span, start),
      end: at(span, start + Math.round(minutes / count) * minuteMs),
    };
  });
};

const mailMarks = (
  span: SampleSpan,
  metrics: DayMetrics,
): ReadonlyArray<TimelineMark> =>
  metrics.sentMails.flatMap(({ mailbox, count }) =>
    Array.from({ length: count ?? 0 }, (_, index) => ({
      kind: 'mail' as const,
      at: at(span, through(span, span.random())),
      mailbox,
      subject: mailSubjects[index % mailSubjects.length] ?? 'A note',
    })),
  );

/** Every area of the day's metrics, in their order, or one for all of the day where it has none. */
const areasOf = (metrics: DayMetrics): ReadonlyArray<SampleArea> =>
  metrics.categories.length === 0
    ? [
        {
          id: 'code',
          label: 'At the computer',
          minutes: metrics.activeMinutes ?? 0,
        },
      ]
    : metrics.categories.map((category) => ({
        ...category,
        minutes: category.minutes ?? 0,
      }));

const momentsRow = (span: SampleSpan): TimelineRow => ({
  label: 'Moments',
  marks: moments.map(({ share, label }) => ({
    kind: 'moment',
    at: at(span, through(span, share)),
    label,
  })),
});

const eventsGroup = (
  span: SampleSpan,
  metrics: DayMetrics,
  landed: ReadonlyArray<SamplePullRequest>,
): TimelineGroup => ({
  title: 'Events',
  rows: [
    {
      label: 'Calendar',
      marks: appointmentMarks(span, metrics.appointmentMinutes ?? 0),
    },
    {
      label: 'Pull requests',
      marks: landed.map(
        ({ repository, number, title, summary, at: landedAt }) => ({
          kind: 'pullRequest',
          repository,
          number,
          title,
          summary,
          at: landedAt,
        }),
      ),
    },
    { label: 'Sent mail', marks: mailMarks(span, metrics) },
  ],
});

export const sampleTimelineOf = (
  span: SampleSpan,
  metrics: DayMetrics,
  landed: ReadonlyArray<SamplePullRequest>,
): TimelineBlock => {
  const areas = areasOf(metrics);
  const spent = areas.filter(({ minutes }) => minutes > 0);
  const lines = lineRows(span, areas, landed);
  const day: TimelineGroup = {
    title: 'Day',
    rows: [
      {
        label: 'Parts',
        marks: samplePartsOf(span).map((part, index) => ({
          kind: 'part',
          number: index + 1,
          title: part.title,
          start: part.start,
          end: part.end,
        })),
      },
      momentsRow(span),
      ...screenRowsOf(
        span,
        spent,
        metrics.activeMinutes ??
          spent.reduce((sum, { minutes }) => sum + minutes, 0),
        metrics.focusMinutes !== null,
      ),
    ],
  };
  const byArea = areas.flatMap(({ label }) => {
    const rows = lines.filter(({ area }) => area === label);
    return rows.length === 0 ? [] : [{ title: label, rows }];
  });
  const unread = metrics.coverage
    .filter(({ status }) => status !== 'complete')
    .map(
      ({ source }) =>
        `The ${source} source wasn't read, so its marks are missing.`,
    );
  return {
    kind: 'timeline',
    heading: 'Timeline',
    areas: areas.map(({ label }) => label),
    groups: [day, eventsGroup(span, metrics, landed), ...byArea],
    ...(unread.length === 0 ? {} : { notes: unread }),
  };
};
