/**
 * The ink a day's own words are set in: its date and what was written that
 * evening take the colour of the day's light, the energy it was rated at, so
 * the page of a drained day reads warmer and dimmer than that of a fresh one.
 * By day the light does not carry on paper, and all four are the ink.
 */

import type { WindowLight } from '../window-light.ts';

export const dayInkClass: Readonly<Record<WindowLight, string>> = {
  none: 'text-day-ink-none',
  low: 'text-day-ink-low',
  middle: 'text-day-ink-middle',
  high: 'text-day-ink-high',
};
