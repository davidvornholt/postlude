import { describe, expect, it } from 'bun:test';
import { Schema } from 'effect';

import {
  reportDocumentByteLimit,
  WrapPutSchema,
  WrapRemeasureSchema,
} from './agent-area.ts';
import {
  type DayMetrics,
  DayMetricsSchema,
  metricsVersionLimit,
} from './day-metrics.ts';

const metrics: DayMetrics = {
  metricsVersion: 1,
  day: '2026-10-30',
  activeMinutes: 312,
  firstActivityAt: '2026-10-30T07:12:00+01:00',
  lastActivityAt: '2026-10-30T22:40:05.120Z',
  categories: [{ id: 'code', label: 'Code', minutes: 150 }],
  offComputerMinutes: 95,
  appointmentMinutes: 45,
  appointmentOffScreenMinutes: 30,
  landedPrs: 3,
  sentMails: [{ mailbox: 'personal', count: 2 }],
  coverage: [{ source: 'activitywatch', status: 'complete' }],
};

const decodes = (value: unknown) =>
  Schema.decodeUnknownExit(DayMetricsSchema)(value, {
    onExcessProperty: 'error',
  })._tag === 'Success';

const decodePut = (value: unknown) =>
  Schema.decodeUnknownExit(WrapPutSchema)(value, {
    onExcessProperty: 'error',
  });

const putDecodes = (value: unknown) => decodePut(value)._tag === 'Success';

const remeasureDecodes = (value: unknown) =>
  Schema.decodeUnknownExit(WrapRemeasureSchema)(value, {
    onExcessProperty: 'error',
  })._tag === 'Success';

describe('day metrics', () => {
  it('accepts a complete day', () => {
    expect(decodes(metrics)).toBe(true);
  });

  it('accepts null for every number a source could not measure', () => {
    expect(
      decodes({
        ...metrics,
        activeMinutes: null,
        firstActivityAt: null,
        lastActivityAt: null,
        categories: [{ id: 'code', label: 'Code', minutes: null }],
        offComputerMinutes: null,
        appointmentMinutes: null,
        appointmentOffScreenMinutes: null,
        landedPrs: null,
        sentMails: [{ mailbox: 'personal', count: null }],
        coverage: [{ source: 'activitywatch', status: 'unreachable' }],
      }),
    ).toBe(true);
  });

  it('accepts empty lists', () => {
    expect(
      decodes({ ...metrics, categories: [], sentMails: [], coverage: [] }),
    ).toBe(true);
  });

  it('refuses minutes that are negative or fractional', () => {
    expect(decodes({ ...metrics, activeMinutes: -1 })).toBe(false);
    expect(decodes({ ...metrics, offComputerMinutes: 12.5 })).toBe(false);
    expect(
      decodes({
        ...metrics,
        categories: [{ id: 'code', label: 'Code', minutes: -3 }],
      }),
    ).toBe(false);
  });

  it('refuses a missing field rather than reading it as null', () => {
    const { landedPrs: _, ...withoutPrs } = metrics;
    expect(decodes(withoutPrs)).toBe(false);
  });

  it('refuses fields it does not know', () => {
    expect(decodes({ ...metrics, keystrokes: 4000 })).toBe(false);
    expect(
      decodes({
        ...metrics,
        sentMails: [{ mailbox: 'personal', count: 1, subject: 'Hi' }],
      }),
    ).toBe(false);
  });

  it('refuses a day that is not a date', () => {
    expect(decodes({ ...metrics, day: '30.10.2026' })).toBe(false);
    expect(decodes({ ...metrics, day: '2026-02-30' })).toBe(false);
  });

  it('refuses an instant without a time zone', () => {
    expect(decodes({ ...metrics, firstActivityAt: '2026-10-30T07:12' })).toBe(
      false,
    );
    expect(decodes({ ...metrics, firstActivityAt: 'this morning' })).toBe(
      false,
    );
  });

  it('refuses a version below one or above what its column holds', () => {
    expect(decodes({ ...metrics, metricsVersion: 0 })).toBe(false);
    expect(
      decodes({ ...metrics, metricsVersion: metricsVersionLimit + 1 }),
    ).toBe(false);
  });

  it('refuses empty labels and overlong lists', () => {
    expect(
      decodes({ ...metrics, categories: [{ id: '', label: 'x', minutes: 1 }] }),
    ).toBe(false);
    const many = Array.from({ length: 101 }, (_, index) => ({
      id: `c${index}`,
      label: 'x',
      minutes: 1,
    }));
    expect(decodes({ ...metrics, categories: many })).toBe(false);
  });
});

describe('agent area input', () => {
  const put = {
    dayMetrics: metrics,
    metricsVersion: 1,
    reportDocument: {
      version: 1,
      blocks: [{ kind: 'paragraph', text: ['The day.'] }],
    },
    reportModel: 'gpt-6-astra',
    areaCorrections: {
      threads: { 'b3f6c1d2-thread': 'code' },
      windows: { 'Inbox — Mail': 'admin' },
    },
  };

  it('accepts a report with its metrics and area corrections', () => {
    expect(putDecodes(put)).toBe(true);
    expect(
      putDecodes({ ...put, areaCorrections: { threads: {}, windows: {} } }),
    ).toBe(true);
  });

  it('refuses input without area corrections', () => {
    const { areaCorrections: _left, ...withoutCorrections } = put;
    expect(putDecodes(withoutCorrections)).toBe(false);
    expect(putDecodes({ ...put, areaCorrections: { threads: {} } })).toBe(
      false,
    );
  });

  it('bounds the area corrections', () => {
    const corrected = (threads: object, windows: object = {}) =>
      putDecodes({ ...put, areaCorrections: { threads, windows } });
    const many = Object.fromEntries(
      Array.from({ length: 501 }, (_, index) => [`t${index}`, 'code']),
    );
    expect(corrected(many)).toBe(false);
    expect(corrected({}, many)).toBe(false);
    expect(corrected({ ['t'.repeat(200)]: 'code' })).toBe(true);
    expect(corrected({ ['t'.repeat(201)]: 'code' })).toBe(false);
    expect(corrected({}, { ['w'.repeat(1000)]: 'code' })).toBe(true);
    expect(corrected({}, { ['w'.repeat(1001)]: 'code' })).toBe(false);
    expect(corrected({ thread: '' })).toBe(false);
    expect(corrected({ thread: 'a'.repeat(201) })).toBe(false);
    expect(corrected({ thread: 7 })).toBe(false);
  });

  it('refuses the focus figures like any other field it does not know', () => {
    for (const unknown of [
      { focusMinutes: 190 },
      { scatteredMinutes: 60 },
      { keystrokes: 4000 },
    ]) {
      expect(
        putDecodes({ ...put, dayMetrics: { ...metrics, ...unknown } }),
      ).toBe(false);
    }
  });

  it('refuses a version that disagrees with the metrics', () => {
    expect(putDecodes({ ...put, metricsVersion: 2 })).toBe(false);
  });

  it('refuses an empty report or one without a model', () => {
    expect(
      putDecodes({ ...put, reportDocument: { version: 1, blocks: [] } }),
    ).toBe(false);
    expect(putDecodes({ ...put, reportModel: '' })).toBe(false);
  });

  it('refuses a report over the size limit', () => {
    const words = 'x'.repeat(9000);
    const paragraphs = Array.from(
      { length: Math.ceil(reportDocumentByteLimit / words.length) + 1 },
      () => ({ kind: 'paragraph', text: [words] }),
    );
    expect(
      putDecodes({
        ...put,
        reportDocument: { version: 1, blocks: paragraphs },
      }),
    ).toBe(false);
    expect(
      putDecodes({
        ...put,
        reportDocument: { version: 1, blocks: paragraphs.slice(0, 100) },
      }),
    ).toBe(true);
  });

  it('refuses the columns only Postlude writes', () => {
    expect(putDecodes({ ...put, reportGeneratedAt: '2026-10-30' })).toBe(false);
    expect(putDecodes({ ...put, agentNote: 'Hello' })).toBe(false);
  });
});

describe('agent area remeasure input', () => {
  const remeasure = { dayMetrics: metrics, metricsVersion: 1 };

  it('accepts the metrics and their version alone', () => {
    expect(remeasureDecodes(remeasure)).toBe(true);
  });

  it('refuses a version that disagrees with the metrics', () => {
    expect(remeasureDecodes({ ...remeasure, metricsVersion: 2 })).toBe(false);
  });

  it('refuses the report and the area corrections', () => {
    expect(remeasureDecodes({ ...remeasure, reportModel: 'm' })).toBe(false);
    expect(
      remeasureDecodes({
        ...remeasure,
        areaCorrections: { threads: {}, windows: {} },
      }),
    ).toBe(false);
  });
});
