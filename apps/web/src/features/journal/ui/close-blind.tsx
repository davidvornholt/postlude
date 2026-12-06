/**
 * The blind that comes down over a day while it is being closed, and the cord
 * it hangs by.
 *
 * It is a blind of slats, seen first from inside the room: a rail runs down
 * the page with the slats stacked on it, each slat stays behind at its place,
 * and one after the other they turn shut. As the last of them close, the
 * picture turns into the same blind seen from outside, dark glass with the
 * day's light between the slats, which is the window this day now is on the
 * calendar. The light is the colour of the day's energy.
 *
 * The cord hangs at the room's right edge on a day that can still be closed,
 * and its knob comes down with the blind. Where the top of the room is out of
 * sight, the knob first comes into view from the top of the window.
 *
 * Everything here is a picture and hidden from assistive technology; the
 * control and its messages say what happens (`evening-flow.tsx`). It is drawn
 * by `use-close-hold.ts`, a frame at a time, and not at all for a reader who
 * asks for less motion.
 */

import { type Ref, useImperativeHandle, useRef } from 'react';

import { PageFrame } from '#/shared/ui/page-frame.tsx';
import type { WindowLight } from '../window-light.ts';
import type { BlindHandle } from './use-close-hold.ts';

/** A phone's blind has more and narrower slats, as its window is narrower. */
const phoneSlats = 10;
const wideSlats = 8;
const phoneWidth = 640;
const slatIndexes = Array.from({ length: phoneSlats }, (_, index) => index);

/**
 * A shut slat covers five sevenths of its pitch, and light shows through the
 * rest, as on a day's window (`day-window.tsx`).
 */
const slatParts = 5;
const pitchParts = 7;
const shutShare = slatParts / pitchParts;
/** A slat seen edge on, as it hangs before it turns, and the room between stacked slats. */
const thin = 5;
const stackGap = 5;
const railHeight = 12;
const railLead = 2;
const railOvershoot = 4;
/** The rail is down at this point of the hold; the rest is the slats turning. */
const lowered = 0.6;
/** A slat waits this long after the rail has passed it, then turns over this long. */
const turnDelay = 0.07;
const turnSpan = 0.3;
/** From here the blind is seen from outside, complete over this span. */
const outsideFrom = 0.72;
const outsideSpan = 0.26;
/** The cord is pulled to its full length by here, and fades over the span after. */
const pulled = 0.5;
const cordFadeFrom = 0.7;
const cordFadeSpan = 0.15;
/** The cord's line at rest, shorter on a phone, and the knob it ends in. */
const cordLinePhone = 12;
const cordLineWide = 28;
const cordKnob = 18;
const cordPull = 120;
const percent = 100;
const smoothTwo = 2;
const smoothThree = 3;

const clamp = (value: number): number => Math.min(1, Math.max(0, value));
const smooth = (t: number): number => t * t * (smoothThree - smoothTwo * t);

type BlindParts = {
  readonly root: HTMLElement;
  readonly glow: HTMLElement;
  readonly rail: HTMLElement;
  readonly slats: ReadonlyArray<HTMLElement>;
};

const drawBlind = (
  { root, glow, rail, slats }: BlindParts,
  progress: number,
): void => {
  const height = root.clientHeight;
  const count = root.clientWidth < phoneWidth ? phoneSlats : wideSlats;
  const pitch = height / count;
  const shut = pitch * shutShare;
  const travel = height + railHeight + railOvershoot;
  const railTop =
    -railHeight - railLead + Math.min(1, progress / lowered) * travel;
  const outside = clamp((progress - outsideFrom) / outsideSpan);
  root.style.setProperty('--blind-out', String(outside));
  glow.style.clipPath = `inset(0 0 ${(1 - outside) * percent}% 0)`;
  rail.style.transform = `translateY(${railTop}px)`;
  slats.forEach((slat, index) => {
    if (index >= count) {
      slat.style.transform = `translateY(${-thin}px)`;
      return;
    }
    // Where the slat hangs once the rail has left it behind, and where it
    // rides while it is still stacked on the rail.
    const hang = index * pitch + (shut - thin) / 2;
    const stacked = (count - index) * stackGap;
    const riding = railTop - stacked;
    let top = riding;
    let thickness = thin;
    if (riding >= hang) {
      const leftAt =
        (lowered * (hang + stacked + railHeight + railLead)) / travel;
      const turn = smooth(clamp((progress - leftAt - turnDelay) / turnSpan));
      thickness = thin + (shut - thin) * turn;
      top = index * pitch + (shut - thickness) / 2;
    }
    slat.style.transform = `translateY(${top}px)`;
    slat.style.height = `${thickness}px`;
  });
};

const drawCord = (
  cord: HTMLElement,
  progress: number,
  phone: boolean,
): void => {
  const line = cord.firstElementChild;
  if (!(line instanceof HTMLElement)) {
    return;
  }
  if (progress <= 0) {
    line.style.height = '';
    cord.style.opacity = '';
    return;
  }
  const rest = phone ? cordLinePhone : cordLineWide;
  // With the room's top out of sight, the knob starts just above the window.
  const hidden = Math.max(
    0,
    -(cord.getBoundingClientRect().top + rest + cordKnob),
  );
  const pull = Math.min(1, progress / pulled) * cordPull;
  line.style.height = `${rest + hidden + pull}px`;
  cord.style.opacity = String(
    1 - clamp((progress - cordFadeFrom) / cordFadeSpan),
  );
};

/** The day's light, seen between the slats from outside. */
const glowClass: Readonly<Record<WindowLight, string>> = {
  none: 'bg-rating-none',
  low: 'bg-rating-low',
  middle: 'bg-rating-middle',
  high: 'bg-rating-high',
};

/**
 * A slat or the rail: the colour of the sill from inside, turning to the dark
 * of the glass as the blind comes to be seen from outside.
 */
const slatColor =
  'bg-[color-mix(in_oklch,var(--color-pane)_calc(var(--blind-out)*100%),var(--color-sill))]';

export const CloseBlind = ({
  ref,
  active,
  cord,
  light,
}: {
  readonly ref: Ref<BlindHandle>;
  /** Whether a hold is under way; at rest the blind is out of sight. */
  readonly active: boolean;
  /** Whether the cord hangs, which it does on a day that can still be closed. */
  readonly cord: boolean;
  readonly light: WindowLight;
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLSpanElement>(null);
  const railRef = useRef<HTMLSpanElement>(null);
  const cordRef = useRef<HTMLSpanElement>(null);
  useImperativeHandle(
    ref,
    () => ({
      draw: (progress) => {
        const root = rootRef.current;
        const glow = glowRef.current;
        const rail = railRef.current;
        if (root !== null && glow !== null && rail !== null) {
          drawBlind(
            {
              glow,
              rail,
              root,
              slats: Array.from(
                root.querySelectorAll<HTMLElement>('[data-blind-slat]'),
              ),
            },
            progress,
          );
        }
        if (cordRef.current !== null && root !== null) {
          drawCord(cordRef.current, progress, root.clientWidth < phoneWidth);
        }
      },
    }),
    [],
  );
  return (
    <>
      {cord ? (
        <PageFrame
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-50"
        >
          <span className="relative block">
            <span
              className="absolute top-0 right-0 flex translate-x-1/2 flex-col items-center motion-reduce:hidden"
              ref={cordRef}
            >
              <span className="block h-3 w-0.5 bg-ink-muted sm:h-7" />
              <span className="block size-[18px] rounded-full bg-ink-muted" />
            </span>
          </span>
        </PageFrame>
      ) : null}
      <div
        aria-hidden="true"
        className={`fixed inset-0 z-40 overflow-hidden [--blind-out:0] motion-reduce:hidden ${active ? '' : 'invisible'}`}
        // Where the browser tests find the blind.
        data-close-blind=""
        ref={rootRef}
      >
        <span
          className={`absolute inset-0 [clip-path:inset(0_0_100%_0)] ${glowClass[light]}`}
          ref={glowRef}
        />
        {slatIndexes.map((index) => (
          <span
            className={`absolute inset-x-0 top-0 h-[5px] ${slatColor}`}
            data-blind-slat=""
            key={index}
          />
        ))}
        <span
          className={`absolute inset-x-0 top-0 h-3 ${slatColor}`}
          ref={railRef}
        />
      </div>
    </>
  );
};
