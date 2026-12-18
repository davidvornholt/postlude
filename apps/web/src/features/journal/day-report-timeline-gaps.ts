import { minutesText } from './day-report-format.ts';
import { drawnGroupsOf } from './day-report-timeline-rows.ts';
import type { TimelineBlock } from './schemas/day-report-timeline.ts';

const minuteMs = 60_000;
const longGapMinutes = 180;
/** Reserve the width of 45 minutes for each break, keeping its clock readable on hover. */
const breakMinutes = 45;
const breakMs = breakMinutes * minuteMs;

export type TimelineGap = {
  readonly from: number;
  readonly until: number;
  readonly durationText: string;
};

export type TimelineScale = {
  readonly gaps: ReadonlyArray<TimelineGap>;
  readonly duration: number;
};

/** Only gaps between visible activities count. Parts describe the day, including time away. */
export const compressedScale = (
  block: TimelineBlock,
  start: number,
  end: number,
): TimelineScale => {
  const activities = drawnGroupsOf(block)
    .flatMap((group) => group.rows.flatMap((row) => row.marks))
    .filter((mark) => mark.kind !== 'part')
    .map((mark) => ({
      from: Date.parse('at' in mark ? mark.at : mark.start),
      until: Date.parse('at' in mark ? mark.at : mark.end),
    }))
    .sort((a, b) => a.from - b.from);
  const gaps: Array<TimelineGap> = [];
  let previousEnd = activities[0]?.from ?? start;
  let saved = 0;
  for (const { from, until } of activities) {
    if (from - previousEnd >= longGapMinutes * minuteMs) {
      gaps.push({
        from: previousEnd,
        until: from,
        durationText: minutesText((from - previousEnd) / minuteMs),
      });
      saved += from - previousEnd - breakMs;
    }
    previousEnd = Math.max(previousEnd, until);
  }
  return { gaps, duration: end - start - saved };
};

/** Map both ways through each break, so the pointer and the marks use the same clock. */
export const positionOf = (instant: number, scale: TimelineScale): number => {
  let position = instant;
  for (const { from, until } of scale.gaps) {
    if (instant <= from) {
      break;
    }
    const elapsed = Math.min(instant, until) - from;
    position -= elapsed - (elapsed * breakMs) / (until - from);
  }
  return position;
};

export const instantOf = (position: number, scale: TimelineScale): number => {
  let instant = position;
  for (const { from, until } of scale.gaps) {
    if (instant <= from) {
      break;
    }
    const elapsed = Math.min(instant - from, breakMs);
    instant += (elapsed * (until - from)) / breakMs - elapsed;
  }
  return instant;
};
