/**
 * A day drawn as a window, the mark every view of the journal shares.
 *
 * `DayWindow` is the window of a house front: dark glass on a sill, lit from
 * the sill upward in thin slats, one for every stretch of writing
 * (`window-light.ts`). `MiniWindow` is the same window small, where slats
 * would no longer be seen: its light is one block that stands as high as the
 * value it shows, so a row of them reads as a picture of many days.
 *
 * Both are pictures. Whatever stands beside them, a date, a label or a link's
 * name, says what they show, so they are hidden from assistive technology.
 */

import { type WindowLight, windowSlats } from '../window-light.ts';

/** The light's colour, set as the text colour so the slats can draw in it. */
const lightClass: Readonly<Record<WindowLight, string>> = {
  none: 'text-rating-none',
  low: 'text-rating-low',
  middle: 'text-rating-middle',
  high: 'text-rating-high',
};

/*
 * A window is as high as its slats times their pitch, in whole pixels, so
 * every slat is drawn sharp: 7px a slat on a large window and 4px on a small
 * one. A fluid window is small on a phone, where seven share the width, and
 * large from a tablet up. A front window is the tallest, 9px a slat, for the
 * month's front, where the windows are the page. Each class is written out in
 * full so the stylesheet generator can find it.
 */
const largeSlats =
  'bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_5px,currentColor_5px,currentColor_7px)]';
const smallSlats =
  'bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_3px,currentColor_3px,currentColor_4px)]';
const frontSlats =
  'bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_6px,currentColor_6px,currentColor_9px)]';
const largeSlatsFromTablet =
  'sm:bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_5px,currentColor_5px,currentColor_7px)]';

type SlatCount = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

const largeLight: Readonly<Record<SlatCount, string>> = {
  1: 'h-[7px]',
  2: 'h-[14px]',
  3: 'h-[21px]',
  4: 'h-[28px]',
  5: 'h-[35px]',
  6: 'h-[42px]',
  7: 'h-[49px]',
  8: 'h-[56px]',
};

const smallLight: Readonly<Record<SlatCount, string>> = {
  1: 'h-[4px]',
  2: 'h-[8px]',
  3: 'h-[12px]',
  4: 'h-[16px]',
  5: 'h-[20px]',
  6: 'h-[24px]',
  7: 'h-[28px]',
  8: 'h-[32px]',
};

const frontLight: Readonly<Record<SlatCount, string>> = {
  1: 'h-[9px]',
  2: 'h-[18px]',
  3: 'h-[27px]',
  4: 'h-[36px]',
  5: 'h-[45px]',
  6: 'h-[54px]',
  7: 'h-[63px]',
  8: 'h-[72px]',
};

const largeLightFromTablet: Readonly<Record<SlatCount, string>> = {
  1: 'sm:h-[7px]',
  2: 'sm:h-[14px]',
  3: 'sm:h-[21px]',
  4: 'sm:h-[28px]',
  5: 'sm:h-[35px]',
  6: 'sm:h-[42px]',
  7: 'sm:h-[49px]',
  8: 'sm:h-[56px]',
};

const sizes = {
  large: {
    box: 'h-[56px]',
    light: (slats: SlatCount) => `${largeLight[slats]} ${largeSlats}`,
  },
  small: {
    box: 'h-[32px]',
    light: (slats: SlatCount) => `${smallLight[slats]} ${smallSlats}`,
  },
  fluid: {
    box: 'h-[32px] sm:h-[56px]',
    light: (slats: SlatCount) =>
      `${smallLight[slats]} ${smallSlats} ${largeLightFromTablet[slats]} ${largeSlatsFromTablet}`,
  },
  front: {
    box: 'h-[72px]',
    light: (slats: SlatCount) => `${frontLight[slats]} ${frontSlats}`,
  },
} as const;

export type DayWindowSize = keyof typeof sizes;

type DayWindowProps = {
  /**
   * `lit` holds writing or a rating, `empty` has begun and holds neither,
   * `open` is the day being written, seen into, and `future` has not begun.
   */
  readonly state: 'lit' | 'empty' | 'open' | 'future';
  /** The light's colour. Only a lit window shows it. */
  readonly light?: WindowLight;
  /** How many slats are lit, from one to `windowSlats`. */
  readonly slats?: number;
  readonly size?: DayWindowSize;
  /** Sets the width; the height follows from the size. */
  readonly className?: string;
};

const glass: Readonly<Record<DayWindowProps['state'], string>> = {
  lit: 'bg-pane',
  empty: 'bg-pane-empty',
  open: 'border border-sill bg-room',
  future: 'border border-sill',
};

/** The lines of a page being written, seen through its window. */
const OpenPage = () => (
  <span className="absolute inset-x-[14%] top-[18%] flex flex-col gap-[3px] text-ink-muted">
    <span className="h-px w-full bg-current" />
    <span className="h-px w-[92%] bg-current" />
    <span className="h-px w-[52%] bg-current" />
  </span>
);

const slatCountOf = (slats: number): SlatCount =>
  Math.min(windowSlats, Math.max(1, Math.round(slats))) as SlatCount;

export const DayWindow = ({
  state,
  light = 'none',
  slats = 1,
  size = 'large',
  className = 'w-full',
}: DayWindowProps) => {
  const { box, light: lightSize } = sizes[size];
  return (
    <span
      aria-hidden="true"
      className={`relative block ${box} ${glass[state]} ${className}`}
    >
      {state === 'lit' ? (
        <span
          className={`absolute inset-x-0 bottom-0 ${lightClass[light]} ${lightSize(slatCountOf(slats))}`}
        />
      ) : null}
      {state === 'open' ? <OpenPage /> : null}
      {state === 'future' ? null : (
        <span className="absolute -inset-x-1 top-full h-[3px] bg-sill" />
      )}
    </span>
  );
};

const percent = 100;

type MiniWindowProps = {
  /** `lit` shows its light, `empty` is dark glass, `future` is an outline. */
  readonly state?: 'lit' | 'empty' | 'future';
  readonly light?: WindowLight;
  /** How high the light stands, from 0 to 1. */
  readonly fill?: number;
  /** Sets the size. */
  readonly className?: string;
};

export const MiniWindow = ({
  state = 'lit',
  light = 'none',
  fill = 1,
  className = 'h-3.5 w-[22px]',
}: MiniWindowProps) => {
  if (state === 'future') {
    return (
      <span
        aria-hidden="true"
        className={`inline-block shrink-0 border border-sill ${className}`}
      />
    );
  }
  if (state === 'empty') {
    return (
      <span
        aria-hidden="true"
        className={`inline-block shrink-0 bg-pane-empty ${className}`}
      />
    );
  }
  const height = `${Math.round(Math.min(1, Math.max(0, fill)) * percent)}%`;
  return (
    <span
      aria-hidden="true"
      className={`relative inline-block shrink-0 bg-pane ${lightClass[light]} ${className}`}
    >
      <span
        className="absolute inset-x-0 bottom-0 bg-current"
        // biome-ignore lint/nursery/noInlineStyles: How high the light stands is the value the window shows, known only at run time.
        style={{ height }}
      />
    </span>
  );
};
