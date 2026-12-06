import { createLink } from '@tanstack/react-router';
import type { ComponentProps } from 'react';

import { focusRingClass } from './design-classes.ts';

type NavigationAnchorProps = ComponentProps<'a'> & {
  /**
   * The place this link stands for is the one being shown, though the link
   * does not lead to this very page: the calendar while one of its days is
   * open. The link to the page itself is marked by the router.
   */
  readonly within?: boolean;
};

/**
 * A place in the bar at the top. The one being shown is set in the full ink
 * and a heavier weight, and a small lit window stands before it. The window
 * hangs in the gap between two places, so marking another place moves none
 * of them.
 */
export const NavigationLink = createLink(
  ({
    within = false,
    className = '',
    children,
    ...props
  }: NavigationAnchorProps) => {
    const page = props['aria-current'] === 'page';
    const selected = page || within;
    return (
      <a
        {...props}
        aria-current={page ? 'page' : within || undefined}
        className={[
          'relative inline-flex min-h-11 items-center text-[0.9375rem] transition-colors duration-150 ease-standard motion-reduce:transition-none',
          selected
            ? 'font-semibold text-ink'
            : 'font-medium text-ink-muted hover:text-ink',
          focusRingClass,
          className,
        ].join(' ')}
      >
        {selected ? (
          <span
            aria-hidden="true"
            className="absolute top-1/2 -left-[1.1875rem] h-[9px] w-[13px] -translate-y-1/2 border border-pane bg-rating-middle"
          />
        ) : null}
        {children}
      </a>
    );
  },
);
