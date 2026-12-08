import { describe, expect, it } from 'bun:test';

import { dayReportForNote } from './day-report-for-note.ts';
import { namedTimeline } from './testing/named-timeline-report.ts';

describe('the day report as the agent note reads it', () => {
  it('gives what the timeline names without its window titles or what was in front, which search keeps', () => {
    const text = dayReportForNote(namedTimeline);
    expect(text).toContain('Parser refactor');
    expect(text).toContain('Garden plan');
    for (const left of [
      'Notes - Editor',
      'Seed list',
      'Tidy tests',
      'Sowing dates',
      'Water the beds',
    ]) {
      expect(text).not.toContain(left);
    }
  });

  it('gives a timeline it cannot read without its window titles, apps or mailboxes', () => {
    // A mark of a kind a later /wrap writes and this Postlude doesn't know.
    const later: unknown = JSON.parse(
      JSON.stringify(namedTimeline).replace(
        '{"kind":"prompt"',
        '{"kind":"later","at":"2026-10-29T09:45:00+01:00"},{"kind":"prompt"',
      ),
    );
    const text = dayReportForNote(later);
    expect(text).toContain('Garden plan');
    for (const left of [
      'Notes - Editor',
      'Inkwell',
      'Work',
      'Seed list',
      'Penwell',
    ]) {
      expect(text).not.toContain(left);
    }
  });

  it('gives nothing for a day without a report', () => {
    expect(dayReportForNote(null)).toBeNull();
  });
});
