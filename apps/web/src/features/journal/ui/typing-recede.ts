/**
 * While the writer types, everything on the page but the writing recedes.
 *
 * Typing in a part marks it `data-typing="on"`, and `styles/day.css` then
 * hides whatever stands beside it or around it: the navigation, the week, the
 * other parts, and the part's own name and tools, and the count and save state
 * under the evening. Only the words stay. On a touch screen the tools stay
 * too, because there they are the only way to format, and using them is not
 * turning away from the writing.
 *
 * The page comes back when the writer turns to it: the pointer moves across
 * the screen, the hand scrolls away from the writing, Escape is pressed, or
 * focus leaves the field. A pointer that only twitches, like a mouse bumped
 * while typing or a palm that brushes a touchpad, leaves the page away, and so
 * does scrolling within the writing, which is rereading it. The page also
 * stays or comes back while a save has failed (`styles/day.css`), so the
 * failure and the way to try again are seen while the words are still being
 * written, from the morning too. A pause does not bring it back, so thinking
 * between two sentences happens in front of the words alone. While the page
 * fades back in the mark reads `ending`, which keeps the fade without hiding
 * anything.
 */

import { type RefObject, useEffect } from 'react';

const mark = 'data-typing';
/** As long as the fade back in `styles/day.css`, after which the mark goes. */
const fadeBackMs = 200;
/**
 * How far in CSS pixels the pointer has to get from where it rested for the
 * move to be the writer's own. A hand reaching for the page goes much
 * further, and a bump or a brushing palm stays within it.
 */
const reachPx = 24;
/**
 * How long after the last wheel turn or touch move a scroll is still the
 * hand's, which covers the glide a flick on a touch screen leaves behind.
 */
const glideMs = 1500;

type Listening = AddEventListenerOptions & { readonly signal: AbortSignal };

/** Calls `comeBack` once the pointer moves across the screen. */
const comeBackOnReach = (comeBack: () => void, listening: Listening) => {
  // A browser sends a move that covers no distance when the page scrolls
  // under a pointer at rest, as it does while the writing grows, so the
  // pointer rested where its first real move started.
  let rested: { readonly x: number; readonly y: number } | undefined;
  document.addEventListener(
    'mousemove',
    ({ clientX, clientY, movementX, movementY }) => {
      if (movementX === 0 && movementY === 0) {
        return;
      }
      rested ??= { x: clientX - movementX, y: clientY - movementY };
      if (Math.hypot(clientX - rested.x, clientY - rested.y) >= reachPx) {
        comeBack();
      }
    },
    listening,
  );
};

/** Calls `comeBack` once the hand scrolls the writing away from the middle of the screen. */
const comeBackOnScrollingAway = (
  writing: HTMLElement,
  comeBack: () => void,
  listening: Listening,
) => {
  // How far the writing lies above or below the middle of the screen.
  const awayFromMiddle = () => {
    const { top, bottom } = writing.getBoundingClientRect();
    const middle = globalThis.innerHeight / 2;
    return Math.max(0, top - middle, middle - bottom);
  };
  // The writing grows and scrolls the page by itself, so only a scroll the
  // hand just made counts, and only one that carries the writing further from
  // the middle than it has been since, where the rest of the page shows in its
  // place. Scrolling towards the writing, or within it, leaves the page away.
  // The browser may scroll before it reports the wheel turn that did it, so
  // the nearest is taken at each scroll rather than when the hand begins.
  let handAt = Number.NEGATIVE_INFINITY;
  let nearest = awayFromMiddle();
  const scrollingByHand = () => {
    handAt = performance.now();
  };
  for (const turn of ['wheel', 'touchmove'] as const) {
    document.addEventListener(turn, scrollingByHand, listening);
  }
  document.addEventListener(
    'scroll',
    () => {
      const away = awayFromMiddle();
      const byHand = performance.now() - handAt <= glideMs;
      if (byHand && away > nearest) {
        comeBack();
      }
      nearest = byHand ? Math.min(nearest, away) : away;
    },
    listening,
  );
};

/** Starts receding the page around `writing` as it is typed in. Returns the stop. */
export const recedeWhileTyping = (writing: HTMLElement): (() => void) => {
  let turning: AbortController | undefined;
  let fadingBack: ReturnType<typeof setTimeout> | undefined;

  const comeBack = () => {
    if (turning === undefined) {
      return;
    }
    turning.abort();
    turning = undefined;
    writing.setAttribute(mark, 'ending');
    fadingBack = setTimeout(() => writing.removeAttribute(mark), fadeBackMs);
  };

  const recede = ({ target: typedIn }: Event) => {
    // The field being typed in. Words typed into a dialog are not the day's.
    const field = document.activeElement;
    if (
      turning !== undefined ||
      field === null ||
      (typedIn instanceof Element && typedIn.closest('dialog') !== null)
    ) {
      return;
    }
    clearTimeout(fadingBack);
    writing.setAttribute(mark, 'on');
    turning = new AbortController();
    const listening = { capture: true, passive: true, signal: turning.signal };
    comeBackOnReach(comeBack, listening);
    const tools = writing
      .closest('section')
      ?.querySelector('[data-formatting-toolbar]');
    document.addEventListener(
      'pointerdown',
      ({ pointerType }) => {
        // A finger that touches down may be starting a swipe through the
        // writing, which the scroll judges, so a touch counts only when it
        // lifts again. A swipe never lifts: the browser cancels it once the
        // page moves.
        if (pointerType !== 'touch') {
          comeBack();
        }
      },
      listening,
    );
    document.addEventListener(
      'pointerup',
      ({ pointerType, target }) => {
        // A finger on a tool is formatting, and the tools never left.
        const formats =
          target instanceof Node && tools?.contains(target) === true;
        if (pointerType === 'touch' && !formats) {
          comeBack();
        }
      },
      listening,
    );
    comeBackOnScrollingAway(writing, comeBack, listening);
    document.addEventListener(
      'keydown',
      ({ key }) => {
        if (key === 'Escape') {
          comeBack();
        }
      },
      listening,
    );
    writing.addEventListener(
      'focusout',
      ({ relatedTarget }) => {
        // Focus that moves on, even to another field of the same part, has to
        // be seen where it lands.
        if (!(relatedTarget instanceof Node && field.contains(relatedTarget))) {
          comeBack();
        }
      },
      listening,
    );
  };

  writing.addEventListener('input', recede);
  return () => {
    writing.removeEventListener('input', recede);
    turning?.abort();
    clearTimeout(fadingBack);
    writing.removeAttribute(mark);
  };
};

/** Recedes the page around the part in `writing` while it is typed in. */
export const useRecedeWhileTyping = (
  writing: RefObject<HTMLElement | null>,
): void => {
  useEffect(
    () =>
      writing.current === null ? undefined : recedeWhileTyping(writing.current),
    [writing],
  );
};
