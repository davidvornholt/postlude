/**
 * How the day report's timeline widens out of the text column, and back.
 *
 * The timeline's figure sits in a slot in the column, inside the report's
 * sunken panel, which `PanelRow` marks with `data-wide-panel`. Wide, the
 * panel's background reaches from the window's left edge to its right, less
 * the page's own margin at each side, and the figure reaches as far, less the
 * panel's padding, so the timeline stays on one surface with the report's
 * text. Both reach out wherever the column happens to be, so they may reach
 * further out on one side than on the other. Nothing else on the page moves,
 * since the slot and the panel's content keep their place. Their edges are set
 * on whole device pixels, measured again whenever the window, the page's
 * scrollbar or the column changes, and set straight on the panel as custom
 * properties, which the figure inherits, so they are right in the very frame
 * that needs them.
 *
 * Only a press moves the figure and the panel gradually, together, and with
 * reduced motion they move at once. Widening is there only on screens of Tailwind's `lg` and wider, where
 * the control shows: a narrower screen gives the column all the room there
 * is. The breakpoint is the stylesheet's alone, so the figure is wide or not
 * in the very frame the window crosses it.
 */

import { useLayoutEffect, useState } from 'react';

/** The room the wide panel leaves at each side, the page's own margin, in rem. */
const marginRem = 2;

/** A rem where the page doesn't say: the browser's own. */
const defaultRem = 16;

/** Where a wide box's edges go, as a shift from its place in the column and a width, in CSS pixels. */
export type WideSpan = { readonly shift: number; readonly width: number };

/**
 * A wide box's place, the panel's or the figure's: from the margin at the
 * window's left to the margin at its right, both on whole device pixels, but
 * never narrower than its place in the column nor to the right of it.
 */
export const wideSpanOf = ({
  left: boxLeft,
  width: boxWidth,
  window,
  margin,
  pixelRatio,
}: {
  /** Where the box is in the column, from the window's left. */
  readonly left: number;
  readonly width: number;
  /** The window's width less its scrollbar. */
  readonly window: number;
  readonly margin: number;
  readonly pixelRatio: number;
}): WideSpan => {
  const ratio = pixelRatio > 0 ? pixelRatio : 1;
  const snap = (px: number): number => Math.round(px * ratio) / ratio;
  const left = Math.min(snap(margin), boxLeft);
  const right = Math.max(snap(window - margin), boxLeft + boxWidth);
  return { shift: left - boxLeft, width: right - left };
};

const rootRem = (): number => {
  const rem = Number.parseFloat(
    getComputedStyle(document.documentElement).fontSize,
  );
  return Number.isFinite(rem) ? rem : defaultRem;
};

/** The report's panel around the slot, which widens with the figure. */
const panelOf = (slot: HTMLElement | null): HTMLElement | null =>
  slot?.closest<HTMLElement>('[data-wide-panel]') ?? null;

/**
 * Whether the figure is still moving after a press, held with the press it
 * belongs to. The panel learns it too, so it moves with the figure.
 */
const useMoving = (
  wide: boolean,
  slot: HTMLElement | null,
  figure: HTMLElement | null,
): boolean => {
  const [state, setState] = useState({ wide, moving: false });
  if (state.wide !== wide) {
    setState({ wide, moving: true });
  }
  const { moving } = state;
  // Before the effect below reads the animations, which brings the style up
  // to date: a panel told only after that would jump rather than move.
  useLayoutEffect(() => {
    panelOf(slot)?.toggleAttribute('data-timeline-moving', moving);
  }, [slot, moving]);
  useLayoutEffect(() => {
    if (!moving || figure === null) {
      return;
    }
    let current = true;
    const settle = () => {
      if (current) {
        setState((settling) =>
          settling.wide === wide ? { ...settling, moving: false } : settling,
        );
      }
    };
    // As in `collapsible.tsx`: reading the animations brings the style up to
    // date first, and with none running, as with reduced motion, it settles.
    Promise.all(figure.getAnimations().map(({ finished }) => finished)).then(
      settle,
      settle,
    );
    return () => {
      current = false;
    };
  }, [moving, wide, figure]);
  return moving;
};

export const useTimelineWidth = (
  wide: boolean,
): {
  readonly slotRef: (element: HTMLDivElement | null) => void;
  readonly figureRef: (element: HTMLElement | null) => void;
  /** The figure's classes for its width now. */
  readonly figureClass: string;
} => {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const [figure, setFigure] = useState<HTMLElement | null>(null);
  const moving = useMoving(wide, slot, figure);

  useLayoutEffect(() => {
    if (slot === null || figure === null) {
      return;
    }
    const panel = panelOf(slot);
    const measure = (): void => {
      const margin = marginRem * rootRem();
      const place = {
        window: document.documentElement.clientWidth,
        pixelRatio: globalThis.devicePixelRatio,
      };
      const set = (
        element: HTMLElement,
        name: string,
        box: DOMRect,
        boxMargin: number,
      ): void => {
        const { shift, width } = wideSpanOf({
          ...place,
          left: box.left,
          width: box.width,
          margin: boxMargin,
        });
        element.style.setProperty(`--${name}-shift`, `${shift}px`);
        element.style.setProperty(`--${name}-wide`, `${width}px`);
      };
      const padding =
        panel === null
          ? 0
          : Number.parseFloat(getComputedStyle(panel).paddingLeft) || 0;
      if (panel !== null) {
        set(panel, 'panel', panel.getBoundingClientRect(), margin);
      }
      set(
        panel ?? figure,
        'timeline',
        slot.getBoundingClientRect(),
        margin + padding,
      );
    };
    measure();
    // The root's box changes with the window and with the page's scrollbar,
    // which moves the column without resizing the window.
    const observer = new ResizeObserver(measure);
    observer.observe(slot);
    observer.observe(document.documentElement);
    globalThis.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      globalThis.removeEventListener('resize', measure);
    };
  }, [slot, figure]);

  return {
    slotRef: setSlot,
    figureRef: setFigure,
    figureClass: [
      'relative ml-0 w-full max-w-none',
      wide ? 'lg:ml-(--timeline-shift) lg:w-(--timeline-wide)' : '',
      moving
        ? 'motion-safe:transition-[margin-left,width] motion-safe:duration-300 motion-safe:ease-standard'
        : '',
    ].join(' '),
  };
};
