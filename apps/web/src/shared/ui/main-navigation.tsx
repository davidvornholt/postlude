/**
 * The four places of the app. Today is the room of the current journal day and
 * is marked only while that room is shown. The calendar is every day seen from
 * outside, a month or a year of them, so it is also the place a reader is in
 * while any other day's room is open: that room was entered from the calendar
 * and pulling back from it leads there.
 */

import { useRouterState } from '@tanstack/react-router';
import type { MouseEvent } from 'react';
import { NavigationLink } from '#/shared/ui/navigation-link.tsx';

const navItems = [
  { to: '/', label: 'Today' },
  { to: '/calendar', label: 'Calendar', preload: false },
  { to: '/insights', label: 'Insights', preload: false },
  { to: '/search', label: 'Search' },
] as const;

type MainNavigationProps = {
  readonly insightsPending: boolean;
  readonly onOpenInsights: (
    event: MouseEvent<HTMLAnchorElement>,
  ) => Promise<void>;
  readonly onPrepareInsights: () => void;
};

type NavigationItemProps = MainNavigationProps & {
  readonly item: (typeof navItems)[number];
  /** A day other than today is open. */
  readonly inAnotherDay: boolean;
};

const dayPathPrefix = '/day/';

const NavigationItem = ({
  inAnotherDay,
  insightsPending,
  item,
  onOpenInsights,
  onPrepareInsights,
}: NavigationItemProps) => {
  const insights = item.to === '/insights';
  return (
    <li className={insights ? 'relative' : undefined}>
      <NavigationLink
        activeOptions={{ exact: item.to === '/' }}
        aria-busy={insights && insightsPending ? true : undefined}
        onClick={insights ? onOpenInsights : undefined}
        onFocus={insights ? onPrepareInsights : undefined}
        onPointerEnter={insights ? onPrepareInsights : undefined}
        preload={'preload' in item ? item.preload : undefined}
        to={item.to}
        within={item.to === '/calendar' && inAnotherDay}
      >
        {item.label}
      </NavigationLink>
      {insights ? (
        <span
          aria-hidden="true"
          className={[
            'absolute top-1/2 left-full -translate-y-1/2 whitespace-nowrap',
            insightsPending ? 'visible' : 'invisible',
          ].join(' ')}
        >
          &nbsp;…
        </span>
      ) : null}
    </li>
  );
};

export const MainNavigation = ({
  insightsPending,
  onOpenInsights,
  onPrepareInsights,
}: MainNavigationProps) => {
  const inAnotherDay = useRouterState({
    select: (state) => state.location.pathname.startsWith(dayPathPrefix),
  });
  return (
    // The places wrap onto a second line on a phone rather than scroll sideways,
    // where the last of them would sit past the edge with nothing to say so.
    // The gap between two places is where the current one's window hangs.
    <nav aria-label="Main" className="max-w-full">
      <ul className="flex flex-wrap items-center gap-x-7 pl-5">
        {navItems.map((item) => (
          <NavigationItem
            inAnotherDay={inAnotherDay}
            insightsPending={insightsPending}
            item={item}
            key={item.to}
            onOpenInsights={onOpenInsights}
            onPrepareInsights={onPrepareInsights}
          />
        ))}
      </ul>
    </nav>
  );
};
