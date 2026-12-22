/**
 * The /wrap report every sample day carries, as a report document composed
 * the way /wrap composes one: the measured blocks from the day's metrics and
 * a made-up timeline, and a few words about them. It says that it is sample
 * data, so nobody mistakes it for a measured day, and every name in it is
 * made up.
 */

import { minutesText, offsetMinutesOf } from '../day-report-format.ts';
import {
  sentMailTable,
  sourcesSection,
} from '../day-report-measured-blocks.ts';
import { agentWorkOf } from '../day-report-timeline-work.ts';
import type { DayMetrics } from '../schemas/day-metrics.ts';
import type {
  ReportBlock,
  ReportDocument,
  TileValue,
} from '../schemas/day-report-blocks.ts';
import { reportDocumentVersion } from '../schemas/day-report-blocks.ts';
import type { RichText } from '../schemas/day-report-text.ts';
import type {
  TimelineBlock,
  TimelineMark,
  TimelineRow,
} from '../schemas/day-report-timeline.ts';
import { seededRandom } from './sample-random.ts';
import {
  partTitles,
  type SamplePullRequest,
  type SampleSpan,
  samplePartsOf,
  samplePullRequestsOf,
  sampleTimelineOf,
} from './sample-report-timeline.ts';

const minuteMs = 60_000;
const secondsPerMinute = 60;
const hourMs = 60 * minuteMs;
/** A day without measured activity is drawn from nine to five. */
const fallbackStartHour = 9;
const fallbackEndHour = 17;

const minutes = (value: number | null): TileValue =>
  value === null ? null : { minutes: value };

const spanOf = (metrics: DayMetrics): SampleSpan => {
  const day = Date.parse(`${metrics.day}T00:00:00Z`);
  const start =
    metrics.firstActivityAt === null
      ? day + fallbackStartHour * hourMs
      : Date.parse(metrics.firstActivityAt);
  const end =
    metrics.lastActivityAt === null
      ? day + fallbackEndHour * hourMs
      : Date.parse(metrics.lastActivityAt);
  return {
    start,
    end: Math.max(end, start + minuteMs),
    offsetMinutes:
      metrics.firstActivityAt === null
        ? 0
        : offsetMinutesOf(metrics.firstActivityAt),
    random: seededRandom(Number(metrics.day.replaceAll('-', ''))),
  };
};

const rowsOf = (timeline: TimelineBlock): ReadonlyArray<TimelineRow> =>
  timeline.groups.flatMap((group) => group.rows);

/** Every agent's run, each a thread of its own. */
const runsOf = (timeline: TimelineBlock) =>
  rowsOf(timeline).flatMap((row) =>
    row.marks.flatMap((mark: TimelineMark) =>
      mark.kind === 'run'
        ? [
            {
              start: Date.parse(mark.start),
              end: Date.parse(mark.end),
              threads: mark.threads ?? [],
            },
          ]
        : [],
    ),
  );

/** The most runs going at once, which is as many as go when one of them starts. */
const peakOf = (runs: ReturnType<typeof runsOf>): number =>
  Math.max(
    0,
    ...runs.map(
      ({ start }) =>
        runs.filter((other) => other.start <= start && start < other.end)
          .length,
    ),
  );

/** The screen time with a T3 Code thread in front. */
const t3MinutesOf = (timeline: TimelineBlock): number =>
  Math.round(
    rowsOf(timeline)
      .filter((row) => row.area === undefined)
      .flatMap((row) => row.marks)
      .flatMap((mark) => (mark.kind === 'screen' ? (mark.inFront ?? []) : []))
      .reduce(
        (sum, front) => sum + (front.kind === 'thread' ? front.seconds : 0),
        0,
      ) / secondsPerMinute,
  );

const promptsOf = (timeline: TimelineBlock) => {
  const prompts = timeline.groups
    .flatMap((group) => group.rows)
    .flatMap((row) => row.marks)
    .flatMap((mark) => (mark.kind === 'prompt' ? [mark] : []));
  return {
    count: prompts.length,
    threads: new Set(prompts.map(({ thread }) => thread)).size,
    fromPhone: prompts.filter((prompt) => prompt.fromPhone === true).length,
  };
};

const tilesOf = (metrics: DayMetrics, timeline: TimelineBlock): ReportBlock => {
  const runs = runsOf(timeline);
  const agents = agentWorkOf(rowsOf(timeline));
  const runMinutes = Math.round(
    runs.reduce((sum, { start, end }) => sum + end - start, 0) / minuteMs,
  );
  const threadCount = new Set(runs.flatMap(({ threads }) => threads)).size;
  const prompts = promptsOf(timeline);
  return {
    kind: 'tiles',
    tiles: [
      {
        label: 'Agent time',
        value: { minutes: agents?.minutes ?? 0 },
        note: [
          `${minutesText(agents?.withoutYouMinutes ?? 0)} without you at the screen · ${minutesText(runMinutes)} across ${threadCount} threads · up to ${peakOf(runs)} at once`,
        ],
      },
      {
        label: 'Prompts',
        value: { count: prompts.count },
        note: [
          `In ${prompts.threads} threads · ${prompts.fromPhone} from the phone`,
        ],
      },
      { label: 'Appointments', value: minutes(metrics.appointmentMinutes) },
    ],
  };
};

const partTexts: ReadonlyArray<RichText> = [
  ['Mail first, then a slow look at what the day should hold.'],
  [
    'The longest stretch of the day went into one change, ',
    { emphasis: 'from start to finish' },
    ', with an agent alongside.',
  ],
  [
    'Reviews, a last pull request that ',
    { code: 'bun test' },
    ' had stopped once, and the notes for tomorrow.',
  ],
];

const partsOf = (span: SampleSpan): ReportBlock => ({
  kind: 'parts',
  parts: samplePartsOf(span).map((part, index) => ({
    ...part,
    text: [partTexts[index] ?? ['More of the same.']],
  })),
});

const appointmentsSection = (
  timeline: TimelineBlock,
): ReadonlyArray<ReportBlock> => {
  const appointments = timeline.groups
    .flatMap((group) => group.rows)
    .flatMap((row) => row.marks)
    .flatMap((mark) => (mark.kind === 'appointment' ? [mark] : []));
  return appointments.length === 0
    ? []
    : [
        {
          kind: 'section',
          heading: 'Appointments',
          blocks: [
            {
              kind: 'list',
              items: appointments.map(({ title, start, end }) => ({
                text: [title ?? 'Appointment'],
                time: { start, end },
              })),
            },
          ],
        },
      ];
};

const pullRequestsSection = (
  landed: ReadonlyArray<SamplePullRequest>,
): ReadonlyArray<ReportBlock> =>
  landed.length === 0
    ? []
    : [
        {
          kind: 'section',
          heading: 'Pull requests landed',
          note: `${landed.length} landed`,
          collapsed: true,
          blocks: [
            {
              kind: 'list',
              items: landed.map((pullRequest) => ({
                text: [
                  {
                    link: pullRequest.title,
                    href: `https://example.com/${pullRequest.repository}/pull/${pullRequest.number}`,
                  },
                ],
                time: { at: pullRequest.at },
                meta: `${pullRequest.repository} #${pullRequest.number}`,
              })),
            },
          ],
        },
      ];

/** What /wrap counts that has no place on the timeline. */
const factsSection = (timeline: TimelineBlock): ReportBlock => {
  const t3Minutes = t3MinutesOf(timeline);
  return {
    kind: 'section',
    heading: 'How the day went',
    blocks: [
      {
        kind: 'facts',
        items: [
          {
            term: 'Output',
            details: [
              ['3 tasks marked done in Super Productivity.'],
              ['4 threads settled in T3 Code.'],
            ],
          },
          ...(t3Minutes === 0
            ? []
            : [
                {
                  term: 'Steering',
                  details: [
                    [
                      `${minutesText(t3Minutes)} of your screen time was in T3 Code.`,
                    ],
                  ],
                },
              ]),
          {
            term: 'Direction',
            details: [['2 of 3 tasks due on the day were done by its end.']],
          },
          {
            term: 'Efficiency',
            details: [
              [
                'From an agent finishing to your next prompt in that thread: a median of 6 min over 9 replies.',
              ],
            ],
          },
        ],
      },
    ],
  };
};

/** The sample report for a day of sample metrics, the same every time for the same day. */
export const sampleReportDocument = (metrics: DayMetrics): ReportDocument => {
  const span = spanOf(metrics);
  // On days with enough time away, leave the morning quiet after coffee.
  const awayMinutes = 240;
  const afterCoffee = span.start + awayMinutes * minuteMs;
  const work =
    (metrics.offComputerMinutes ?? 0) >= awayMinutes &&
    span.end - afterCoffee >= (metrics.activeMinutes ?? 0) * minuteMs
      ? { ...span, start: afterCoffee }
      : span;
  const landed = samplePullRequestsOf(work, metrics.landedPrs ?? 0);
  const timeline = sampleTimelineOf(span, work, metrics, landed);
  return {
    version: reportDocumentVersion,
    blocks: [
      {
        kind: 'callout',
        tone: 'note',
        text: ['Sample data for a preview. Nothing here was measured.'],
      },
      {
        kind: 'section',
        heading: 'The day in parts',
        blocks: [
          {
            kind: 'paragraph',
            text: [
              `A day in ${partTitles.length} parts: a slow start, a long stretch on one change, and a tidy end.`,
            ],
          },
          partsOf(span),
        ],
      },
      tilesOf(metrics, timeline),
      timeline,
      factsSection(timeline),
      ...appointmentsSection(timeline),
      ...pullRequestsSection(landed),
      ...sentMailTable(metrics),
      ...sourcesSection(metrics),
    ],
  };
};
