import { describe, expect, it } from 'bun:test';

import {
  areaLegendOf,
  areaMinutesOf,
  axisOf,
  drawnGroupsOf,
  groupAreaOf,
  kindPaintOf,
  legendOf,
  paintOf,
  rowCountOf,
} from './day-report-timeline-layout.ts';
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
  line,
  moments,
  parts,
  screen,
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
    ).toEqual([{ title: 'Day', rows: [screen, code] }]);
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
    const [run, prompt] = line.marks;
    expect(work && paintOf(areas, screen, work)).toEqual({ area: 1 });
    expect(none && paintOf(areas, screen, none)).toBe('noArea');
    expect(leisure && paintOf(areas, screen, leisure)).toEqual({ area: 3 });
    expect(run && paintOf(areas, line, run)).toEqual({ area: 1 });
    expect(prompt && paintOf(areas, line, prompt)).toEqual({ area: 1 });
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
    const [run, prompt] = line.marks;
    const { area: _, ...unplaced } = line;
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
    // The group of the line of work names Work in its heading.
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

  it('gives a group the color of the area all its rows are in', () => {
    expect(groupAreaOf(areas, [line, { ...line, label: 'Other' }])).toBe(1);
    expect(groupAreaOf(areas, [line, moments])).toBeUndefined();
    expect(groupAreaOf(areas, [screen])).toBeUndefined();
    expect(groupAreaOf(undefined, [line])).toBeUndefined();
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
    expect(legendOf(withAreas).map(([kind]) => kind)).toEqual([
      'run',
      'prompt',
      'pullRequest',
      'mail',
    ]);
  });
});
