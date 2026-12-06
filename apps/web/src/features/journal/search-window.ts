import {
  type WindowDay,
  type WindowLook,
  windowLookOf,
} from './window-light.ts';

/**
 * The window of a day a search found. It is always lit, because a found day
 * is told from the others by its light. A day found through its report alone,
 * with nothing written and nothing rated, shows the grey of an unrated day at
 * its lowest.
 */
export const foundWindowLook = (
  day: WindowDay | undefined,
): Extract<WindowLook, { readonly state: 'lit' }> => {
  const look = day === undefined ? undefined : windowLookOf(day);
  return look?.state === 'lit'
    ? look
    : { state: 'lit', light: 'none', slats: 1 };
};
