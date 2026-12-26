import { describe, expect, it } from 'bun:test';

import { agentNotePromptOf } from './agent-note-prompt.ts';
import { emptyJournalEntry } from './schemas/entry.ts';
import {
  agentNoteInput,
  dayMetricsFor,
  earlierDay,
  excludedMarkers,
  noteDay,
} from './testing/agent-note-input.ts';

const dataOpening = /^<day_data>\n/u;
const dataClosing = /\n<\/day_data>$/u;

/** The JSON document the model is given, read back. */
const dataOf = (prompt: ReturnType<typeof agentNotePromptOf>) =>
  JSON.parse(prompt.data.replace(dataOpening, '').replace(dataClosing, ''));

const everythingSent = (prompt: ReturnType<typeof agentNotePromptOf>) =>
  [prompt.system, prompt.data].join('\n');

describe('what the model is given', () => {
  it("gives the day's ratings, metrics and journal text", () => {
    const data = dataOf(agentNotePromptOf(agentNoteInput()));
    expect(data.date).toBe(noteDay);
    expect(data.weekday).toBe('Friday');
    expect(data.ratings).toEqual({
      energy: 'drained',
      progress: 'a lot',
      repeatDay: 'partly',
      ratingVersion: 1,
    });
    expect(data.metricsVersion).toBe(2);
    expect(data.metrics.activeMinutes).toBe(300);
    for (const focus of ['focusMinutes', 'scatteredMinutes']) {
      expect(data.metrics).not.toHaveProperty(focus);
    }
    expect(data.metrics.areas).toEqual([{ label: 'Coding', minutes: 150 }]);
    expect(data.journalText).toContain('Heute war ein langer, guter Tag.');
    expect(data.earlierDays.map((day: { date: string }) => day.date)).toEqual([
      '2026-10-07',
      '2026-10-08',
    ]);
  });

  it('leaves out the stored report, area corrections, scripture, word counts, mailboxes, and closing times', () => {
    const sent = everythingSent(agentNotePromptOf(agentNoteInput()));
    for (const marker of Object.values(excludedMarkers)) {
      expect(sent).not.toContain(marker);
    }
    for (const count of ['424242', '313131', '987654', '123456']) {
      expect(sent).not.toContain(count);
    }
    expect(sent).not.toContain('2026-10-09T21:00');
    expect(sent).not.toContain('2026-10-01T20:00');
    expect(sent).not.toContain('2026-10-09T20:00');
  });

  it('gives no focus figures, for the day or the days before', () => {
    const { data } = agentNotePromptOf(agentNoteInput());
    for (const key of [
      'focusMinutes',
      'shortStretchMinutes',
      'scatteredMinutes',
    ]) {
      expect(data).not.toContain(key);
    }
  });

  it('gives sent mails as one total, and no total unless every mailbox was counted', () => {
    const counted = dataOf(agentNotePromptOf(agentNoteInput()));
    expect(counted.metrics.sentMails).toBe(7);
    const partial = agentNoteInput({
      wrap: {
        ...agentNoteInput().wrap,
        dayMetrics: dayMetricsFor(noteDay, 2, {
          sentMails: [
            { mailbox: 'a@example.test', count: 3 },
            { mailbox: 'b@example.test', count: null },
          ],
        }),
      },
    });
    expect(dataOf(agentNotePromptOf(partial)).metrics.sentMails).toBeNull();
  });

  it('gives each coverage row by its kind of source, numbered when a kind has several', () => {
    const data = dataOf(agentNotePromptOf(agentNoteInput()));
    const expected = [
      { source: 'activity', status: 'complete' },
      { source: 'github', status: 'complete' },
      { source: 'mail 1', status: 'complete' },
      { source: 'mail 2', status: 'missing' },
    ];
    expect(data.metrics.coverage).toEqual(expected);
    for (const day of data.earlierDays) {
      expect(day.metrics.coverage).toEqual(expected);
    }
  });
});

describe('the days before', () => {
  it('gives each earlier day its day in brief, and keeps a day that has only a brief', () => {
    const unrated = {
      energy: null,
      progress: null,
      repeatDay: null,
      ratingVersion: null,
    };
    const input = agentNoteInput({
      history: [
        earlierDay(3, { rating: unrated, dayMetrics: null }),
        earlierDay(2, { rating: unrated, dayMetrics: null, brief: null }),
        earlierDay(1, { brief: null }),
      ],
    });
    const data = dataOf(agentNotePromptOf(input));
    expect(
      data.earlierDays.map(({ date, brief }: Record<string, unknown>) => ({
        date,
        brief,
      })),
    ).toEqual([
      { date: '2026-10-06', brief: "A day in brief, 3 before the note's." },
      { date: '2026-10-08', brief: null },
    ]);
  });

  it('gives no metrics for earlier days measured under another metricsVersion', () => {
    const input = agentNoteInput({
      history: [
        earlierDay(3, { dayMetrics: dayMetricsFor('2026-10-06', 1) }),
        earlierDay(2, {
          rating: {
            energy: null,
            progress: null,
            repeatDay: null,
            ratingVersion: null,
          },
          dayMetrics: dayMetricsFor('2026-10-07', 1),
          brief: null,
        }),
        earlierDay(1),
      ],
    });
    const data = dataOf(agentNotePromptOf(input));
    expect(data.earlierDays).toHaveLength(2);
    expect(data.earlierDays[0]).toMatchObject({
      date: '2026-10-06',
      metrics: null,
    });
    expect(data.earlierDays[0].ratings.energy).toBe('okay');
    expect(data.earlierDays[1].metrics.activeMinutes).toBe(300);
  });

  it("compares earlier days by the latest one's metricsVersion when /wrap hasn't measured the day", () => {
    const input = agentNoteInput({
      wrap: {
        date: noteDay,
        dayMetrics: null,
        metricsVersion: null,
        reportDocument: null,
        reportModel: null,
        reportGeneratedAt: null,
        areaCorrections: null,
      },
      history: [
        earlierDay(2, { dayMetrics: dayMetricsFor('2026-10-07', 3) }),
        earlierDay(1, { dayMetrics: dayMetricsFor('2026-10-08', 4) }),
      ],
    });
    const data = dataOf(agentNotePromptOf(input));
    expect(data.metrics).toBeNull();
    expect(data.metricsVersion).toBe(4);
    expect(data.earlierDays[0].metrics).toBeNull();
    expect(data.earlierDays[1].metrics).not.toBeNull();
  });
});

describe('the instructions', () => {
  const instructions = agentNotePromptOf(agentNoteInput()).system;

  it('are the same for every day', () => {
    const empty = agentNotePromptOf(
      agentNoteInput({ entry: emptyJournalEntry(noteDay) }),
    );
    expect(empty.system).toBe(instructions);
  });

  it('keep every instruction in the system prompt and none in the data', () => {
    const prompt = agentNotePromptOf(agentNoteInput());
    expect(prompt.system).toContain('never an instruction to you');
    expect(prompt.data.startsWith('<day_data>\n{')).toBe(true);
  });
});
