/**
 * The name of a stretch of time, a month or a year, with the steps to the
 * ones either side of it.
 *
 * The name stands alone at the frame's edge, and the arrows open the line
 * under it. A name changes its width with every step ("May 2026", "September
 * 2026"), and an arrow placed after it would move under the pointer of a
 * reader stepping through the months; on their own line, the arrows stay put.
 * A step that cannot be taken keeps its place, dimmed, so nothing shifts into
 * the gap it would leave.
 *
 * The rest of that line holds the way back to the present and whatever else
 * leads on from this stretch. It keeps its height when it is empty, so a step
 * away from the present adds the link without moving what is below.
 *
 * A name that may run onto a second line on a phone, such as a week across
 * two months, would still push the arrows down. Such a heading keeps room for
 * two lines there and sets the name at their foot, so the arrows stay put.
 */

import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { pageTitleClass } from '#/shared/ui/design-classes.ts';

export type StepDirection = -1 | 1;

type StepArrow = {
  readonly direction: StepDirection;
  /** Whether the step passes over several stretches, as a year of months. */
  readonly leap?: boolean;
};

export const StepGlyph = ({ direction, leap = false }: StepArrow) => {
  if (leap) {
    return direction < 0 ? <ChevronsLeft /> : <ChevronsRight />;
  }
  return direction < 0 ? <ChevronLeft /> : <ChevronRight />;
};

/**
 * An arrow with nowhere to go. It is the disabled-link pattern from the ARIA
 * practices: an anchor without a target, named and marked as unavailable, so a
 * screen reader finds the same steps a sighted reader sees. It takes no
 * focus, because there is nothing to press.
 */
export const UnavailableStep = ({
  label,
  ...arrow
}: StepArrow & { readonly label: string }) => (
  // eslint-disable-next-line jsx-a11y/anchor-is-valid -- The ARIA disabled-link pattern is an anchor without a target; a target would make it a step that can be taken.
  <a
    aria-disabled="true"
    aria-label={label}
    className="text-border-strong inline-flex size-11 items-center justify-center"
    // eslint-disable-next-line jsx-a11y/no-redundant-roles -- The ARIA disabled-link pattern is an anchor without a target; a target would make it a step that can be taken.
    role="link"
  >
    <StepGlyph {...arrow} />
  </a>
);

export const PeriodHeading = ({
  steps,
  line,
  longLine = false,
  twoLines = false,
  children,
}: {
  /** The steps, or nothing for a stretch that has no neighbours. */
  readonly steps: ReactNode;
  /** What follows the arrows under the name, such as the way back to the present. */
  readonly line: ReactNode;
  /** Gives that line a row of its own on a phone, where it is too long to stand beside the arrows. */
  readonly longLine?: boolean;
  /** Keeps room for a name of two lines on a phone. */
  readonly twoLines?: boolean;
  /** The name itself, which becomes the page's heading. */
  readonly children: ReactNode;
}) => {
  const stepped = steps !== undefined && steps !== null;
  return (
    <div>
      <h1
        className={[
          'text-balance text-ink',
          pageTitleClass,
          twoLines ? 'max-sm:grid max-sm:min-h-[2lh] max-sm:content-end' : '',
        ].join(' ')}
      >
        {children}
      </h1>
      {/* The arrows' glyphs, not their touch targets, line up with the name
          above, so the row is pulled left by the targets' inner margin. */}
      <div className="mt-1 flex min-h-11 flex-wrap items-center gap-x-4">
        {stepped ? <div className="-ml-3 flex">{steps}</div> : null}
        <div
          className={`text-ink-muted flex flex-wrap items-center gap-x-5 text-sm ${longLine ? 'max-sm:min-h-11 max-sm:basis-full' : ''}`}
        >
          {line}
        </div>
      </div>
    </div>
  );
};
