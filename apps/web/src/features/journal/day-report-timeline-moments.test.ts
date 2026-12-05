import { describe, expect, it } from 'bun:test';

import {
  labelPxOf,
  type MomentInput,
  type MomentPlace,
  momentLayoutOf,
  tickGapPx,
} from './day-report-timeline-moments.ts';

const moment = (mark: number, x: number, label: string): MomentInput => ({
  mark,
  x,
  label,
});

/** Where a placed moment's tick and label begin and end along the track. */
const extentOf = (input: MomentInput, place: MomentPlace) => {
  if (place.side === 'after') {
    return { from: input.x - 1, to: input.x + tickGapPx + place.room };
  }
  if (place.side === 'before') {
    return { from: input.x - tickGapPx - place.room, to: input.x + 1 };
  }
  return { from: input.x - 1, to: input.x + 1 };
};

type Piece = {
  readonly name: string;
  readonly lane: number;
  readonly label: boolean;
  readonly from: number;
  readonly to: number;
};

/** A placed moment's tick, and its label where it shows one. */
const piecesOf = (
  input: MomentInput,
  place: MomentPlace,
): ReadonlyArray<Piece> => {
  const tick = {
    name: `tick ${place.mark}`,
    lane: place.lane,
    label: false,
    from: input.x - 1,
    to: input.x + 1,
  };
  if (place.side === undefined) {
    return [tick];
  }
  const { from, to } = extentOf(input, place);
  const label =
    place.side === 'after'
      ? { from: input.x + tickGapPx, to }
      : { from, to: input.x - tickGapPx };
  return [
    tick,
    { name: `label ${place.mark}`, lane: place.lane, label: true, ...label },
  ];
};

/**
 * Every label that runs into another label or a tick in its lane. Ticks may
 * meet where more moments than lanes fall at one time.
 */
const collisionsOf = (
  inputs: ReadonlyArray<MomentInput>,
  places: ReadonlyArray<MomentPlace>,
): ReadonlyArray<string> => {
  const pieces = places.flatMap((place) => {
    const input = inputs.find((each) => each.mark === place.mark);
    if (input === undefined) {
      throw new Error(`No moment ${place.mark}`);
    }
    return piecesOf(input, place);
  });
  return pieces.flatMap((a, index) =>
    pieces
      .slice(index + 1)
      .filter(
        (b) =>
          (a.label || b.label) &&
          a.lane === b.lane &&
          a.from < b.to &&
          b.from < a.to,
      )
      .map((b) => `${a.name} and ${b.name} in lane ${a.lane}`),
  );
};

/** `count` moments spread over a track with a cluster in its middle, their labels up to about forty letters. */
const spreadMoments = (count: number, trackPx: number) =>
  Array.from({ length: count }, (_, index) =>
    moment(
      index,
      (((index * 7919) % 97) / 96) * trackPx,
      'A moment with a label of about forty letters'.slice(
        0,
        8 + ((index * 13) % 36),
      ),
    ),
  );

/** The moments whose label runs off either end of the track. */
const offTrackOf = (
  inputs: ReadonlyArray<MomentInput>,
  places: ReadonlyArray<MomentPlace>,
  trackPx: number,
): ReadonlyArray<number> =>
  places.flatMap((place) => {
    const input = inputs.find(({ mark }) => mark === place.mark);
    if (input === undefined || place.side === undefined) {
      return [];
    }
    const { from, to } = extentOf(input, place);
    return from < -1 || to > trackPx + 1 ? [place.mark] : [];
  });

describe('the moments of a row', () => {
  it('puts moments far apart in one lane, each label whole after its tick', () => {
    const inputs = [moment(0, 40, 'Up early'), moment(1, 400, 'PR landed')];
    expect(momentLayoutOf(inputs, 800)).toEqual({
      lanes: 1,
      places: [
        { mark: 0, lane: 0, side: 'after', room: labelPxOf('Up early') },
        { mark: 1, lane: 0, side: 'after', room: labelPxOf('PR landed') },
      ],
    });
  });

  it('puts a label before its tick where the row ends too soon for it', () => {
    const { places } = momentLayoutOf([moment(0, 780, 'Bed at last')], 800);
    expect(places).toEqual([
      { mark: 0, lane: 0, side: 'before', room: labelPxOf('Bed at last') },
    ]);
  });

  it('moves a moment whose tick a label covers to the next lane', () => {
    const { lanes, places } = momentLayoutOf(
      [moment(0, 100, 'A long first label'), moment(1, 130, 'Second')],
      800,
    );
    expect(lanes).toBe(2);
    expect(places.map(({ lane }) => lane)).toEqual([0, 1]);
  });

  it('gives places in the order of the marks, not of their times', () => {
    const { places } = momentLayoutOf(
      [moment(4, 500, 'Late'), moment(2, 100, 'Early')],
      800,
    );
    expect(places.map(({ mark }) => mark)).toEqual([4, 2]);
  });

  it('cuts a label short where no lane has room for all of it', () => {
    const label = 'A label far longer than the narrow track it sits on';
    const { places } = momentLayoutOf([moment(0, 10, label)], 160);
    expect(places).toEqual([
      { mark: 0, lane: 0, side: 'after', room: 160 - 10 - tickGapPx },
    ]);
  });

  it('cuts the label that keeps the most of itself where every lane covers a tick, and keeps the tick', () => {
    const inputs = [
      moment(0, 0, 'First of the busy morning'),
      moment(1, 10, 'Second of the busy morning'),
      moment(2, 20, 'Third of the busy morning'),
      moment(3, 120, 'Fourth'),
    ];
    const { lanes, places } = momentLayoutOf(inputs, 800);
    expect(lanes).toBe(3);
    expect(places.find(({ mark }) => mark === 3)).toMatchObject({ lane: 0 });
    expect(places.find(({ mark }) => mark === 0)?.room).toBeLessThan(
      labelPxOf('First of the busy morning'),
    );
    expect(collisionsOf(inputs, places)).toEqual([]);
  });

  it('leaves a label to its card where not even a few letters fit, and keeps its tick', () => {
    const inputs = [0, 6, 12, 18].map((x, index) =>
      moment(index, x, `Moment ${index}`),
    );
    const { places } = momentLayoutOf(inputs, 800);
    expect(places).toHaveLength(4);
    expect(places.some(({ side }) => side === undefined)).toBe(true);
    expect(collisionsOf(inputs, places)).toEqual([]);
  });

  it('keeps the labels clear of a crowd of moments more than its lanes hold', () => {
    const label = 'A fairly long label';
    const crowd = [100, 100, 100, 106, 120].map((x, index) =>
      moment(index, x, label),
    );
    const { lanes, places } = momentLayoutOf(crowd, 640);
    expect(lanes).toBe(3);
    expect(places).toHaveLength(5);
    expect(
      places.filter(({ side }) => side !== undefined).length,
    ).toBeGreaterThan(0);
    expect(collisionsOf(crowd, places)).toEqual([]);

    const atOnce = [0, 1, 2, 3, 4, 5].map((index) =>
      moment(index, 300, `${label} ${index}`),
    );
    const together = momentLayoutOf(atOnce, 640);
    expect(together.places).toHaveLength(6);
    expect(collisionsOf(atOnce, together.places)).toEqual([]);
  });

  it('never runs a label into another or over a tick, nor off the track, at the narrowest width', () => {
    for (const trackPx of [156, 220, 320, 640]) {
      for (const count of [1, 3, 6, 12, 20]) {
        const inputs = spreadMoments(count, trackPx);
        const { lanes, places } = momentLayoutOf(inputs, trackPx);
        expect(lanes).toBeLessThanOrEqual(3);
        expect(places).toHaveLength(count);
        expect(collisionsOf(inputs, places)).toEqual([]);
        expect(offTrackOf(inputs, places, trackPx)).toEqual([]);
      }
    }
  });
});
