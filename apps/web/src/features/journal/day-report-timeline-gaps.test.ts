import { describe, expect, it } from 'bun:test';
import { compressedScale } from './day-report-timeline-gaps.ts';
import {
  axisLabelsOf,
  axisOf,
  daySpanText,
  dividersOf,
  instantAtShare,
  shareOf,
} from './day-report-timeline-layout.ts';
import type {
  TimelineBlock,
  TimelineMark,
} from './schemas/day-report-timeline.ts';
import { at, code, parts, thread } from './testing/timeline-blocks.ts';

const ms = (clock: string) => Date.parse(at(clock));
const moment = (clock: string): TimelineMark => ({
  kind: 'moment',
  at: at(clock),
  label: 'Coffee',
});
const timeline = (...marks: ReadonlyArray<TimelineMark>): TimelineBlock => ({
  kind: 'timeline',
  heading: 'Timeline',
  groups: [
    { title: 'Day', rows: [parts, { label: 'Moments', marks }] },
    { title: 'Work', rows: [thread, code] },
  ],
});
const compressed = (block: TimelineBlock) => {
  const axis = axisOf(block, ms('23:00'));
  if (!axis) {
    throw new Error('Expected a timeline with marks.');
  }
  return { ...axis, scale: compressedScale(block, axis.start, axis.end) };
};

describe('long gaps in the day report', () => {
  it('uses the union of overlapping activity across rows, even with marks out of order', () => {
    const axis = compressed(
      timeline(moment('19:30'), moment('15:30'), moment('10:00')),
    );
    expect(axis.scale.gaps).toEqual([
      { from: ms('12:30'), until: ms('15:30'), durationText: '3 h' },
      { from: ms('15:30'), until: ms('19:30'), durationText: '4 h' },
    ]);
    expect(daySpanText(axis)).toBe('08:10–23:00');
    expect(axisLabelsOf(axis, 1).map((label) => label.text)).toEqual([
      '08:00',
      '09:00',
      '10:00',
      '11:00',
      '12:00',
      '20:00',
      '21:00',
      '22:00',
    ]);
    const share = (clock: string) => shareOf(ms(clock), axis);
    expect(share('11:00') - share('10:00')).toBeCloseTo(
      share('21:00') - share('20:00'),
    );
    expect(share('15:30') - share('12:30')).toBeLessThan(
      share('11:00') - share('10:00'),
    );
    expect(dividersOf(timeline(), axis)).toEqual([share('11:00')]);
    for (const clock of [
      '08:00',
      '09:10',
      '12:30',
      '13:25',
      '15:30',
      '17:00',
      '19:30',
      '22:40',
      '23:00',
    ]) {
      expect(instantAtShare(share(clock), axis)).toBeCloseTo(ms(clock));
    }
  });

  it('leaves shorter breaks and the time before the report alone', () => {
    expect(compressed(timeline(moment('15:29'))).scale.gaps).toEqual([]);
    expect(
      compressed(
        timeline(
          { kind: 'prompt', at: at('14:00'), fromPhone: true },
          moment('16:00'),
        ),
      ).scale.gaps,
    ).toEqual([]);
  });
});
