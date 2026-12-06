/**
 * The wordmark that links home. It is a way back, not a position in the nav,
 * so it goes through `UnmarkedLink` and never announces itself as the current
 * page.
 */

import { focusRingClass } from '#/shared/ui/design-classes.ts';
import { UnmarkedLink } from '#/shared/ui/unmarked-link.tsx';

export const BrandLink = () => (
  <UnmarkedLink
    activeProps={{ className: '' }}
    className={`inline-flex min-h-11 items-center font-semibold text-[0.9375rem] text-ink ${focusRingClass}`}
    to="/"
  >
    Postlude
  </UnmarkedLink>
);
