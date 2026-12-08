import { describe, expect, it } from 'bun:test';
import { Effect } from 'effect';

import type { WrapPut, WrapRemeasure } from '../schemas/agent-area.ts';
import { AgentAreaRepository } from '../services/agent-area-repository.ts';
import { metricsDayMismatchMessage } from '../services/agent-area-wrap.ts';
import { checkWrap, remeasureWrap } from './cli-program.ts';

const day = '2026-10-29';

const wrap: WrapPut = {
  dayMetrics: {
    metricsVersion: 1,
    day,
    activeMinutes: 300,
    firstActivityAt: null,
    lastActivityAt: null,
    categories: [],
    offComputerMinutes: null,
    appointmentMinutes: null,
    appointmentOffScreenMinutes: null,
    landedPrs: 0,
    sentMails: [],
    coverage: [{ source: 'activitywatch', status: 'complete' }],
  },
  metricsVersion: 1,
  reportDocument: {
    version: 1,
    blocks: [{ kind: 'paragraph', text: ['The day.'] }],
  },
  reportModel: 'wrap-model',
  areaCorrections: { threads: {}, windows: { 'Inbox — Mail': 'admin' } },
};

const check = (stdin: string) =>
  Effect.runPromise(checkWrap(day, Effect.succeed(stdin)));

const refusal = (stdin: string) =>
  Effect.runPromise(
    checkWrap(day, Effect.succeed(stdin)).pipe(
      Effect.flip,
      Effect.map((error) => error.message),
    ),
  );

const withBlocks = (blocks: ReadonlyArray<unknown>) =>
  JSON.stringify({ ...wrap, reportDocument: { version: 1, blocks } });

describe('agent-area check', () => {
  it('says what put would store, without storing it', async () => {
    expect(await check(JSON.stringify(wrap))).toEqual({
      date: day,
      valid: true,
      metricsVersion: 1,
      reportDocumentVersion: 1,
      reportDocumentBytes: JSON.stringify(wrap.reportDocument).length,
    });
  });

  it('names a block of a kind Postlude does not draw, and the kinds it does', async () => {
    const message = await refusal(
      withBlocks([
        { kind: 'paragraph', text: ['Hi'] },
        {
          kind: 'section',
          heading: 'More',
          blocks: [{ kind: 'chart', series: [] }],
        },
      ]),
    );
    expect(message).toBe(
      'reportDocument has blocks this Postlude doesn\'t draw: blocks[1].blocks[0] is a block of kind "chart". It draws section, paragraph, parts, facts, list, callout, tiles, timeline, table.',
    );
  });

  it('says where a document breaks the schema', async () => {
    const message = await refusal(
      withBlocks([
        {
          kind: 'paragraph',
          text: [{ link: 'Run', href: 'javascript:alert(1)' }],
        },
      ]),
    );
    expect(message).toStartWith('stdin does not match the agent-area input: ');
    expect(message).toContain('reportDocument');
    expect(message).toContain('http or https URL');
  });

  it('names a timeline area the block does not list, and where it is', async () => {
    const message = await refusal(
      withBlocks([
        {
          kind: 'timeline',
          heading: 'Timeline',
          areas: ['Work'],
          groups: [
            {
              title: 'Leisure',
              rows: [{ label: 'Reading', area: 'Leisure', marks: [] }],
            },
          ],
        },
      ]),
    );
    expect(message).toStartWith('stdin does not match the agent-area input: ');
    expect(message).toContain(`"Leisure" is not one of the block's areas`);
    expect(message).toContain('["groups"][0]["rows"][0]["area"]');
  });

  it('refuses markup in place of a document', async () => {
    const message = await refusal(
      JSON.stringify({ ...wrap, reportDocument: '<p>The day.</p>' }),
    );
    expect(message).toStartWith('stdin does not match the agent-area input: ');
  });

  it('refuses input that is not JSON, and metrics for another day', async () => {
    expect(await refusal('<html>')).toBe('stdin is not a JSON document.');
    expect(
      await refusal(
        JSON.stringify({
          ...wrap,
          dayMetrics: { ...wrap.dayMetrics, day: '2026-10-30' },
        }),
      ),
    ).toContain('dayMetrics.day');
  });
});

describe('agent-area remeasure', () => {
  const remeasure: WrapRemeasure = {
    dayMetrics: { ...wrap.dayMetrics, metricsVersion: 2, activeMinutes: 280 },
    metricsVersion: 2,
  };
  const unexpected = () => Effect.die('Only remeasure reaches the journal.');

  /** Runs remeasure against a journal that records what it was asked to store. */
  const run = async (stdin: string) => {
    const stored: Array<{ date: string; input: WrapRemeasure }> = [];
    const areas = AgentAreaRepository.of({
      readWrap: unexpected,
      putWrap: unexpected,
      listOutdated: unexpected,
      remeasure: (date, input) => {
        stored.push({ date, input });
        return Effect.succeed({
          date,
          metricsVersion: input.metricsVersion,
          previousMetricsVersion: 1,
        });
      },
      earliestRatedOrMeasured: unexpected,
      listDays: unexpected,
      listBriefs: unexpected,
      readNote: unexpected,
      markNotePending: unexpected,
      recordNote: unexpected,
      recordNoteFailure: unexpected,
    });
    const outcome = await Effect.runPromise(
      remeasureWrap(day, Effect.succeed(stdin)).pipe(
        Effect.provideService(AgentAreaRepository, areas),
        Effect.match({
          onSuccess: (value) => ({ value }),
          onFailure: (error) => ({ refusal: error.message }),
        }),
      ),
    );
    return { ...outcome, stored };
  };

  it('replaces the metrics with those on stdin', async () => {
    expect(await run(JSON.stringify(remeasure))).toEqual({
      value: { date: day, metricsVersion: 2, previousMetricsVersion: 1 },
      stored: [{ date: day, input: remeasure }],
    });
  });

  it('refuses anything but metrics for the day, before reaching the journal', async () => {
    const refusals = await Promise.all(
      [
        '<html>',
        JSON.stringify(wrap),
        JSON.stringify({ ...remeasure, metricsVersion: 3 }),
        JSON.stringify({
          ...remeasure,
          dayMetrics: { ...remeasure.dayMetrics, day: '2026-10-30' },
        }),
      ].map(run),
    );
    expect(refusals.map(({ stored }) => stored)).toEqual([[], [], [], []]);
    const [notJson, withReport, disagreeing, otherDay] = refusals.map(
      (outcome) => ('refusal' in outcome ? outcome.refusal : undefined),
    );
    expect(notJson).toBe('stdin is not a JSON document.');
    expect(withReport).toStartWith(
      'stdin does not match the agent-area input: ',
    );
    expect(withReport).toContain('reportDocument');
    expect(disagreeing).toContain('dayMetrics.metricsVersion');
    expect(otherDay).toBe(metricsDayMismatchMessage);
  });
});
