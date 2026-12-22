import { describe, expect, it } from 'bun:test';

import { cardText } from './day-report-timeline-cards.ts';
import { areaCardOf, rowCardOf } from './day-report-timeline-totals.ts';
import { agentWorkOf } from './day-report-timeline-work.ts';
import type {
  TimelineMark,
  TimelineRow,
} from './schemas/day-report-timeline.ts';

const at = (clock: string) => `2026-10-29T${clock}:00+01:00`;
const run = (start: string, end: string): TimelineMark => ({
  kind: 'run',
  start: at(start),
  end: at(end),
});
const yours = (start: string, end: string, minutes: number): TimelineMark => ({
  kind: 'screen',
  start: at(start),
  end: at(end),
  minutes,
});
const areas = ['Work'];

const task: TimelineRow = {
  label: 'Release the parser',
  area: 'Work',
  note: 'Parser; Changelog',
  total: { minutes: 30 },
  marks: [
    yours('09:00', '09:30', 30),
    run('09:20', '10:00'),
    run('11:00', '11:20'),
    { kind: 'prompt', at: at('09:20') },
    { kind: 'prompt', at: at('11:00'), fromPhone: true },
  ],
};
const other: TimelineRow = {
  label: 'Other',
  area: 'Work',
  rest: true,
  marks: [yours('10:00', '10:10', 10), run('09:50', '10:30')],
};
const reading: TimelineRow = {
  label: 'Reading',
  area: 'Work',
  marks: [yours('12:00', '12:20', 20)],
};

describe('the agents’ work in rows', () => {
  it('counts runs side by side once, and apart from them the part without the user', () => {
    expect(agentWorkOf([task])).toEqual({
      minutes: 60,
      withoutYouMinutes: 50,
      prompts: 2,
      phonePrompts: 1,
    });
    // 09:20–10:30 and 11:00–11:20, less 09:20–09:30 and 10:00–10:10.
    expect(agentWorkOf([task, other])).toEqual({
      minutes: 90,
      withoutYouMinutes: 70,
      prompts: 2,
      phonePrompts: 1,
    });
  });

  it('is nothing where no agent ran and no prompt was sent', () => {
    expect(agentWorkOf([reading])).toBeUndefined();
  });
});

describe('the card of a task’s name', () => {
  it('gives how long agents worked while the user did something else, and lists what was in front over the day', () => {
    const card = rowCardOf(
      {
        ...task,
        inFront: [
          { kind: 'window', title: 'Notes', app: 'Editor', seconds: 1200 },
          { kind: 'window', app: 'Terminal', seconds: 600 },
        ],
      },
      30,
      areas,
    );
    expect(card).toEqual({
      title: 'Release the parser',
      lines: [
        'Agents worked 50 min while you did something else',
        'In T3 Code: Parser; Changelog',
      ],
      list: {
        heading: 'On your screen',
        entries: [
          { name: 'Notes', detail: 'Editor', time: '20 min' },
          { name: 'Terminal', time: '10 min' },
        ],
      },
      spoken: ['You 30 min', 'Agents 1 h', 'Area: Work'],
    });
    expect(cardText(card)).toEndWith('You 30 min. Agents 1 h. Area: Work');
  });

  it('names the threads once, where the time in front of the user’s screen names them already', () => {
    const { lines } = rowCardOf(
      { ...task, inFront: [{ kind: 'thread', name: 'Parser', seconds: 1800 }] },
      30,
      areas,
    );
    expect(lines).toEqual([
      'Agents worked 50 min while you did something else',
    ]);
  });

  it('says nothing of it where the user was on the task all the while, or never', () => {
    const { note: _, ...unnamed } = task;
    const together = {
      ...unnamed,
      marks: [yours('09:00', '09:30', 30), run('09:10', '09:20')],
    };
    expect(rowCardOf(together, 30, areas).lines).toEqual([]);
    const agentsOnly = { ...unnamed, marks: [run('11:00', '11:20')] };
    expect(rowCardOf(agentsOnly, 0, areas).lines).toEqual([]);
    expect(areaCardOf('Work', [agentsOnly], 0).lines).toEqual([
      'Agents · 20 min',
    ]);
  });

  it('lists what the time in no area went to, and says no more than its name where the group is one row', () => {
    const row: TimelineRow = {
      label: 'No area',
      inFront: [
        { kind: 'window', app: 'Files', seconds: 1200 },
        { kind: 'window', app: 'Scanner', seconds: 300 },
      ],
      marks: [yours('10:00', '10:25', 25)],
    };
    const list = {
      heading: 'On your screen',
      entries: [
        { name: 'Files', time: '20 min' },
        { name: 'Scanner', time: '5 min' },
      ],
    };
    expect(rowCardOf(row, 25, areas)).toEqual({
      title: 'No area',
      lines: [],
      list,
      spoken: ['You 25 min'],
    });
    expect(
      rowCardOf({ ...row, label: 'Other', rest: true }, 25, areas),
    ).toEqual({
      title: 'Other in no area',
      lines: ["Outside the day's tasks"],
      list,
      spoken: ['You 25 min'],
    });
  });

  it('says that an Other row is outside the day’s tasks', () => {
    const card = rowCardOf(other, 10, areas);
    expect(card.title).toBe('Other in Work');
    expect(card.lines).toEqual([
      'Agents worked 30 min while you did something else',
      "Outside the day's tasks",
    ]);
  });
});

describe('the times a card gives only aloud', () => {
  it('says the times its row shows aloud only', () => {
    expect(rowCardOf(reading, 20, areas)).toEqual({
      title: 'Reading',
      lines: [],
      spoken: ['You 20 min', 'Area: Work'],
    });
    expect(rowCardOf(task, undefined, areas).spoken).toEqual([
      'Agents 1 h',
      'Area: Work',
    ]);
  });

  it('leaves out the user’s time where they had none on what agents did, and says so of a glance', () => {
    const agentsOnly = { ...task, marks: [run('11:00', '11:20')] };
    expect(rowCardOf(agentsOnly, 0, areas).spoken).toEqual([
      'Agents 20 min',
      'Area: Work',
    ]);
    expect(rowCardOf(reading, 0, areas).spoken).toEqual([
      'You under 1 min',
      'Area: Work',
    ]);
    const prompted: TimelineRow = {
      label: 'Invoice',
      area: 'Work',
      marks: [{ kind: 'prompt', at: at('11:00'), fromPhone: true }],
    };
    expect(rowCardOf(prompted, 0, areas).spoken).toEqual(['Area: Work']);
    expect(areaCardOf('Work', [prompted], 0).spoken).toEqual([]);
    const { marks: glances, ...undrawn } = reading;
    const blip = { ...undrawn, marks: [], blips: glances };
    expect(rowCardOf(blip, 0, areas).spoken).toContain('You under 1 min');
    expect(areaCardOf('Work', [blip], 0).spoken).toEqual(['You under 1 min']);
  });

  it('says so where agents ran for less than a minute', () => {
    const brief: TimelineRow = {
      label: 'Invoice',
      area: 'Work',
      marks: [
        { kind: 'run', start: at('11:00'), end: '2026-10-29T11:00:20+01:00' },
      ],
    };
    expect(rowCardOf(brief, 0, areas).spoken).toEqual([
      'Agents under 1 min',
      'Area: Work',
    ]);
    expect(areaCardOf('Work', [brief], 0).lines).toEqual([
      'Agents · under 1 min',
    ]);
  });
});

describe('the card of an area’s name', () => {
  it('adds up its rows, and counts its prompts', () => {
    expect(areaCardOf('Work', [task, other, reading], 60)).toEqual({
      title: 'Work',
      lines: [
        'Agents · 1 h 30 min',
        '1 h 10 min of it while you did something else',
        '2 prompts · 1 from the phone',
      ],
      spoken: ['You 1 h'],
    });
  });

  it('holds only its name where no agent ran, since its heading gives the user’s time', () => {
    expect(areaCardOf('Work', [reading], 20)).toEqual({
      title: 'Work',
      lines: [],
      spoken: ['You 20 min'],
    });
  });
});
