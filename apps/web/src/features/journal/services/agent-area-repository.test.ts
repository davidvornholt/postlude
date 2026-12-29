import { expect, it } from 'bun:test';
import { Effect } from 'effect';

import type { WrapPut } from '../schemas/agent-area.ts';
import type { DayMetrics } from '../schemas/day-metrics.ts';
import type { ReportDocument } from '../schemas/day-report-blocks.ts';
import { draft, journalDatabase } from '../testing/database-harness.ts';
import { refusalOf } from '../testing/sql-refusal.ts';
import { dayRangeMessage } from './agent-area-repository.ts';
import { metricsDayMismatchMessage } from './agent-area-wrap.ts';

const { withEvening } = journalDatabase();

const day = '2026-10-30';

const metricsFor = (date: string, activeMinutes: number): DayMetrics => ({
  metricsVersion: 1,
  day: date,
  activeMinutes,
  firstActivityAt: `${date}T07:12:00+01:00`,
  lastActivityAt: `${date}T22:40:00+01:00`,
  categories: [{ id: 'code', label: 'Code', minutes: 150 }],
  offComputerMinutes: null,
  appointmentMinutes: 45,
  appointmentOffScreenMinutes: 30,
  landedPrs: 3,
  sentMails: [{ mailbox: 'personal', count: 2 }],
  coverage: [{ source: 'activitywatch', status: 'complete' }],
});

const reportFor = (activeMinutes: number): ReportDocument => ({
  version: 1,
  blocks: [
    {
      kind: 'section',
      heading: 'Summary',
      blocks: [
        {
          kind: 'paragraph',
          text: [
            `${activeMinutes} minutes, `,
            { link: 'one PR', href: 'https://example.test/pr' },
            '.',
          ],
        },
      ],
    },
  ],
});

const wrapFor = (date: string, activeMinutes = 312): WrapPut => ({
  dayMetrics: metricsFor(date, activeMinutes),
  metricsVersion: 1,
  reportDocument: reportFor(activeMinutes),
  reportModel: 'test-model',
  areaCorrections: { threads: {}, windows: {} },
});

it('reads a day /wrap has not written as empty', async () => {
  const wrap = await withEvening(({ areas }) => areas.readWrap(day));
  expect(wrap).toEqual({
    date: day,
    dayMetrics: null,
    metricsVersion: null,
    reportDocument: null,
    reportModel: null,
    reportGeneratedAt: null,
    areaCorrections: null,
  });
});

it('stores the /wrap columns with the database clock, and replaces them', async () => {
  const outcome = await withEvening(({ areas, sql }) =>
    Effect.gen(function* () {
      const [{ now }] = yield* sql<{ readonly now: Date }>`select now() as now`;
      const first = yield* areas.putWrap(day, wrapFor(day, 100));
      const second = yield* areas.putWrap(day, wrapFor(day, 200));
      return { now, first, second, read: yield* areas.readWrap(day) };
    }),
  );
  expect(outcome.first.reportGeneratedAt).toEqual(outcome.now);
  expect(outcome.first.dayMetrics?.activeMinutes).toBe(100);
  expect(outcome.read).toEqual(outcome.second);
  expect(outcome.read.dayMetrics).toEqual(metricsFor(day, 200));
  expect(outcome.read.reportDocument).toEqual(reportFor(200));
});

it("stores the report's words beside it, without its links' addresses", async () => {
  const rows = await withEvening(({ areas, sql }) =>
    Effect.gen(function* () {
      yield* areas.putWrap(day, wrapFor(day, 100));
      return yield* sql<{
        readonly text: string;
      }>`select report_text as text from agent_area where entry_date = ${day}`;
    }),
  );
  expect(rows.map((row) => row.text)).toEqual(['Summary 100 minutes, one PR.']);
});

it('refuses a document stored without its words, or one that is not an object', async () => {
  const refusals = await withEvening(({ sql }) =>
    Effect.gen(function* () {
      const metrics = JSON.stringify(metricsFor(day, 50));
      const withoutText = yield* refusalOf(
        sql,
        sql`
        insert into agent_area (
          entry_date, day_metrics, metrics_version, report_document,
          report_model, report_generated_at
        )
        values (${day}, ${metrics}::jsonb, 1, '{"version":1,"blocks":[]}'::jsonb, 'm', now())
      `,
      );
      const notAnObject = yield* refusalOf(
        sql,
        sql`
        insert into agent_area (
          entry_date, day_metrics, metrics_version, report_document, report_text,
          report_text_version, report_model, report_generated_at
        )
        values (${day}, ${metrics}::jsonb, 1, '[1]'::jsonb, 'x', 2, 'm', now())
      `,
      );
      return { withoutText, notAnObject };
    }),
  );
  expect(refusals.withoutText.constraint).toBe('agent_area_wrap_complete');
  expect(refusals.notAnObject.constraint).toBe(
    'agent_area_report_document_object',
  );
});

it('reads metrics stored with focus figures, without them', async () => {
  const read = await withEvening(({ areas, sql }) =>
    Effect.gen(function* () {
      yield* areas.putWrap(day, wrapFor(day));
      yield* sql`
        update agent_area
        set day_metrics = day_metrics || '{"focusMinutes": 190, "scatteredMinutes": 60}'::jsonb
        where entry_date = ${day}
      `;
      return {
        wrap: yield* areas.readWrap(day),
        days: yield* areas.listDays(day, day),
      };
    }),
  );
  expect(read.wrap.dayMetrics).toEqual(metricsFor(day, 312));
  expect(read.days[0]?.dayMetrics).toEqual(metricsFor(day, 312));
});

it('refuses metrics measured for another day', async () => {
  const error = await withEvening(({ areas }) =>
    Effect.flip(areas.putWrap(day, wrapFor('2026-10-29'))),
  );
  expect(error.message).toBe(metricsDayMismatchMessage);
});

it('leaves the agent note alone when /wrap runs again', async () => {
  const note = await withEvening(({ areas }) =>
    Effect.gen(function* () {
      const requestedAt = yield* areas.markNotePending(day);
      yield* areas.recordNote(day, requestedAt, {
        weekNote: null,
        brief: 'A full day, in brief.',
        model: 'note-model',
        basedOnRevision: 0,
      });
      yield* areas.putWrap(day, wrapFor(day));
      return yield* areas.readNote(day);
    }),
  );
  expect(note.status).toBe('ready');
  expect(note.brief).toBe('A full day, in brief.');
});

it('lists the briefs of a range, and whether the writing has moved past them', async () => {
  const briefs = await withEvening(({ areas, entries }) =>
    Effect.gen(function* () {
      for (const date of [
        '2026-10-27',
        '2026-10-28',
        '2026-10-30',
        '2026-10-31',
      ]) {
        const request = yield* areas.markNotePending(date);
        yield* areas.recordNote(date, request, {
          weekNote: null,
          brief: `In brief, ${date}.`,
          model: 'note-model',
          basedOnRevision: 0,
        });
      }
      yield* areas.markNotePending('2026-10-29');
      yield* entries.save(draft('2026-10-30', 'Written afterwards.'));
      return yield* areas.listBriefs('2026-10-28', '2026-10-30');
    }),
  );
  expect(briefs).toEqual([
    { date: '2026-10-28', brief: 'In brief, 2026-10-28.', current: true },
    { date: '2026-10-30', brief: 'In brief, 2026-10-30.', current: false },
  ]);
});

it('lists every day of a range, written or not', async () => {
  const days = await withEvening(({ areas, entries, ratings }) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2026-10-28', 'Three short words.'));
      yield* ratings.save({
        date: '2026-10-29',
        energy: 'okay',
        progress: 'solid',
        repeatDay: 'yes',
      });
      yield* ratings.close('2026-10-29');
      yield* areas.putWrap('2026-10-30', wrapFor('2026-10-30'));
      return yield* areas.listDays('2026-10-28', '2026-10-31');
    }),
  );
  expect(days.map(({ date }) => date)).toEqual([
    '2026-10-28',
    '2026-10-29',
    '2026-10-30',
    '2026-10-31',
  ]);
  const [written, rated, wrapped, empty] = days;
  expect(written?.journalWordCount).toBe(3);
  expect(rated?.rating).toEqual({
    energy: 'okay',
    progress: 'solid',
    repeatDay: 'yes',
    ratingVersion: 1,
  });
  expect(rated?.closedAt).toBeInstanceOf(Date);
  expect(wrapped?.dayMetrics).toEqual(metricsFor('2026-10-30', 312));
  expect(wrapped?.metricsVersion).toBe(1);
  expect(empty).toEqual({
    date: '2026-10-31',
    journalWordCount: 0,
    scriptureWordCount: 0,
    rating: {
      energy: null,
      progress: null,
      repeatDay: null,
      ratingVersion: null,
    },
    closedAt: null,
    dayMetrics: null,
    metricsVersion: null,
  });
});

it('finds the first day with a rating or a report, up to today', async () => {
  const found = await withEvening(({ areas, entries, ratings }) =>
    Effect.gen(function* () {
      const empty = yield* areas.earliestRatedOrMeasured('2026-10-31');
      yield* entries.save(draft('2026-10-20', 'Written, not rated.'));
      yield* ratings.save({ date: '2026-10-22', energy: 'okay' });
      yield* ratings.save({ date: '2026-10-22', energy: null });
      yield* ratings.save({ date: '2026-10-25', repeatDay: 'yes' });
      const rated = yield* areas.earliestRatedOrMeasured('2026-10-31');
      yield* areas.putWrap('2026-10-23', wrapFor('2026-10-23'));
      return {
        empty,
        rated,
        measured: yield* areas.earliestRatedOrMeasured('2026-10-31'),
        before: yield* areas.earliestRatedOrMeasured('2026-10-22'),
      };
    }),
  );
  expect(found).toEqual({
    empty: undefined,
    rated: '2026-10-25',
    measured: '2026-10-23',
    before: undefined,
  });
});

it('lists a range across a daylight-saving change one day per date', async () => {
  const days = await withEvening(({ areas }) =>
    areas.listDays('2026-10-24', '2026-10-26'),
  );
  expect(days.map(({ date }) => date)).toEqual([
    '2026-10-24',
    '2026-10-25',
    '2026-10-26',
  ]);
});

it('lists at most a leap year at once, and never backwards', async () => {
  const outcome = await withEvening(({ areas }) =>
    Effect.gen(function* () {
      const year = yield* areas.listDays('2024-01-01', '2024-12-31');
      const tooLong = yield* Effect.flip(
        areas.listDays('2024-01-01', '2025-01-01'),
      );
      const backwards = yield* Effect.flip(
        areas.listDays('2026-10-02', '2026-10-01'),
      );
      return { year, tooLong, backwards };
    }),
  );
  expect(outcome.year).toHaveLength(366);
  expect(outcome.tooLong.message).toBe(dayRangeMessage);
  expect(outcome.backwards.message).toBe(dayRangeMessage);
});

it('reads no note for a day without one, with the entry revision', async () => {
  const note = await withEvening(({ areas, entries }) =>
    Effect.gen(function* () {
      yield* entries.save(draft(day, 'An evening.'));
      return yield* areas.readNote(day);
    }),
  );
  expect(note.status).toBeNull();
  expect(note.entryRevision).toBe(1);
});

it('keeps the previous note while a new one is pending, and drops a superseded result', async () => {
  const outcome = await withEvening(({ areas }) =>
    Effect.gen(function* () {
      const first = yield* areas.markNotePending(day);
      yield* areas.recordNote(day, first, {
        weekNote: null,
        brief: 'The first brief.',
        model: 'note-model',
        basedOnRevision: 0,
      });
      const second = yield* areas.markNotePending(day);
      const pending = yield* areas.readNote(day);
      const third = yield* areas.markNotePending(day);
      const lateSecond = yield* areas.recordNote(day, second, {
        weekNote: null,
        brief: 'A late brief.',
        model: 'note-model',
        basedOnRevision: 0,
      });
      const lateFailure = yield* areas.recordNoteFailure(day, second, 'Late.');
      const stored = yield* areas.recordNoteFailure(day, third, 'It broke.');
      return {
        pending,
        lateSecond,
        lateFailure,
        stored,
        final: yield* areas.readNote(day),
      };
    }),
  );
  expect(outcome.pending.status).toBe('pending');
  expect(outcome.pending.brief).toBe('The first brief.');
  expect(outcome.lateSecond).toBe(false);
  expect(outcome.lateFailure).toBe(false);
  expect(outcome.stored).toBe(true);
  expect(outcome.final.status).toBe('failed');
  expect(outcome.final.error).toBe('It broke.');
  expect(outcome.final.brief).toBe('The first brief.');
});

it('lets the database refuse an incoherent agent area', async () => {
  const refusals = await withEvening(({ sql }) =>
    Effect.all([
      refusalOf(
        sql,
        sql`insert into agent_area (entry_date, metrics_version) values (${day}, 1)`,
      ),
      refusalOf(
        sql,
        sql`insert into agent_area (entry_date, day_metrics, metrics_version, report_document, report_text, report_model, report_generated_at) values (${day}, '{}'::jsonb, 1, '{}'::jsonb, 'x', 'm', now())`,
      ),
      refusalOf(
        sql,
        sql`insert into agent_area (entry_date, day_metrics, metrics_version, report_document, report_text, report_text_version, report_model, report_generated_at) values (${day}, '[]'::jsonb, 1, '{}'::jsonb, 'x', 2, 'm', now())`,
      ),
      refusalOf(
        sql,
        sql`insert into agent_area (entry_date, agent_note_status, agent_note_requested_at) values (${day}, 'done', now())`,
      ),
      refusalOf(
        sql,
        sql`insert into agent_area (entry_date, agent_note_status) values (${day}, 'ready')`,
      ),
      refusalOf(
        sql,
        sql`insert into agent_area (entry_date, agent_note_status, agent_note_requested_at) values (${day}, 'failed', now())`,
      ),
      refusalOf(
        sql,
        sql`insert into agent_area (entry_date, agent_note) values (${day}, 'orphan')`,
      ),
      refusalOf(
        sql,
        sql`insert into agent_area (entry_date, agent_note_status, agent_week_note, agent_note_error) values ('2026-10-30', 'failed', 'A note on a Friday.', 'It broke.')`,
      ),
    ]),
  );
  expect(refusals.map(({ constraint }) => constraint)).toEqual([
    'agent_area_wrap_complete',
    'agent_area_wrap_complete',
    'agent_area_day_metrics_object',
    'agent_area_note_status',
    'agent_area_note_ready',
    'agent_area_note_failed',
    'agent_area_note_without_status',
    'agent_area_week_note_on_sunday',
  ]);
});
