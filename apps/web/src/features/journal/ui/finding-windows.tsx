/**
 * Groups of days side by side, one small window a day: the picture most
 * findings draw.
 *
 * A window is dark glass with a light that stands as high as the value the
 * picture shows and takes its colour from the energy the day was rated at.
 * The windows are elements rather than a drawing, so they wrap onto further
 * lines on a narrow page and stay sharp at every size, and a row with many
 * days draws them smaller rather than scrolling.
 *
 * The windows are a picture. The label, the count and the figure beside each
 * row say what it shows, so the windows are hidden from assistive technology.
 */

import type { LightCode, WindowRow } from '../findings/finding.ts';

/** The light's colour, set as the text colour so the light can draw in it. */
const lightTextClass: Readonly<Record<LightCode, string>> = {
  n: 'text-rating-none',
  l: 'text-rating-low',
  m: 'text-rating-middle',
  h: 'text-rating-high',
};

/*
 * How high the light stands, by the character a row's `fills` holds for the
 * day. Each class is written out in full so the stylesheet generator can find
 * it. A window at 0 has no light.
 */
const fillClass: Readonly<Record<string, string>> = {
  '1': 'bg-[linear-gradient(to_top,currentColor_10%,transparent_10%)]',
  '2': 'bg-[linear-gradient(to_top,currentColor_20%,transparent_20%)]',
  '3': 'bg-[linear-gradient(to_top,currentColor_30%,transparent_30%)]',
  '4': 'bg-[linear-gradient(to_top,currentColor_40%,transparent_40%)]',
  '5': 'bg-[linear-gradient(to_top,currentColor_50%,transparent_50%)]',
  '6': 'bg-[linear-gradient(to_top,currentColor_60%,transparent_60%)]',
  '7': 'bg-[linear-gradient(to_top,currentColor_70%,transparent_70%)]',
  '8': 'bg-[linear-gradient(to_top,currentColor_80%,transparent_80%)]',
  '9': 'bg-[linear-gradient(to_top,currentColor_90%,transparent_90%)]',
  a: 'bg-[linear-gradient(to_top,currentColor_100%,transparent_100%)]',
};

/*
 * Every row of a picture draws its windows at one size, the size its longest
 * row needs to stay within a few lines of a narrow column, so two rows
 * compare by their length. The light's height is a multiple of ten pixels,
 * so each of its ten steps is a whole number of pixels.
 *
 * The light never fills the glass. A frame of glass stays around it, drawn as
 * a border in the glass's own colour, so a fully lit window is still a
 * window on the pale wall of the light scheme. The narrowest windows stand
 * glass to glass, with one line of it between two lights.
 */
const sizes = [
  {
    upTo: 93,
    window: 'h-[20px] w-[7px] border-x border-t-2',
    gap: 'gap-x-[2px] gap-y-[5px]',
  },
  {
    upTo: 153,
    window: 'h-[20px] w-[3px] border-x border-t-2',
    gap: 'gap-x-[2px] gap-y-[5px]',
  },
  {
    upTo: 450,
    window: 'h-[20px] w-[3px] border-t-2 border-l',
    gap: 'gap-y-[5px]',
  },
  {
    upTo: Number.POSITIVE_INFINITY,
    window: 'h-[10px] w-[3px] border-t-2 border-l',
    gap: 'gap-y-[4px]',
  },
] as const;

const sizeFor = (rows: ReadonlyArray<WindowRow>) => {
  const longest = Math.max(0, ...rows.map((row) => row.lights.length));
  return sizes.find((size) => longest <= size.upTo) ?? sizes[0];
};

const isLight = (code: string): code is LightCode => code in lightTextClass;

const Windows = ({
  row,
  size,
}: {
  readonly row: WindowRow;
  readonly size: (typeof sizes)[number];
}) => (
  <div
    aria-hidden="true"
    className={`mt-2 flex flex-wrap border-sill border-b-[3px] ${size.gap}`}
  >
    {Array.from(row.lights, (light, index) => (
      <span
        data-finding-light={true}
        className={[
          'box-content border-pane bg-bottom bg-pane bg-no-repeat',
          size.window,
          lightTextClass[isLight(light) ? light : 'n'],
          fillClass[row.fills[index] ?? '0'] ?? '',
        ].join(' ')}
        // biome-ignore lint/suspicious/noArrayIndexKey: A window has no identity but its place in a row that is drawn once and never reordered.
        key={index}
      />
    ))}
  </div>
);

export const WindowRows = ({
  rows,
  written = false,
}: {
  readonly rows: ReadonlyArray<WindowRow>;
  /** The rows are labelled with words from the journal. */
  readonly written?: boolean;
}) => {
  const size = sizeFor(rows);
  return (
    <ul className="grid gap-5">
      {rows.map((row) => (
        <li key={row.label}>
          <p className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
            <span>
              {written ? (
                <span className="font-serif text-ink text-lg" lang="de">
                  {row.label}
                </span>
              ) : (
                <span className="font-medium text-ink">{row.label}</span>
              )}{' '}
              <span className="text-ink-muted text-xs tabular-nums">
                {row.count}
              </span>
            </span>
            <span className="font-medium text-ink tabular-nums">
              {row.value}
            </span>
          </p>
          <Windows row={row} size={size} />
        </li>
      ))}
    </ul>
  );
};
