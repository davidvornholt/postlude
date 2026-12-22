/**
 * The four places of the app, each a page of one kind. Today is the room of
 * the current journal day, and the calendar is every day seen from outside, a
 * month or a year of them. A place is marked only while its own page is
 * shown. The room of another day is none of the four: it is reached from the
 * week above a room or from the calendar, and the week marks it.
 *
 * While a room is open, the calendar opens on that day's month with the day's
 * window marked, so stepping back from a day leads to the same place whether
 * it is done here or with Escape, and the link names that key.
 */

import type { LinkProps } from '@tanstack/react-router';
import type { MouseEvent } from 'react';
import { NavigationLink } from '#/shared/ui/navigation-link.tsx';

const navItems = [
  { to: '/', label: 'Today' },
  { to: '/calendar', label: 'Calendar', preload: false },
  { to: '/insights', label: 'Insights', preload: false },
  { to: '/search', label: 'Search' },
] as const;

/** A day whose room is open: the month it stands in, and the day itself. */
export type OpenDay = { readonly month: string; readonly day: string };

type MainNavigationProps = {
  readonly insightsPending: boolean;
  readonly onOpenInsights: (
    event: MouseEvent<HTMLAnchorElement>,
  ) => Promise<void>;
  readonly onPrepareInsights: () => void;
  /** The day whose room is being shown, if one is. */
  readonly openDay: OpenDay | undefined;
  /** How the step back from a room to its month is shown. */
  readonly stepBack: LinkProps['viewTransition'];
};

type NavigationItemProps = MainNavigationProps & {
  readonly item: (typeof navItems)[number];
};

/** What the calendar's link adds while a room is open: the key and the zoom. */
const backToMonth = (stepBack: LinkProps['viewTransition']) => ({
  'aria-keyshortcuts': 'Escape',
  title: 'Back to the month (Esc)',
  viewTransition: stepBack,
});

const NavigationItem = ({
  insightsPending,
  item,
  onOpenInsights,
  onPrepareInsights,
  openDay,
  stepBack,
}: NavigationItemProps) => {
  if (item.to === '/calendar') {
    return (
      <li>
        <NavigationLink
          preload={item.preload}
          search={openDay}
          to={item.to}
          {...(openDay === undefined ? {} : backToMonth(stepBack))}
        >
          {item.label}
        </NavigationLink>
      </li>
    );
  }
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

export const MainNavigation = (props: MainNavigationProps) => (
  // The places wrap onto a second line on a phone rather than scroll sideways,
  // where the last of them would sit past the edge with nothing to say so.
  // The gap between two places is where the current one's window hangs.
  <nav aria-label="Main" className="max-w-full">
    <ul className="flex flex-wrap items-center gap-x-9 pl-5">
      {navItems.map((item) => (
        <NavigationItem key={item.to} {...props} item={item} />
      ))}
    </ul>
  </nav>
);
