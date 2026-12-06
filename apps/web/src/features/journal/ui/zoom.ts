/**
 * The move between the three distances a journal is seen from: a year's
 * street, a month's front and a day's room.
 *
 * Going nearer, the thing pressed grows into the page it leads to: a month of
 * the street into that month's front, a window of the front into that day's
 * room. Going back, the page shrinks into its place again. The browser does
 * the growing, as a view transition between two elements that carry the same
 * name on either side of the step, so each side gives its element one of the
 * classes below and starts the step with `zoomIn` or `zoomOut`. Only one
 * element on a page may carry a name at a time: the calendar gives it to the
 * window or month being entered or come back from, and to no other.
 *
 * A reader who asks the system for less motion gets no transition, as with
 * `page-turn.ts`.
 */

import type { MouseEvent } from 'react';

/** Names a day's room, and that day's window on the month's front. */
export const roomTransitionClass = '[view-transition-name:day-room]';

/** Names a month's front, and that month's block in the year's street. */
export const frontTransitionClass = '[view-transition-name:month-front]';

type Zoom = {
  readonly types: () => Array<string> | false;
};

const asksForLessMotion = (): boolean =>
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const zoom = (type: string): Zoom => ({
  types: () => (asksForLessMotion() ? false : [type]),
});

/** A step nearer: from the street to a front, or from a front into a room. */
export const zoomIn: Zoom = zoom('zoom-in');

/** A step back: from a room to its front, or from a front to the street. */
export const zoomOut: Zoom = zoom('zoom-out');

/**
 * Whether a click opens its link here, and not in another tab or window. Only
 * then is there a step to zoom through, so only then does the thing pressed
 * take its name.
 */
export const opensHere = (event: MouseEvent): boolean =>
  !event.defaultPrevented &&
  event.button === 0 &&
  !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
