import { describe, expect, it } from 'bun:test';
import { Schema } from 'effect';

import { readReportDocument, reportPlainText } from '../day-report-reader.ts';
import { shiftJournalDate } from '../journal-day.ts';
import { ReportDocumentSchema } from '../schemas/day-report-blocks.ts';
import type { TimelineBlock } from '../schemas/day-report-timeline.ts';
import { seededRandom } from './sample-random.ts';
import { sampleReportDocument } from './sample-report.ts';
import { sampleDayMetrics } from './sample-wrap.ts';

const days = 120;
const agentNote =
  /Agent time [\d h min]+ [\d h min]+ without you at the screen · [\d h min]+ across \d+ threads · up to \d+ at once/u;
const firstDay = '2026-07-01';

const metricsOf = (index: number) => {
  const date = shiftJournalDate(firstDay, index);
  return sampleDayMetrics({
    random: seededRandom(index + 1),
    date,
    timeZone: index % 2 === 0 ? 'Europe/Berlin' : 'America/St_Johns',
    metricsVersion: index % 3 === 0 ? 1 : 2,
    unreachable: index % 5 === 0 ? ['calendar', 'mail'] : undefined,
  });
};

describe('the sample report', () => {
  it('is a document `agent-area put` would take, on every sample day', () => {
    for (let index = 0; index < days; index += 1) {
      const document = sampleReportDocument(metricsOf(index));
      const decoded = Schema.decodeUnknownExit(ReportDocumentSchema)(document, {
        onExcessProperty: 'error',
      });
      expect(decoded._tag).toBe('Success');
    }
  });

  it('draws as much screen time as the day was active', () => {
    // Seed 30053 once drew a day more active than from its first activity to its last.
    const tight = sampleDayMetrics({
      random: seededRandom(30_053),
      date: firstDay,
      timeZone: 'Europe/Berlin',
      metricsVersion: 2,
    });
    const sampled = Array.from({ length: days }, (_, index) =>
      metricsOf(index),
    );
    const mismatches = [...sampled, tight]
      .map((metrics) => {
        const timeline = sampleReportDocument(metrics).blocks.find(
          (block): block is TimelineBlock => block.kind === 'timeline',
        );
        const screen = timeline?.groups
          .flatMap((group) => group.rows)
          .find((row) => row.label === 'Screen time');
        return {
          day: metrics.day,
          active: metrics.activeMinutes,
          screen: screen?.total?.minutes,
        };
      })
      .filter(({ active, screen }) => active !== screen);
    expect(mismatches).toEqual([]);
  });

  it('sends each prompt from the computer during the user’s time on its task, as T3 Code shows it', () => {
    const astray = Array.from({ length: days }, (_, index) => {
      const timeline = sampleReportDocument(metricsOf(index)).blocks.find(
        (block): block is TimelineBlock => block.kind === 'timeline',
      );
      return (timeline?.groups ?? [])
        .flatMap((group) => group.rows)
        .filter((row) => row.area !== undefined)
        .flatMap((row) => {
          const isDuring = (prompt: string) =>
            row.marks.some(
              (mark) =>
                mark.kind === 'screen' &&
                Date.parse(mark.start) <= Date.parse(prompt) &&
                Date.parse(prompt) <= Date.parse(mark.end),
            );
          return row.marks.flatMap((mark) =>
            mark.kind === 'prompt' &&
            mark.fromPhone !== true &&
            !isDuring(mark.at)
              ? [`${index}: ${row.label} ${mark.at}`]
              : [],
          );
        });
    }).flat();
    expect(astray).toEqual([]);
  });

  it('counts each thread once in its figures, however often an agent ran in it', () => {
    for (let index = 0; index < days; index += 1) {
      const { blocks } = sampleReportDocument(metricsOf(index));
      const marks = blocks
        .filter((block): block is TimelineBlock => block.kind === 'timeline')
        .flatMap(({ groups }) => groups)
        .flatMap(({ rows }) => rows)
        .flatMap((row) => row.marks);
      const ran = new Set(
        marks.flatMap((mark) =>
          mark.kind === 'run' ? (mark.threads ?? []) : [],
        ),
      );
      const prompted = new Set(
        marks.flatMap((mark) => (mark.kind === 'prompt' ? [mark.thread] : [])),
      );
      const text = reportPlainText(readReportDocument({ version: 1, blocks }));
      expect(text).toContain(` across ${ran.size} threads · `);
      expect(text).toContain(` In ${prompted.size} threads · `);
    }
  });

  it('is the same every time for the same day', () => {
    const metrics = metricsOf(7);
    expect(sampleReportDocument(metrics)).toEqual(
      sampleReportDocument(metrics),
    );
  });

  it('says it is sample data, and its agent time is the clock time agents ran', () => {
    const document = sampleReportDocument(metricsOf(3));
    const text = reportPlainText(readReportDocument(document));
    expect(text).toStartWith('Sample data for a preview.');
    expect(text).toMatch(agentNote);
    expect(text).not.toContain('Tracked time');
    expect(text).not.toContain('Time by category');
  });
});
