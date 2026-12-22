/**
 * Which of the timeline's marks and names shows its card, and how a reader
 * picks one: by pointing at it, by tapping it, or with the arrow keys once the
 * drawing has focus. The names are those of tasks and areas, whose cards say
 * what each adds up to (`day-report-timeline-spots.ts`).
 *
 * A pointer shows the card of the mark nearest it, in a row of lanes, such
 * as a row of moments or a task's, the nearest in its lane, or of the moment
 * whose label it is on, and the card stays while the pointer moves onto it,
 * so it can be read and its words selected; it goes a moment after the
 * pointer leaves both. A tap shows a mark's card and a second tap, or one
 * anywhere else, hides it, and so does scrolling. A mouse press never keeps
 * a card: it stays only while the pointer does. From the
 * keyboard, which shows a card only on focus that `:focus-visible` matches,
 * Left and Right walk a row by time, with its name before its first mark, Up
 * and Down move to the nearest mark in the row above or below, or from a name
 * to its name, and Home and End go to a row's first and last mark; what a card says is also read out. Escape hides a card however it was shown
 * (WCAG 1.4.13).
 */

import {
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  type MarkPlace,
  nearestMarkOf,
  placeOf,
  type TimelineAxis,
} from '../day-report-timeline-layout.ts';
import {
  firstSpotOf,
  movedBy,
  type SpotAt,
  type SpotMap,
  type SpotRow,
} from '../day-report-timeline-spots.ts';
import { claimEscape } from './escape-claim.ts';

export type ActiveSpot = SpotAt & {
  readonly via: 'pointer' | 'touch' | 'keyboard';
};

/** How far from a mark, in CSS pixels, a pointer still finds it. */
const pointerReachPx = 10;
/** How long a card stays after the pointer leaves it and its mark. */
const hideDelayMs = 300;
const percent = 100;

const sameSpot = (a: SpotAt | undefined, b: SpotAt | undefined): boolean =>
  a?.row === b?.row && a?.spot === b?.spot;

/**
 * Hides a card a pointer or a tap showed when the reader taps elsewhere,
 * presses Escape or scrolls, without the pointer having to move.
 *
 * The listeners are in place by the time the card is drawn. React runs an
 * ordinary effect of a pointer's render only some time after it, and an Escape
 * pressed in between went to the day, which went back to its month.
 */
const useDismissal = (
  active: ActiveSpot | undefined,
  hide: () => void,
  inside: (target: Node | null) => boolean,
): void => {
  useLayoutEffect(() => {
    if (active === undefined || active.via === 'keyboard') {
      return;
    }
    const outside = (event: globalThis.PointerEvent): void => {
      if (!inside(event.target as Node | null)) {
        hide();
      }
    };
    const onEscape = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape') {
        claimEscape(event);
        hide();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', onEscape);
    document.addEventListener('scroll', hide, { capture: true, passive: true });
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', onEscape);
      document.removeEventListener('scroll', hide, { capture: true });
    };
  }, [active, hide, inside]);
};

/**
 * The moment whose label or tick a pointer is on, as `row:mark`. A tick is
 * found by itself, not by its nearness, because where more moments meet than
 * a row has lanes, a tick may be drawn on another in its lane.
 */
const pointedMomentOf = (target: Element): SpotAt | undefined => {
  const id =
    target.closest<HTMLElement>('[data-mark-label]')?.dataset.markLabel ??
    target.closest<HTMLElement>('[data-moment]')?.dataset.mark;
  const [row, mark] = (id ?? '').split(':').map(Number);
  return row === undefined ||
    mark === undefined ||
    !Number.isInteger(row) ||
    !Number.isInteger(mark)
    ? undefined
    : { row, spot: mark };
};

/** The name of a task or an area a pointer is on. */
const pointedNameOf = (target: Element): SpotAt | undefined => {
  const [row, spot] = (
    target.closest<HTMLElement>('[data-name]')?.dataset.mark ?? ''
  ).split(':');
  return spot === 'row' || spot === 'area'
    ? { row: Number(row), spot }
    : undefined;
};

/** The marks of the lane a pointer is in, or nothing outside one. */
const laneMarksOf = (target: Element): ReadonlyArray<number> | undefined => {
  const marks =
    target.closest<HTMLElement>('[data-lane-marks]')?.dataset.laneMarks;
  return marks
    ?.split(' ')
    .filter((mark) => mark !== '')
    .map(Number);
};

/**
 * The name, or the moment whose label or tick, a pointer is on, or else the
 * mark nearest the pointer on a track, if one is within its reach. In a row of lanes,
 * only the marks of the lane the pointer is in are near it.
 */
const spotAtPointerOf = (
  places: ReadonlyArray<ReadonlyArray<MarkPlace>>,
  event: PointerEvent,
): SpotAt | undefined => {
  const target = event.target as Element;
  const pointed = pointedNameOf(target) ?? pointedMomentOf(target);
  if (pointed !== undefined) {
    return pointed;
  }
  const track = target.closest<HTMLElement>('[data-track]');
  const row = Number(track?.dataset.track);
  const rect = track?.getBoundingClientRect();
  if (rect === undefined || rect.width === 0 || !Number.isInteger(row)) {
    return;
  }
  const rowPlaces = places[row] ?? [];
  const candidates = (
    laneMarksOf(target) ?? rowPlaces.map((_, index) => index)
  ).flatMap((candidate) => {
    const candidatePlace = rowPlaces[candidate];
    return candidatePlace === undefined
      ? []
      : [{ mark: candidate, place: candidatePlace }];
  });
  const at = ((event.clientX - rect.left) / rect.width) * percent;
  const nearest = nearestMarkOf(
    candidates.map(({ place }) => place),
    at,
    (pointerReachPx / rect.width) * percent,
  );
  const mark = nearest === undefined ? undefined : candidates[nearest]?.mark;
  return mark === undefined ? undefined : { row, spot: mark };
};

/** The spot whose card shows, and a card that goes a moment after the pointer leaves. */
const useShownSpot = () => {
  const [active, setActive] = useState<ActiveSpot>();
  const hideTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = useCallback((next: ActiveSpot | undefined) => {
    clearTimeout(hideTimerRef.current);
    setActive((current) =>
      sameSpot(current, next) && current?.via === next?.via ? current : next,
    );
  }, []);
  const hide = useCallback(() => setActive(undefined), []);
  const hideSoon = useCallback(() => {
    clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setActive(undefined), hideDelayMs);
  }, []);
  const keepCard = useCallback(() => clearTimeout(hideTimerRef.current), []);
  useEffect(() => () => clearTimeout(hideTimerRef.current), []);

  return { active, show, hide, hideSoon, keepCard };
};

export const useTimelineMarks = (
  rows: ReadonlyArray<SpotRow>,
  axis: TimelineAxis,
) => {
  const { active, show, hide, hideSoon, keepCard } = useShownSpot();
  const drawingRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const places = useMemo(
    () => rows.map(({ row }) => row.marks.map((mark) => placeOf(mark, axis))),
    [rows, axis],
  );
  const map: SpotMap = { rows, places };

  const inside = useCallback(
    (target: Node | null) =>
      drawingRef.current?.contains(target) === true ||
      cardRef.current?.contains(target) === true,
    [],
  );
  useDismissal(active, hide, inside);

  const onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') {
      return;
    }
    const found = spotAtPointerOf(places, event);
    if (found !== undefined) {
      show({ ...found, via: 'pointer' });
    } else if (active?.via === 'pointer') {
      hideSoon();
    }
  };

  const onPointerLeave = (): void => {
    if (active?.via === 'pointer') {
      hideSoon();
    }
  };

  const onPointerUp = (event: PointerEvent): void => {
    if (event.pointerType !== 'touch') {
      return;
    }
    const found = spotAtPointerOf(places, event);
    show(
      found === undefined || sameSpot(found, active)
        ? undefined
        : { ...found, via: 'touch' },
    );
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      // Escape closes a shown card and nothing else. With no card, it is the
      // day's, which goes back to its month.
      if (active !== undefined) {
        claimEscape(event);
        show(undefined);
      }
      return;
    }
    const from = active ?? firstSpotOf(map);
    const next = from === undefined ? undefined : movedBy(map, event.key, from);
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    show({ ...next, via: 'keyboard' });
  };

  const onFocus = (event: FocusEvent<HTMLElement>): void => {
    if (
      event.target === event.currentTarget &&
      active === undefined &&
      event.currentTarget.matches(':focus-visible')
    ) {
      const first = firstSpotOf(map);
      show(first === undefined ? undefined : { ...first, via: 'keyboard' });
    }
  };

  const onBlur = (): void => {
    if (active?.via === 'keyboard') {
      show(undefined);
    }
  };

  return {
    active,
    drawingRef,
    cardRef,
    drawingHandlers: {
      onBlur,
      onFocus,
      onKeyDown,
      onPointerLeave,
      onPointerMove,
      onPointerUp,
    },
    cardHandlers: { onPointerEnter: keepCard, onPointerLeave: hideSoon },
  };
};
