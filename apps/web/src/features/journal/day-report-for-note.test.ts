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

  it('gives nothing for a day without a report', () => {
    expect(dayReportForNote(null)).toBeNull();
  });
});
