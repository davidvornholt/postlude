import { describe, expect, it } from 'bun:test';

import {
  areaLegendOf,
  areaMinutesOf,
  axisOf,
  groupAreaOf,
  kindPaintOf,
  legendOf,
  paintOf,
} from './day-report-timeline-layout.ts';
import {
  drawnGroupsOf,
  rowCountOf,
  workLanesOf,
} from './day-report-timeline-rows.ts';
import type {
  TimelineBlock,
  TimelineRow,
} from './schemas/day-report-timeline.ts';
import { dayMetricsFor } from './testing/agent-note-input.ts';
import {
  areas,
  at,
  block,
  code,
  events,
  moments,
  parts,
  screen,
  task,
  thread,
  withAreas,
} from './testing/timeline-blocks.ts';

describe('the rows drawn', () => {
  it('leaves out a row of parts that holds only one, and a group it leaves empty', () => {
    const [first] = parts.marks;
    const lone: TimelineRow = { ...parts, marks: first ? [first] : [] };
    expect(
      drawnGroupsOf({
        ...block,
        groups: [
          { title: 'The day', rows: [lone] },
          { title: 'Day', rows: [lone, code] },
        ],
      }),
    ).toEqual([{ title: 'Day', rows: [code] }]);
    expect(drawnGroupsOf(block)).toEqual(block.groups);
  });

  it('leaves out a stretch of screen time with no whole minute on screen, and a row it leaves empty', () => {
    const blip = {
      kind: 'screen',
      start: '2026-10-29T13:46:10+01:00',
      end: '2026-10-29T13:46:30+01:00',
      minutes: 0,
    } as const;
    expect(
      drawnGroupsOf({
        ...block,
        groups: [
          {
            title: 'Day',
            rows: [{ ...screen, marks: [...screen.marks, blip] }, code],
          },
          { title: 'Blips', rows: [{ label: 'Screen', marks: [blip] }] },
        ],
      }),
    ).toEqual([{ title: 'Day', rows: [{ ...screen, blips: [blip] }, code] }]);
  });

  it('keeps a task whose stretches have no whole minute each but whose total does, so its area’s rows still add up', () => {
    const visit = (clock: string, seconds: string) =>
      ({
        kind: 'screen',
        start: at(clock),
        end: `2026-10-29T${clock}:${seconds}+01:00`,
        minutes: 0,
      }) as const;
    const glance: TimelineRow = {
      label: 'Invoice',
      area: 'Work',
      total: { minutes: 1 },
      marks: [visit('09:00', '25'), visit('14:00', '25')],
    };
    expect(
      drawnGroupsOf({
        ...withAreas,
        groups: [{ title: 'Work', rows: [glance, task] }],
      }),
    ).toEqual([
      {
        title: 'Work',
        rows: [{ ...glance, marks: [], blips: glance.marks }, task],
      },
    ]);
  });

  it('draws a group whose only row says nothing its title doesn’t as one row with the title for a name, except the first', () => {
    const rest: TimelineRow = {
      label: 'Other',
      area: 'Work',
      rest: true,
      marks: task.marks,
    };
    const upkeep: TimelineRow = { label: 'Upkeep', marks: thread.marks };
    const groups = [
      { title: 'Work', rows: [rest] },
      { title: 'Learning', rows: [{ ...rest, area: 'Learning' }] },
      { title: 'Side projects', rows: [task, rest] },
      { title: 'Leisure', rows: [task] },
      { title: 'Upkeep', rows: [upkeep] },
    ];
    const minutes = { areas: new Map([['Learning', 45]]), noArea: 0 };
    expect(drawnGroupsOf({ ...withAreas, groups }, minutes)).toEqual([
      ...groups.slice(0, 1),
      {
        title: 'Learning',
        lone: true,
        rows: [
          {
            label: 'Learning',
            area: 'Learning',
            total: { minutes: 45 },
            marks: task.marks,
          },
        ],
      },
      ...groups.slice(2, 4),
      { title: 'Upkeep', lone: true, rows: [upkeep] },
    ]);
  });

  it('draws the agents’ work in a row under the user’s own time, and a row of only one of them in one lane', () => {
    expect(workLanesOf(task)).toEqual({ yours: [0], agents: [1, 2] });
    expect(workLanesOf(screen)).toBeUndefined();
    expect(workLanesOf(thread)).toBeUndefined();
    expect(workLanesOf(events)).toBeUndefined();
  });

  it('counts the events of a row of one kind of them', () => {
    const [pullRequest, mail] = events.marks;
    expect(
      rowCountOf({ ...events, marks: pullRequest ? [pullRequest] : [] }),
    ).toBe(1);
    expect(rowCountOf({ ...events, marks: mail ? [mail, mail] : [] })).toBe(2);
    expect(rowCountOf(events)).toBeUndefined();
    expect(rowCountOf(thread)).toBeUndefined();
    expect(rowCountOf({ ...events, marks: [] })).toBeUndefined();
  });
});

describe('the colors of areas', () => {
  it('colors screen time, runs and prompts by their area’s place in the block’s areas, and screen time in no area apart', () => {
    const [work, none, leisure] = screen.marks;
    const [yours, run, prompt] = task.marks;
    expect(work && paintOf(areas, screen, work)).toEqual({ area: 1 });
    expect(none && paintOf(areas, screen, none)).toBe('noArea');
    expect(leisure && paintOf(areas, screen, leisure)).toEqual({ area: 3 });
    expect(yours && paintOf(areas, task, yours)).toEqual({ area: 1 });
    expect(run && paintOf(areas, task, run)).toEqual({ area: 1 });
    expect(prompt && paintOf(areas, task, prompt)).toEqual({ area: 1 });
  });

  it('draws events in a neutral ink, so no color but an area’s stands for one, and moments and parts as they are', () => {
    const [pullRequest, mail] = events.marks;
    const [moment] = moments.marks;
    const [part] = parts.marks;
    expect(
      pullRequest && paintOf(areas, { ...events, area: 'Work' }, pullRequest),
    ).toBe('shape');
    expect(mail && paintOf(areas, events, mail)).toBe('shape');
    expect(moment && paintOf(areas, moments, moment)).toBe('own');
    expect(part && paintOf(areas, parts, part)).toBe('own');
  });

  it('draws a run or a prompt in no listed area in the neutral ink too', () => {
    const [, run, prompt] = task.marks;
    const { area: _, ...unplaced } = task;
    expect(run && paintOf(areas, unplaced, run)).toBe('shape');
    expect(prompt && paintOf(areas, unplaced, prompt)).toBe('shape');
  });

  it('draws a timeline without areas as it was', () => {
    for (const row of [code, thread, events]) {
      for (const mark of row.marks) {
        expect(paintOf(undefined, row, mark)).toBe('own');
      }
    }
  });

  it('gives a group the color of the area all its rows are in', () => {
    expect(groupAreaOf(areas, [task, { ...task, label: 'Other' }])).toBe(1);
    expect(groupAreaOf(areas, [task, moments])).toBeUndefined();
    expect(groupAreaOf(areas, [screen])).toBeUndefined();
    expect(groupAreaOf(undefined, [task])).toBeUndefined();
  });
});

describe('the areas in the legend', () => {
  it('names in the legend the areas a row or a mark is in that no heading names, in the block’s order, and time in no area last, each with its time', () => {
    const minutes = areaMinutesOf(
      dayMetricsFor('2026-10-29', 9, {
        activeMinutes: 120,
        categories: [
          { id: 'work', label: 'Work', minutes: 60 },
          { id: 'leisure', label: 'Leisure', minutes: 45 },
        ],
      }),
    );
    // The group of the task names Work in its heading.
    expect(areaLegendOf(withAreas, minutes)).toEqual([
      { label: 'Leisure', paint: { area: 3 }, minutes: 45 },
      { label: 'No area', paint: 'noArea', minutes: 15 },
    ]);
    expect(areaLegendOf(withAreas, undefined)).toEqual([
      { label: 'Leisure', paint: { area: 3 }, minutes: undefined },
      { label: 'No area', paint: 'noArea', minutes: undefined },
    ]);
    expect(areaLegendOf(block, minutes)).toEqual([]);
  });

  it('leaves time in no area to its own row, where it has one', () => {
    const noArea: TimelineRow = {
      label: 'Other',
      rest: true,
      total: { minutes: 15 },
      inFront: [{ kind: 'window', app: 'Files', seconds: 900 }],
      marks: [
        { kind: 'screen', start: at('10:00'), end: at('10:15'), minutes: 15 },
      ],
    };
    const legendWith = (rows: ReadonlyArray<TimelineRow>) =>
      areaLegendOf(
        {
          ...withAreas,
          groups: [...withAreas.groups, { title: 'No area', rows }],
        },
        undefined,
      ).map(({ label }) => label);
    expect(legendWith([noArea])).toEqual(['Leisure']);
    expect(legendWith([thread, noArea])).toEqual(['Leisure', 'No area']);
  });

  it('names an area in the legend for a row of it without marks', () => {
    const empty: TimelineBlock = {
      ...withAreas,
      groups: [
        {
          title: 'Lines',
          rows: [{ label: 'Reading', area: 'Learning', marks: [] }, moments],
        },
      ],
    };
    expect(areaLegendOf(empty, undefined)).toEqual([
      { label: 'Learning', paint: { area: 0 }, minutes: undefined },
    ]);
  });

  it('takes each area’s time from the day’s metrics, and the rest of the active time as time in no area', () => {
    const metrics = dayMetricsFor('2026-10-29', 9, {
      activeMinutes: 193,
      categories: [
        { id: 'faith', label: 'Faith', minutes: 46 },
        { id: 'work', label: 'Work', minutes: 0 },
      ],
    });
    const minutes = areaMinutesOf(metrics);
    expect(minutes?.areas).toEqual(
      new Map([
        ['Faith', 46],
        ['Work', 0],
      ]),
    );
    expect(minutes?.noArea).toBe(147);
    // An area whose time wasn't measured leaves the time in no area unknown.
    const unmeasured = areaMinutesOf({
      ...metrics,
      categories: [
        ...metrics.categories,
        { id: 'learning', label: 'Learning', minutes: null },
      ],
    });
    expect(unmeasured?.areas.size).toBe(2);
    expect(unmeasured?.noArea).toBeUndefined();
    expect(areaMinutesOf({ ...metrics, activeMinutes: null })).toBeUndefined();
    expect(areaMinutesOf(null)).toBeUndefined();
  });

  it('draws each kind in the legend as a mark of it in no area’s color', () => {
    expect(kindPaintOf(areas, 'screen')).toBe('shape');
    expect(kindPaintOf(areas, 'appointment')).toBe('shape');
    expect(kindPaintOf(areas, 'moment')).toBe('own');
    expect(kindPaintOf(undefined, 'screen')).toBe('own');
  });
});

describe('a timeline with moments', () => {
  it('runs its axis around the moments too, and leaves them to their row’s label', () => {
    const drawn = axisOf(withAreas);
    expect(drawn?.start).toBe(Date.parse(at('07:00')));
    expect(drawn?.end).toBe(Date.parse(at('19:00')));
    // The task's row holds the user's own time and an agent's work, so the legend tells them apart.
    expect(legendOf(withAreas).map(([kind]) => kind)).toEqual([
      'screen',
      'run',
      'prompt',
      'pullRequest',
      'mail',
    ]);
  });
});
