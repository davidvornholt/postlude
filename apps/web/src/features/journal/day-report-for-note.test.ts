import { describe, expect, it } from 'bun:test';

import { dayReportForNote } from './day-report-for-note.ts';
import { namedTimeline } from './testing/named-timeline-report.ts';

describe('the day report as the agent note reads it', () => {
  it('gives what the timeline names without its window titles, which search keeps', () => {
    const text = dayReportForNote(namedTimeline);
    expect(text).toContain('Parser refactor');
    expect(text).toContain('Garden plan');
    expect(text).not.toContain('Notes - Editor');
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
    for (const left of ['Notes - Editor', 'Editor 60', 'Work']) {
      expect(text).not.toContain(left);
    }
  });

  it('gives nothing for a day without a report', () => {
    expect(dayReportForNote(null)).toBeNull();
  });
});
