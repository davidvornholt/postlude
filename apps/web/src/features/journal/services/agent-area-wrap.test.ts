import { expect, it } from 'bun:test';
import { Effect } from 'effect';

import type { WrapPut } from '../schemas/agent-area.ts';
import type { DayMetrics } from '../schemas/day-metrics.ts';
import { journalDatabase } from '../testing/database-harness.ts';
import { sampleDayMetrics } from '../testing/evening-view.ts';
import {
  metricsDayMismatchMessage,
  noMetricsMessage,
  notOutdatedMessage,
} from './agent-area-wrap.ts';

const { withEvening } = journalDatabase();

const day = '2026-10-30';

const metricsFor = (
  date: string,
  metricsVersion: number,
  activeMinutes = 412,
): DayMetrics => ({
  ...sampleDayMetrics(date),
  metricsVersion,
  activeMinutes,
});

const corrections = {
  threads: { 'thread-1': 'writing' },
  windows: { 'Inbox — Mail': 'admin', 'Notes — Draft': 'writing' },
};

const wrapFor = (date: string, metricsVersion: number): WrapPut => ({
  dayMetrics: metricsFor(date, metricsVersion),
  metricsVersion,
  reportDocument: {
    version: 1,
    blocks: [{ kind: 'paragraph', text: [`The report of ${date}.`] }],
  },
  reportModel: 'wrap-model',
  areaCorrections: corrections,
});

const remeasureFor = (
  date: string,
  metricsVersion: number,
  activeMinutes = 380,
) => ({
  dayMetrics: metricsFor(date, metricsVersion, activeMinutes),
  metricsVersion,
});

it('stores the area corrections with the day, and replaces them with it', async () => {
  const outcome = await withEvening(({ areas }) =>
    Effect.gen(function* () {
      const put = yield* areas.putWrap(day, wrapFor(day, 1));
      const read = yield* areas.readWrap(day);
      yield* areas.putWrap(day, {
        ...wrapFor(day, 1),
        areaCorrections: { threads: {}, windows: {} },
      });
      return { put, read, replaced: yield* areas.readWrap(day) };
    }),
  );
  expect(outcome.put.areaCorrections).toEqual(corrections);
  expect(outcome.read).toEqual(outcome.put);
  expect(outcome.replaced.areaCorrections).toEqual({
    threads: {},
    windows: {},
  });
});

it('lists the days measured under a lower version, oldest first', async () => {
  const outdated = await withEvening(({ areas }) =>
    Effect.gen(function* () {
      for (const [date, version] of [
        ['2026-10-28', 1],
        ['2026-10-30', 3],
        ['2026-10-26', 2],
        ['2026-10-27', 2],
      ] as const) {
        yield* areas.putWrap(date, wrapFor(date, version));
      }
      // A day with only a note has no metrics to measure again.
      yield* areas.markNotePending('2026-10-25');
      return {
        belowThree: yield* areas.listOutdated(3),
        belowOne: yield* areas.listOutdated(1),
      };
    }),
  );
  expect(outdated.belowThree).toEqual([
    { date: '2026-10-26', metricsVersion: 2 },
    { date: '2026-10-27', metricsVersion: 2 },
    { date: '2026-10-28', metricsVersion: 1 },
  ]);
  expect(outdated.belowOne).toEqual([]);
});

it('replaces only the metrics and their version', async () => {
  const outcome = await withEvening(({ areas, sql }) =>
    Effect.gen(function* () {
      yield* areas.putWrap(day, wrapFor(day, 1));
      const request = yield* areas.markNotePending(day);
      yield* areas.recordNote(day, request, {
        note: 'A note.',
        brief: 'A brief.',
        model: 'note-model',
        basedOnRevision: 0,
      });
      const row = sql<{ readonly text: string; readonly version: number }>`
        select report_text as text, report_text_version as version
        from agent_area where entry_date = ${day}
      `;
      const before = yield* areas.readWrap(day);
      const textBefore = yield* row;
      const result = yield* areas.remeasure(day, remeasureFor(day, 2));
      return {
        before,
        textBefore,
        result,
        after: yield* areas.readWrap(day),
        textAfter: yield* row,
        note: yield* areas.readNote(day),
      };
    }),
  );
  expect(outcome.result).toEqual({
    date: day,
    metricsVersion: 2,
    previousMetricsVersion: 1,
  });
  expect(outcome.after).toEqual({
    ...outcome.before,
    dayMetrics: metricsFor(day, 2, 380),
    metricsVersion: 2,
  });
  expect(outcome.textAfter).toEqual(outcome.textBefore);
  expect(outcome.note.note).toBe('A note.');
  expect(outcome.note.brief).toBe('A brief.');
});

it('refuses a day without stored metrics, and stores nothing', async () => {
  const outcome = await withEvening(({ areas, sql }) =>
    Effect.gen(function* () {
      yield* areas.markNotePending('2026-10-29');
      const refusals = yield* Effect.all(
        ['2026-10-29', day].map((date) =>
          Effect.flip(areas.remeasure(date, remeasureFor(date, 2))),
        ),
      );
      const rows = yield* sql<{ readonly date: string }>`
        select entry_date as date from agent_area where day_metrics is not null
      `;
      return { refusals, rows };
    }),
  );
  expect(outcome.refusals.map((error) => error.message)).toEqual([
    noMetricsMessage('2026-10-29'),
    noMetricsMessage(day),
  ]);
  expect(outcome.rows).toEqual([]);
});

it('refuses metrics whose version is not higher than the stored one', async () => {
  const outcome = await withEvening(({ areas }) =>
    Effect.gen(function* () {
      yield* areas.putWrap(day, wrapFor(day, 2));
      const same = yield* Effect.flip(
        areas.remeasure(day, remeasureFor(day, 2)),
      );
      const older = yield* Effect.flip(
        areas.remeasure(day, remeasureFor(day, 1)),
      );
      return { same, older, after: yield* areas.readWrap(day) };
    }),
  );
  expect(outcome.same.message).toBe(notOutdatedMessage(day, 2, 2));
  expect(outcome.older.message).toBe(notOutdatedMessage(day, 2, 1));
  expect(outcome.after.dayMetrics).toEqual(metricsFor(day, 2));
});

it('refuses metrics measured for another day', async () => {
  const error = await withEvening(({ areas }) =>
    Effect.gen(function* () {
      yield* areas.putWrap(day, wrapFor(day, 1));
      return yield* Effect.flip(
        areas.remeasure(day, remeasureFor('2026-10-29', 2)),
      );
    }),
  );
  expect(error.message).toBe(metricsDayMismatchMessage);
});
