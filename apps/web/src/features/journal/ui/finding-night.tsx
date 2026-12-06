/**
 * The evenings of a range as one long window: an axis of quarter hours, and
 * every closed day a small light standing in the quarter it was closed in.
 *
 * The glass is dark in both schemes, as every window's is, so the lights read
 * the same by day and by night. The picture is named as one image, and its
 * name says what a reader of the picture would take from it: the hours it
 * spans, the usual time and the busiest quarter.
 */

import type { LightCode, Picture } from '../findings/finding.ts';
import { clockLabel } from '../insights-clock.ts';

type Night = Extract<Picture, { readonly kind: 'night' }>;

const quarter = 15;
const quartersPerHour = 4;
/** Past this many quarters the axis names every second hour, to keep them apart. */
const crowded = 24;

const lightClass: Readonly<Record<LightCode, string>> = {
  n: 'bg-rating-none',
  l: 'bg-rating-low',
  m: 'bg-rating-middle',
  h: 'bg-rating-high',
};

const isLight = (code: string): code is LightCode => code in lightClass;

const nameOf = (night: Night): string => {
  const end = night.from + night.columns.length * quarter;
  const fullest = night.columns.reduce(
    (best, column, index) =>
      column.length > (night.columns[best]?.length ?? 0) ? index : best,
    0,
  );
  const busiest = night.from + fullest * quarter;
  return `Close times between ${clockLabel(night.from)} and ${clockLabel(end)}. The usual time is ${clockLabel(night.usual)}, and most days were closed between ${clockLabel(busiest)} and ${clockLabel(busiest + quarter)}.`;
};

const Stack = ({
  lights,
  usual,
}: {
  readonly lights: string;
  /** Set on the quarter the usual time falls in. */
  readonly usual: string | undefined;
}) => (
  <span
    className="relative flex flex-col-reverse gap-[2px]"
    data-finding-stack={true}
  >
    {Array.from(lights, (light, index) => (
      <span
        className={`h-[7px] ${lightClass[isLight(light) ? light : 'n']}`}
        // biome-ignore lint/suspicious/noArrayIndexKey: A light has no identity but its place in a stack that is drawn once and never reordered.
        key={index}
      />
    ))}
    {usual === undefined ? null : (
      <span className="absolute bottom-full left-0 mb-1 whitespace-nowrap border-on-pane-muted border-l pb-1 pl-1.5 text-on-pane text-xs tabular-nums">
        {`usual ${usual}`}
      </span>
    )}
  </span>
);

export const NightPicture = ({ picture }: { readonly picture: Night }) => {
  const count = picture.columns.length;
  const usualColumn = Math.min(
    count - 1,
    Math.max(0, Math.floor((picture.usual - picture.from) / quarter)),
  );
  const hourStep = count > crowded ? 2 * quartersPerHour : quartersPerHour;
  return (
    <div aria-label={nameOf(picture)} role="img">
      <div className="grid h-44 auto-cols-fr grid-flow-col items-end gap-px bg-pane px-2 sm:gap-[3px] sm:px-3">
        {picture.columns.map((lights, index) => (
          <Stack
            // biome-ignore lint/suspicious/noArrayIndexKey: A quarter of an hour is its place on the axis.
            key={index}
            lights={lights}
            usual={
              index === usualColumn ? clockLabel(picture.usual) : undefined
            }
          />
        ))}
      </div>
      <div className="h-[3px] bg-sill" />
      <div className="grid h-6 auto-cols-fr grid-flow-col gap-px px-2 text-ink-muted text-xs tabular-nums sm:gap-[3px] sm:px-3">
        {picture.columns.map((_, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: A quarter of an hour is its place on the axis.
          <span className="relative" key={index}>
            {index % hourStep === 0 ? (
              <span className="absolute top-1.5 left-0 whitespace-nowrap">
                {clockLabel(picture.from + index * quarter)}
              </span>
            ) : null}
          </span>
        ))}
      </div>
    </div>
  );
};
