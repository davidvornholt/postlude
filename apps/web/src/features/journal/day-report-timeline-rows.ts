/**
 * Which of a timeline block's rows and marks the drawing shows, and how a
 * row lays its marks out.
 *
 * The drawing leaves out what says nothing: a row of parts that holds only
 * one, and a stretch of screen time with no whole minute on screen, with a
 * row that leaves empty unless it has a total, and a group that leaves
 * empty. A row of one kind of event counts its marks beside its label.
 *
 * A group whose only row says nothing its title doesn't, such as an area with
 * no task, whose one row would be Other, is drawn as one row with the group's
 * title for a name. The first group never is, because its heading gives the
 * day's span.
 *
 * A row that holds both the user's own time and agents' work, such as a
 * task's, draws them in two lanes, the user's screen time on top and the
 * agents' runs and prompts below, so the two never cover each other and
 * stay apart in forced colors too. A row of agents' work with a total has both
 * lanes even where the user spent no time on it, so the user's lane is empty
 * and its agent time stands beside the agents'.
 */

import type { AreaMinutes } from './day-report-timeline-layout.ts';
import type {
  TimelineBlock,
  TimelineGroup,
  TimelineMark,
  TimelineRow,
} from './schemas/day-report-timeline.ts';

/** The kinds of event a row of them counts beside its label. */
const countedKinds: ReadonlySet<TimelineMark['kind']> = new Set([
  'appointment',
  'pullRequest',
  'mail',
]);

/**
 * How many events a row of one counted kind holds, such as the pull requests
 * that landed, which its label shows where /wrap gave it no total.
 */
export const rowCountOf = (row: TimelineRow): number | undefined => {
  const kind = row.marks[0]?.kind;
  return kind !== undefined &&
    countedKinds.has(kind) &&
    row.marks.every((mark) => mark.kind === kind)
    ? row.marks.length
    : undefined;
};

/** A row of parts that holds only one, which says nothing the day doesn't. */
const isLonePart = (row: TimelineRow): boolean =>
  row.marks.length === 1 && row.marks[0]?.kind === 'part';

/**
 * A stretch of screen time with no whole minute on screen, such as a few
 * seconds in no area before the computer sat idle. Its bar is too thin to
 * see, so a pointer in the gap beside it would show its card instead of
 * nothing, and the card could only say "under 1 min".
 */
const isBlip = (mark: TimelineMark): boolean =>
  mark.kind === 'screen' && mark.minutes === 0;

/**
 * A row left without marks and without a total, which says nothing. A row
 * with a total stays, such as a task's minute made of two short visits hours
 * apart, so its area's rows still add up to the time beside its heading.
 */
const isEmpty = (row: TimelineRow): boolean =>
  row.marks.length === 0 && (row.total?.minutes ?? 0) === 0;

/**
 * A row as the drawing shows it, with the stretches it leaves out for being
 * too short, which still count in what the row adds up to.
 */
export type DrawnRow = TimelineRow & {
  readonly blips?: ReadonlyArray<TimelineMark>;
};

/** A group as the drawing shows it. A lone one is its only row, named by the group's title, without a heading. */
export type DrawnGroup = Omit<TimelineGroup, 'rows'> & {
  readonly rows: ReadonlyArray<DrawnRow>;
  readonly lone?: true;
};

/**
 * A group drawn as its only row where that row is the time no other row
 * takes, or has the group's title for a name. An area's only row has no total
 * of its own, so it takes the area's time, which no heading gives now.
 */
const joinedWithTitle = (
  group: DrawnGroup,
  areaMinutes: AreaMinutes | undefined,
): DrawnGroup => {
  const [row, ...others] = group.rows;
  if (
    row === undefined ||
    others.length > 0 ||
    (row.rest !== true && row.label !== group.title)
  ) {
    return group;
  }
  const { rest: _, ...named } = row;
  const minutes =
    row.total?.minutes ??
    (row.area === undefined ? undefined : areaMinutes?.areas.get(row.area));
  return {
    title: group.title,
    lone: true,
    rows: [
      {
        ...named,
        label: group.title,
        ...(minutes === undefined ? {} : { total: { minutes } }),
      },
    ],
  };
};

/**
 * The groups as the drawing shows them: without stretches of screen time
 * under half a minute, without a row of parts that holds only one, without
 * a row or a group that leaves empty, and with a group that needs no heading
 * joined with its row.
 */
export const drawnGroupsOf = (
  block: TimelineBlock,
  areaMinutes?: AreaMinutes,
): ReadonlyArray<DrawnGroup> =>
  block.groups.flatMap((group, groupIndex) => {
    const rows = group.rows.flatMap((row) => {
      const drawn = row.marks.some(isBlip)
        ? {
            ...row,
            marks: row.marks.filter((mark) => !isBlip(mark)),
            blips: row.marks.filter(isBlip),
          }
        : row;
      return isEmpty(drawn) || isLonePart(drawn) ? [] : [drawn];
    });
    if (rows.length === 0) {
      return [];
    }
    const drawn = { ...group, rows };
    return [groupIndex === 0 ? drawn : joinedWithTitle(drawn, areaMinutes)];
  });

/** The kinds of mark that show the user's own time, and those that show agents' work. */
const yourKinds: ReadonlySet<TimelineMark['kind']> = new Set([
  'screen',
  'focus',
]);
const agentKinds: ReadonlySet<TimelineMark['kind']> = new Set([
  'run',
  'prompt',
]);

/** A row that holds agents' work, such as a task's or a thread's. */
export const holdsAgentWork = (row: TimelineRow): boolean =>
  row.marks.some((mark) => agentKinds.has(mark.kind));

/**
 * A row of a task or a thread, or the last row of an area or of no area,
 * whose label has a card with its whole day: one in an area, one that lists
 * what was in front in it, or one that holds agents' work.
 */
export const isTaskRow = (row: TimelineRow): boolean =>
  row.area !== undefined || row.inFront !== undefined || holdsAgentWork(row);

/**
 * The rows that give the day's own totals, such as its screen time: those of
 * the first group with one. A task's total is only the task's, so a task that
 * happens to share the name of a figure isn't among them.
 */
export const dayTotalsOf = (
  block: TimelineBlock,
): ReadonlyArray<{ readonly label: string; readonly minutes: number }> =>
  (block.groups[0]?.rows ?? []).flatMap((row) =>
    row.area === undefined &&
    !holdsAgentWork(row) &&
    row.total !== undefined &&
    row.total.minutes > 0
      ? [{ label: row.label, minutes: row.total.minutes }]
      : [],
  );

/** A row's marks by lane: the user's own time and the rest on top, agents' work below. */
export type WorkLanes = {
  readonly yours: ReadonlyArray<number>;
  readonly agents: ReadonlyArray<number>;
};

/**
 * The lanes of a row that holds agents' work and either the user's own time
 * or a total of it, or nothing for any other row, which draws its marks in
 * one lane.
 */
export const workLanesOf = (row: TimelineRow): WorkLanes | undefined => {
  const agents = row.marks.flatMap((mark, index) =>
    agentKinds.has(mark.kind) ? [index] : [],
  );
  return agents.length > 0 &&
    (row.total !== undefined ||
      row.marks.some((mark) => yourKinds.has(mark.kind)))
    ? {
        yours: row.marks.flatMap((mark, index) =>
          agentKinds.has(mark.kind) ? [] : [index],
        ),
        agents,
      }
    : undefined;
};
