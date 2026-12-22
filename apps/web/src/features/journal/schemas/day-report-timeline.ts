/**
 * The timeline block of a day report document: the day drawn as rows of marks
 * along its hours, which Postlude lays out, labels, and explains on hover.
 *
 * /wrap's scripts build it from the data they collected, so every mark is a
 * value. Postlude derives everything else: the hours of the axis, where each
 * mark sits, the dividers at the start of each part, the legend, the color of
 * each area, and the card a mark shows. A mark carries only what its card may
 * say: a sent mail's subject, the titles of the user's own windows, and the
 * label of a moment the wrapping agent picked, but never a word of a prompt or
 * a conversation. The report's text, which search reads, takes what the marks
 * name but not their apps or mailboxes (`day-report-reader.ts`), and the agent
 * note reads it without window titles too (`day-report-for-note.ts`).
 *
 * A block may list its areas in `areas`, and Postlude colors each area by its
 * place in that list. A screen or focus mark names its own area, and a row
 * may name one for the marks in it that don't. Every area a row or a mark
 * names has to be in the block's list. A block without the list is drawn in
 * the colors of its kinds of mark, as reports were before areas had colors.
 *
 * A stretch of screen time and a row of a task say what was in front in
 * their screen time (`inFront`), so a card can say what the time went to,
 * also in an area's last row, which holds the area's time that no task took.
 */

import { Schema } from 'effect';

import {
  CountSchema,
  endsAfterStart,
  InstantSchema,
  MinutesSchema,
  ReportHeadingSchema,
  ReportLabelSchema,
  ReportSummarySchema,
  timeRangeFields,
} from './day-report-text.ts';

const appsPerMark = 12;
const projectsPerMark = 8;
const threadsPerMark = 8;
const windowsPerMark = 3;
/** Five entries and one for the rest, which fit in a card beside another list. */
const inFrontPerList = 6;
const pullRequestsPerRun = 40;
const marksPerRow = 2000;
const rowsPerGroup = 80;
/** The day, the events, and a group of tasks for each area. */
const groupsPerTimeline = 24;
const notesPerTimeline = 8;
/**
 * The areas a block can color apart: the theme's nine area colors, each
 * pair of them audited to stay apart, as two stretches of one row must, for
 * every common kind of color vision (`theme-audit.ts`).
 */
const areasPerTimeline = 9;

/** A number counted from one: a pull request's, or a part's in the day. */
const OrdinalSchema = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1));

/**
 * A landed pull request. Its number is missing only in reports converted from
 * pages that didn't keep it.
 */
const PullRequestSchema = Schema.Struct({
  repository: ReportLabelSchema,
  number: Schema.optionalKey(OrdinalSchema),
  title: ReportLabelSchema,
});

/** One part of the day, numbered as the day in parts numbers it. */
const PartMarkSchema = Schema.Struct({
  kind: Schema.Literal('part'),
  ...timeRangeFields,
  number: OrdinalSchema,
  title: Schema.optionalKey(ReportHeadingSchema),
}).check(endsAfterStart);

/**
 * Whether a stretch of screen time counted as focus, by the activity
 * summary's focus blocks. A focus block is a run in one area in which every
 * switch away, to another area, to no area, or away from the computer, is
 * shorter than two minutes, and whose time at the computer, the switches
 * included, is at least 25 minutes.
 *
 * counted is the focus block within the stretch, with its time at the
 * computer. short is a stretch whose time at the computer falls short of
 * what focus needs. noArea is time in no area, which never counts. notCounted
 * is a stretch long enough that didn't count, because its start counted
 * toward a focus block of the area named in within.
 */
const ScreenFocusSchema = Schema.Union([
  Schema.Struct({
    status: Schema.Literal('counted'),
    ...timeRangeFields,
    minutes: MinutesSchema,
  }).check(endsAfterStart),
  Schema.Struct({
    status: Schema.Literal('short'),
    minutes: MinutesSchema,
    needs: MinutesSchema,
  }),
  Schema.Struct({ status: Schema.Literal('noArea') }),
  Schema.Struct({
    status: Schema.Literal('notCounted'),
    within: Schema.optionalKey(ReportLabelSchema),
  }),
]);

export type ScreenFocus = Schema.Schema.Type<typeof ScreenFocusSchema>;

const labelsOf = (most: number) =>
  Schema.optionalKey(
    Schema.Array(ReportLabelSchema).check(Schema.isMaxLength(most)),
  );

/** The area a mark or a row is in, one of the block's `areas`. */
const AreaSchema = ReportLabelSchema;

/** At least one: seconds of screen time, or how many entries a list leaves out. */
const PositiveIntSchema = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1));

/**
 * A window of the user's own, by its app and its title, of which one may be
 * unknown. The title leaves out an end that only repeats the app, such as
 * " - Mail", because a card names the app beside it.
 */
const WindowInFrontSchema = Schema.Struct({
  kind: Schema.Literal('window'),
  app: Schema.optionalKey(ReportLabelSchema),
  title: Schema.optionalKey(ReportLabelSchema),
  seconds: PositiveIntSchema,
}).check(
  Schema.makeFilter(
    (window: { readonly app?: string; readonly title?: string }) =>
      window.app !== undefined || window.title !== undefined,
    {
      identifier: 'NamedWindow',
      expected: 'a window with an app, a title, or both',
    },
  ),
);

/**
 * What was in front for some of a stretch's or a row's screen time, with how
 * long: a window of the user's own; T3 Code, with the name of the thread it
 * showed where that is known; screen time no window was recorded for, such
 * as a private window the activity log leaves out, which no card lists; or, in a list with no room
 * for them, the rest. A list puts the longest first and the rest last, and
 * its entries add up to the screen time they are of.
 */
const InFrontSchema = Schema.Union([
  WindowInFrontSchema,
  Schema.Struct({
    kind: Schema.Literal('thread'),
    name: Schema.optionalKey(ReportLabelSchema),
    seconds: PositiveIntSchema,
  }),
  Schema.Struct({
    kind: Schema.Literal('unrecorded'),
    seconds: PositiveIntSchema,
  }),
  Schema.Struct({
    kind: Schema.Literal('more'),
    count: PositiveIntSchema,
    seconds: PositiveIntSchema,
  }),
]);

export type InFront = Schema.Schema.Type<typeof InFrontSchema>;

const InFrontListSchema = Schema.Array(InFrontSchema).check(
  Schema.isMinLength(1),
  Schema.isMaxLength(inFrontPerList),
);

/**
 * A stretch of screen time in one area, joined across switches shorter than
 * two minutes, the stretch the summary's focus rule tests. Its area is its
 * own `area`, else its row's, else, in a block without `areas`, the row's
 * label. In a block with `areas`, a stretch without an area is time in no
 * area. A stretch in a task's row names no area of its own and is the user's
 * own time on the task. Its other fields are missing in reports converted
 * from pages that didn't keep them, and reports written before `inFront`
 * name its apps and windows apart instead.
 */
const ScreenMarkSchema = Schema.Struct({
  kind: Schema.Literal('screen'),
  ...timeRangeFields,
  area: Schema.optionalKey(AreaSchema),
  /** The row's screen time inside the stretch, without the gaps it joins. */
  minutes: MinutesSchema,
  /** What was in front in that screen time. */
  inFront: Schema.optionalKey(InFrontListSchema),
  /** Before `inFront`: the apps used, most used first, with their minutes. */
  apps: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({ name: ReportLabelSchema, minutes: MinutesSchema }),
    ).check(Schema.isMaxLength(appsPerMark)),
  ),
  /** The T3 projects the stretch went to, most time first. */
  projects: labelsOf(projectsPerMark),
  /** The threads prompted in the stretch, the first prompted first. */
  threads: labelsOf(threadsPerMark),
  /** How many more threads were prompted than threads names. */
  moreThreads: Schema.optionalKey(CountSchema),
  /** Before `inFront`: the titles of the user's own windows in front longest. */
  windows: labelsOf(windowsPerMark),
  focus: Schema.optionalKey(ScreenFocusSchema),
}).check(endsAfterStart);

/**
 * A focus block in one area, found as a screen mark's is. Only reports from
 * the days /wrap measured focus hold these marks and a screen mark's `focus`.
 * Both stay in the schema so those stored reports still draw.
 */
const FocusMarkSchema = Schema.Struct({
  kind: Schema.Literal('focus'),
  ...timeRangeFields,
  area: Schema.optionalKey(AreaSchema),
  /**
   * Its time at the computer, the short switches included. Missing in
   * reports converted from pages that didn't keep it.
   */
  minutes: Schema.optionalKey(MinutesSchema),
}).check(endsAfterStart);

/**
 * An agent running in the row's thread or task. The threads that ran are
 * missing in reports written before their cards named them, and so is a
 * prompt's.
 */
const RunMarkSchema = Schema.Struct({
  kind: Schema.Literal('run'),
  ...timeRangeFields,
  /** The threads that ran in it, the first to run first. */
  threads: labelsOf(threadsPerMark),
  /** How many more threads ran than threads names. */
  moreThreads: Schema.optionalKey(CountSchema),
  /** What the thread landed that day, where T3 Code links the two. */
  pullRequests: Schema.optionalKey(
    Schema.Array(PullRequestSchema).check(
      Schema.isMaxLength(pullRequestsPerRun),
    ),
  ),
}).check(endsAfterStart);

/** A prompt in the row's thread or task. Its words are never stored. */
const PromptMarkSchema = Schema.Struct({
  kind: Schema.Literal('prompt'),
  at: InstantSchema,
  fromPhone: Schema.optionalKey(Schema.Boolean),
  /** The name of the thread it was sent in. */
  thread: Schema.optionalKey(ReportLabelSchema),
});

const AppointmentMarkSchema = Schema.Struct({
  kind: Schema.Literal('appointment'),
  ...timeRangeFields,
  title: ReportLabelSchema,
}).check(endsAfterStart);

const PullRequestMarkSchema = Schema.Struct({
  kind: Schema.Literal('pullRequest'),
  at: InstantSchema,
  ...PullRequestSchema.fields,
  /** The first sentences of its description: what it changed. */
  summary: Schema.optionalKey(ReportSummarySchema),
});

/**
 * A sent mail: its time, mailbox and subject, and nothing of what it said.
 * The mailbox and subject are missing in reports converted from pages that
 * didn't name them, and the subject also when the mail had none.
 */
const MailMarkSchema = Schema.Struct({
  kind: Schema.Literal('mail'),
  at: InstantSchema,
  mailbox: Schema.optionalKey(ReportLabelSchema),
  subject: Schema.optionalKey(ReportLabelSchema),
});

/**
 * A moment of the day the wrapping agent picked as worth seeing at a glance,
 * such as "PR #221 landed" or "Decided on Opus". Its label is drawn on the
 * track beside it, shortened or left to its card where the row has no room.
 */
const MomentMarkSchema = Schema.Struct({
  kind: Schema.Literal('moment'),
  at: InstantSchema,
  label: ReportLabelSchema,
});

export const TimelineMarkSchema = Schema.Union([
  PartMarkSchema,
  ScreenMarkSchema,
  FocusMarkSchema,
  RunMarkSchema,
  PromptMarkSchema,
  AppointmentMarkSchema,
  PullRequestMarkSchema,
  MailMarkSchema,
  MomentMarkSchema,
]);

export type TimelineMark = Schema.Schema.Type<typeof TimelineMarkSchema>;
export type TimelineMarkKind = TimelineMark['kind'];

const TimelineRowSchema = Schema.Struct({
  label: ReportLabelSchema,
  /** The area of the row's marks that don't name one, such as a task's. */
  area: Schema.optionalKey(AreaSchema),
  /** A few words more about the row, such as the threads of a task. */
  note: Schema.optionalKey(ReportLabelSchema),
  /** The row's total, shown beside its label, such as the user's screen time on a task. */
  total: Schema.optionalKey(Schema.Struct({ minutes: MinutesSchema })),
  /**
   * The last row of an area's group, or of the group of no area, which holds
   * the time and threads that no task's or thread's row takes, such as a
   * window in no task.
   */
  rest: Schema.optionalKey(Schema.Literal(true)),
  /** What was in front in the row's screen time over the whole day. */
  inFront: Schema.optionalKey(InFrontListSchema),
  marks: Schema.Array(TimelineMarkSchema).check(
    Schema.isMaxLength(marksPerRow),
  ),
});

export type TimelineRow = Schema.Schema.Type<typeof TimelineRowSchema>;

const TimelineGroupSchema = Schema.Struct({
  title: ReportLabelSchema,
  rows: Schema.Array(TimelineRowSchema).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(rowsPerGroup),
  ),
});

export type TimelineGroup = Schema.Schema.Type<typeof TimelineGroupSchema>;

type AreaReference = {
  readonly area: string;
  readonly path: ReadonlyArray<string | number>;
};

/** Every area a row or a mark of the block names, with where it is named. */
const areaReferencesOf = (block: {
  readonly groups: ReadonlyArray<TimelineGroup>;
}): ReadonlyArray<AreaReference> =>
  block.groups.flatMap((group, groupIndex) =>
    group.rows.flatMap((row, rowIndex) => {
      const at = ['groups', groupIndex, 'rows', rowIndex];
      return [
        ...(row.area === undefined
          ? []
          : [{ area: row.area, path: [...at, 'area'] }]),
        ...row.marks.flatMap((mark, markIndex) =>
          'area' in mark && mark.area !== undefined
            ? [{ area: mark.area, path: [...at, 'marks', markIndex, 'area'] }]
            : [],
        ),
      ];
    }),
  );

/** Each area a row or a mark names is one the block lists, so it has a color. */
const namesListedAreas = Schema.makeFilter(
  (block: {
    readonly areas?: ReadonlyArray<string>;
    readonly groups: ReadonlyArray<TimelineGroup>;
  }) => {
    const listed = new Set(block.areas);
    return areaReferencesOf(block)
      .filter(({ area }) => !listed.has(area))
      .map(({ area, path }) => ({
        path,
        issue: `"${area}" is not one of the block's areas`,
      }));
  },
  {
    identifier: 'ListedAreas',
    expected: "areas that are listed in the block's areas",
  },
);

export const TimelineBlockSchema = Schema.Struct({
  kind: Schema.Literal('timeline'),
  heading: ReportHeadingSchema,
  /**
   * The areas of the user's activity summary, the same in the same order
   * every day, so each keeps its color. The legend names only those a row or
   * a mark is in.
   */
  areas: Schema.optionalKey(
    Schema.Array(ReportLabelSchema).check(
      Schema.isMaxLength(areasPerTimeline),
      Schema.isUnique(),
    ),
  ),
  groups: Schema.Array(TimelineGroupSchema).check(
    Schema.isMaxLength(groupsPerTimeline),
  ),
  /** What the timeline may be missing, such as a source that wasn't read. */
  notes: Schema.optionalKey(
    Schema.Array(ReportLabelSchema).check(Schema.isMaxLength(notesPerTimeline)),
  ),
}).check(namesListedAreas);

export type TimelineBlock = Schema.Schema.Type<typeof TimelineBlockSchema>;
