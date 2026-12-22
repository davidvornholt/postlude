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
  it('counts runs side by side once, and apart from them the part with the user', () => {
    expect(agentWorkOf([task])).toEqual({
      minutes: 60,
      withYouMinutes: 10,
      prompts: 2,
      phonePrompts: 1,
    });
    // Of 09:20–10:30 and 11:00–11:20, the user was there 09:20–09:30 and 10:00–10:10.
    expect(agentWorkOf([task, other])).toEqual({
      minutes: 90,
      withYouMinutes: 20,
      prompts: 2,
      phonePrompts: 1,
    });
  });

  it('is nothing where no agent ran and no prompt was sent', () => {
    expect(agentWorkOf([reading])).toBeUndefined();
  });
});

describe('the card of a task’s name', () => {
  it('sets the user’s time beside the agents’, and lists what was in front over the day', () => {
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
      times: { yours: 30, agents: 60 },
      lines: [
        'Both at the same time · 10 min',
        'In T3 Code: Parser; Changelog',
      ],
      list: {
        heading: 'On your screen',
        entries: [
          { name: 'Notes', detail: 'Editor', time: '20 min' },
          { name: 'Terminal', time: '10 min' },
        ],
      },
      spoken: ['Area: Work'],
    });
    expect(cardText(card)).toStartWith(
      'Release the parser. You 30 min. Agents 1 h. Both at the same time · 10 min',
    );
  });

  it('names the threads once, where the time in front of the user’s screen names them already', () => {
    const { lines } = rowCardOf(
      { ...task, inFront: [{ kind: 'thread', name: 'Parser', seconds: 1800 }] },
      30,
      areas,
    );
    expect(lines).toEqual(['Both at the same time · 10 min']);
  });

  it('says nothing of the same time where the user and agents were never on it together', () => {
    const apart = {
      ...task,
      marks: [yours('09:00', '09:30', 30), run('11:00', '11:20')],
    };
    expect(rowCardOf(apart, 30, areas)).toMatchObject({
      times: { yours: 30, agents: 20 },
      lines: ['In T3 Code: Parser; Changelog'],
    });
  });

  it('gives one time as a line where only the user or only agents worked, or the user’s wasn’t measured', () => {
    expect(rowCardOf(reading, 20, areas)).toEqual({
      title: 'Reading',
      lines: ['You · 20 min'],
      spoken: ['Area: Work'],
    });
    const { note: _, ...unnamed } = task;
    expect(rowCardOf(unnamed, undefined, areas).lines).toEqual([
      'Agents · 1 h',
    ]);
  });

  it('says that an Other row is outside the day’s tasks', () => {
    const card = rowCardOf(other, 10, areas);
    expect(card.title).toBe('Other in Work');
    expect(card.lines).toEqual([
      'Both at the same time · 10 min',
      "Outside the day's tasks",
    ]);
  });
});

describe('the card of an area’s name', () => {
  it('adds up its rows, and counts its prompts', () => {
    expect(areaCardOf('Work', [task, other, reading], 60)).toEqual({
      title: 'Work',
      times: { yours: 60, agents: 90 },
      lines: ['Both at the same time · 20 min', '2 prompts · 1 from the phone'],
    });
  });

  it('gives only the user’s time where no agent ran', () => {
    expect(areaCardOf('Work', [reading], 20)).toEqual({
      title: 'Work',
      lines: ['You · 20 min'],
    });
  });
});
