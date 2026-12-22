/**
 * The places on the timeline that show a card: each mark by its place in its
 * row, the name of a task's row, and an area's name in its group's heading,
 * which belongs to the group's first row, unless the group is drawn as that
 * row alone. And how the arrow keys go through
 * them: a row by time, with its name before its first mark and the area's
 * before that.
 */

import { cardOf, type TimelineCard } from './day-report-timeline-cards.ts';
import {
  type AreaMinutes,
  groupAreaOf,
  type MarkPlace,
  middleOf,
  walkOrderOf,
} from './day-report-timeline-layout.ts';
import {
  type DrawnGroup,
  type DrawnRow,
  isTaskRow,
} from './day-report-timeline-rows.ts';
import { areaCardOf, rowCardOf } from './day-report-timeline-totals.ts';

/** A mark by its place in its row, or the name of the row or of its area. */
export type Spot = number | 'row' | 'area';

export type SpotAt = { readonly row: number; readonly spot: Spot };

/** A drawn row with its spots in the order the arrow keys walk them. */
export type SpotRow = {
  readonly row: DrawnRow;
  readonly walk: ReadonlyArray<Spot>;
  /** The rows of the group the row is in. */
  readonly group: ReadonlyArray<DrawnRow>;
  /** Whether the group is drawn as the row alone, without a heading. */
  readonly lone: boolean;
};

export const spotRowsOf = (
  groups: ReadonlyArray<DrawnGroup>,
  areas: ReadonlyArray<string> | undefined,
): ReadonlyArray<SpotRow> =>
  groups.flatMap(({ rows, lone }) => {
    const headed = lone !== true && groupAreaOf(areas, rows) !== undefined;
    return rows.map((row, index) => ({
      row,
      walk: [
        ...(headed && index === 0 ? (['area'] as const) : []),
        ...(isTaskRow(row) ? (['row'] as const) : []),
        ...walkOrderOf(row.marks),
      ],
      group: rows,
      lone: lone === true,
    }));
  });

/** The card of a spot. An area's only row leaves out the user's time, because it is the area's. */
export const spotCardOf = (
  rows: ReadonlyArray<SpotRow>,
  { row: rowIndex, spot }: SpotAt,
  areas: ReadonlyArray<string> | undefined,
  areaMinutes: AreaMinutes | undefined,
): TimelineCard | undefined => {
  const at = rows[rowIndex];
  if (at === undefined) {
    return;
  }
  const { row, group, lone } = at;
  const inArea =
    row.area === undefined ? undefined : areaMinutes?.areas.get(row.area);
  if (spot === 'area') {
    return areaCardOf(row.area ?? '', group, inArea);
  }
  if (spot === 'row') {
    return rowCardOf(
      row,
      row.total?.minutes ?? (group.length === 1 ? inArea : undefined),
      areas,
      lone,
    );
  }
  const mark = row.marks[spot];
  return mark === undefined ? undefined : cardOf(mark, row, areas);
};

const nearestIn = (
  places: ReadonlyArray<MarkPlace>,
  middle: number,
): number | undefined => {
  let best: { index: number; distance: number } | undefined;
  places.forEach((place, index) => {
    const distance = Math.abs(middleOf(place) - middle);
    if (best === undefined || distance < best.distance) {
      best = { index, distance };
    }
  });
  return best?.index;
};

/** The rows' spots with the place of each mark, which the arrow keys move through. */
export type SpotMap = {
  readonly rows: ReadonlyArray<SpotRow>;
  readonly places: ReadonlyArray<ReadonlyArray<MarkPlace>>;
};

const rowsWithSpots = ({ rows }: SpotMap): ReadonlyArray<number> =>
  rows.flatMap(({ walk }, index) => (walk.length > 0 ? [index] : []));

export const firstSpotOf = (map: SpotMap): SpotAt | undefined => {
  const [row] = rowsWithSpots(map);
  const spot = row === undefined ? undefined : map.rows[row]?.walk[0];
  return row === undefined || spot === undefined ? undefined : { row, spot };
};

/**
 * The spot in the row above or below: from a name, that row's name, and from
 * a mark, the mark nearest in time, or the other where the row lacks it.
 */
const acrossRows = (map: SpotMap, from: SpotAt, down: boolean): SpotAt => {
  const candidates = rowsWithSpots(map);
  const row = candidates[candidates.indexOf(from.row) + (down ? 1 : -1)];
  if (row === undefined) {
    return from;
  }
  const named = map.rows[row]?.walk.includes('row') === true;
  const mark = nearestIn(
    map.places[row] ?? [],
    typeof from.spot === 'number'
      ? middleOf(map.places[from.row]?.[from.spot] ?? { left: 0 })
      : 0,
  );
  const spot =
    named && (typeof from.spot !== 'number' || mark === undefined)
      ? 'row'
      : mark;
  return spot === undefined ? from : { row, spot };
};

/** Where a key moves a reader from a spot, or nothing for a key that doesn't move. */
export const movedBy = (
  map: SpotMap,
  key: string,
  from: SpotAt,
): SpotAt | undefined => {
  const walk = map.rows[from.row]?.walk ?? [];
  const position = walk.indexOf(from.spot);
  const inRow = (spot: Spot | undefined) =>
    spot === undefined ? from : { row: from.row, spot };
  switch (key) {
    case 'ArrowRight':
      return inRow(walk[position + 1]);
    case 'ArrowLeft':
      return inRow(walk[position - 1]);
    case 'Home':
      return inRow(walk.find((spot) => typeof spot === 'number') ?? walk[0]);
    case 'End':
      return inRow(walk.at(-1));
    case 'ArrowDown':
    case 'ArrowUp':
      return acrossRows(map, from, key === 'ArrowDown');
    default:
      return;
  }
};
