/**
 * Where a row's moments and their labels go. A moment is a tick at its time
 * with its label beside it, after the tick or, where the row ends too soon,
 * before it. Ticks and labels are stacked in up to three lanes, one under
 * another, so no label runs into another or over a tick.
 *
 * The moments are placed in time order, each in the first lane with room for
 * all of its label. Where no lane has, the label is cut short in the lane
 * with the most room, and left to the moment's card where even a few letters
 * don't fit; the tick always stays. A tick that every lane's label already
 * covers cuts the label short that keeps the most of itself, to make room,
 * or where none can be cut far enough, leaves to its card the label of the
 * lane whose last tick lies furthest back. Where more moments than lanes
 * fall at one time, their ticks may meet, but never a label.
 *
 * Labels are measured by their length in letters rather than in the browser,
 * so the server lays them out as the browser does. The estimate is a little
 * wide, and a label that comes out wider than it is cut short at its room.
 */

/** How tall a lane is: as tall as a row of the timeline. */
export const momentLanePx = 18;
const mostLanes = 3;
/** About as wide as a letter of a label in the 11px sans, a little over. */
const letterPx = 6.2;
/** From a tick to its label. */
export const tickGapPx = 4;
/** Half a tick, and the least room between a label and the next tick. */
const tickPx = 1;
const labelGapPx = 8;
/** The room a label needs to say a few letters before its ellipsis. */
const shortestLabelPx = 36;

export type MomentInput = {
  /** The moment's index among the row's marks. */
  readonly mark: number;
  /** Its place along the track, in pixels. */
  readonly x: number;
  readonly label: string;
};

export type MomentPlace = {
  readonly mark: number;
  readonly lane: number;
  /** Where its label is, or nothing for a label only its card shows. */
  readonly side?: 'after' | 'before';
  /** The most room its label may take, in pixels. */
  readonly room: number;
};

export type MomentLayout = {
  readonly lanes: number;
  readonly places: ReadonlyArray<MomentPlace>;
};

export const labelPxOf = (label: string): number =>
  Math.ceil(label.length * letterPx);

type Placed = MomentPlace & { readonly x: number };

/** Where a placed moment's tick and label end along the track. */
const endOf = ({ x, side, room }: Placed): number =>
  side === 'after' ? x + tickGapPx + room : x + tickPx;

type Option = { readonly side: 'after' | 'before'; readonly room: number };

/**
 * The room for a moment's label after its tick, up to the track's end, and
 * before it, back to the last mark of its lane.
 */
const optionsIn = (
  last: Placed | undefined,
  x: number,
  trackPx: number,
): ReadonlyArray<Option> => [
  { side: 'after', room: trackPx - x - tickGapPx },
  {
    side: 'before',
    room: x - tickGapPx - (last === undefined ? 0 : endOf(last) + labelGapPx),
  },
];

/** Whether a lane has room for a tick at `x` after its last mark. */
const clears = (last: Placed | undefined, x: number): boolean =>
  last === undefined || endOf(last) + labelGapPx <= x - tickPx;

/**
 * Makes room for a tick at `x` where no lane has it, in the lane whose last
 * label, cut short, clears the tick and keeps the most of itself, or else in
 * the lane whose last tick lies furthest back, whose label it leaves to its
 * card. A label left without the room for a few letters is dropped. Only a
 * lane's last mark can reach past its tick, so the lane is then clear of
 * labels from `x` on.
 */
const makeRoom = (
  lasts: ReadonlyArray<Placed>,
  x: number,
): { readonly lane: number; readonly cut: Placed } | undefined => {
  const [best] = lasts
    .map((last, lane) => ({
      lane,
      last,
      clears: last.x + tickPx + labelGapPx <= x - tickPx,
      room: x - tickPx - labelGapPx - last.x - tickGapPx,
    }))
    .sort(
      (a, b) =>
        Number(b.clears) - Number(a.clears) ||
        b.room - a.room ||
        a.lane - b.lane,
    );
  if (best === undefined) {
    return;
  }
  const { side: _dropped, ...tickOnly } = best.last;
  if (best.last.side !== 'after') {
    return { lane: best.lane, cut: best.last };
  }
  return {
    lane: best.lane,
    cut:
      best.clears && best.room >= shortestLabelPx
        ? { ...best.last, room: best.room }
        : { ...tickOnly, room: 0 },
  };
};

/** The lane and side that hold a whole label, else the roomiest that holds a few letters. */
const bestOption = (
  lanes: ReadonlyArray<number>,
  lasts: ReadonlyArray<Placed>,
  moment: MomentInput,
  trackPx: number,
): { readonly lane: number; readonly option: Option } | undefined => {
  const width = labelPxOf(moment.label);
  const options = lanes.flatMap((lane) =>
    optionsIn(lasts[lane], moment.x, trackPx).map((option) => ({
      lane,
      option,
    })),
  );
  const [roomiest] = [...options].sort(
    (a, b) => b.option.room - a.option.room || a.lane - b.lane,
  );
  return (
    options.find(({ option }) => option.room >= width) ??
    (roomiest !== undefined && roomiest.option.room >= shortestLabelPx
      ? roomiest
      : undefined)
  );
};

export const momentLayoutOf = (
  moments: ReadonlyArray<MomentInput>,
  trackPx: number,
): MomentLayout => {
  const placed = new Map<number, Placed>();
  const lasts: Array<Placed> = [];
  const put = (at: Placed) => {
    placed.set(at.mark, at);
    lasts[at.lane] = at;
  };

  const inTimeOrder = [...moments].sort((a, b) => a.x - b.x || a.mark - b.mark);
  for (const moment of inTimeOrder) {
    const lanes = Array.from(
      { length: Math.min(mostLanes, lasts.length + 1) },
      (_, lane) => lane,
    );
    let open = lanes.filter((lane) => clears(lasts[lane], moment.x));
    if (open.length === 0) {
      const freed = makeRoom(lasts, moment.x);
      if (freed !== undefined) {
        put(freed.cut);
        open = [freed.lane];
      }
    }
    const best = bestOption(open, lasts, moment, trackPx);
    const { mark, x } = moment;
    put(
      best === undefined
        ? { mark, x, lane: open[0] ?? 0, room: 0 }
        : {
            mark,
            x,
            lane: best.lane,
            side: best.option.side,
            room: Math.min(labelPxOf(moment.label), best.option.room),
          },
    );
  }

  return {
    lanes: Math.max(1, lasts.length),
    places: moments.flatMap((moment) => {
      const at = placed.get(moment.mark);
      if (at === undefined) {
        return [];
      }
      const { x: _x, ...place } = at;
      return [place];
    }),
  };
};
