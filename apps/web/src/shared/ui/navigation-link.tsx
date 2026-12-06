import { createLink } from '@tanstack/react-router';
import type { ComponentProps } from 'react';

import { focusRingClass } from './design-classes.ts';

/**
 * A place in the bar at the top. The one being shown is set in the full ink
 * and a heavier weight, and a small lit window stands before it. The window
 * hangs in the gap between two places, so marking another place moves none
 * of them. Only the router marks a place, on the link that leads to the page
 * being shown, so a place is never marked over a page of another kind.
 */
export const NavigationLink = createLink(
  ({ className = '', children, ...props }: ComponentProps<'a'>) => {
    const selected = props['aria-current'] === 'page';
    return (
      <a
        {...props}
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
