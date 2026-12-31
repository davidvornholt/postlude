import { useMutation } from '@tanstack/react-query';
import {
  createFileRoute,
  Outlet,
  redirect,
  useRouter,
  useRouterState,
} from '@tanstack/react-router';
import {
  type MouseEvent,
  type RefObject,
  useId,
  useRef,
  useState,
} from 'react';
import { navigateAfterAutosavesSettle } from '#/features/journal/browser-autosaves.ts';
import {
  discardPreparedInsightsNavigation,
  preloadInsightsNavigation,
  prepareInsightsNavigation,
} from '#/features/journal/browser-insights-navigation.ts';
import { journalMonthOf } from '#/features/journal/calendar.ts';
import {
  isJournalDate,
  type JournalDate,
} from '#/features/journal/journal-day.ts';
import { forgetSearchAtSignOut } from '#/features/journal/search-memory.ts';
import { dayOfPath } from '#/features/journal/sign-in-return.ts';
import { InsightsNavigationFailure } from '#/features/journal/ui/insights-navigation-failure.tsx';
import { zoomOut } from '#/features/journal/ui/zoom.ts';
import { authClient } from '#/shared/auth/auth-client.ts';
import { rejectAuthError } from '#/shared/auth/auth-response.ts';
import { hasAuthorizedSessionFn } from '#/shared/auth/session-fn.ts';
import { Button } from '#/shared/ui/action.tsx';
import { BrandLink } from '#/shared/ui/brand-link.tsx';
import { MainNavigation, type OpenDay } from '#/shared/ui/main-navigation.tsx';
import { PageFrame } from '#/shared/ui/page-frame.tsx';
import { InsideMainLandmark } from '#/shared/ui/router-fallbacks.tsx';

// `focus`, not `focus-visible`: the link is only reachable by keyboard, so it
// has to appear the moment it takes focus. It is also the one thing on the page
// that genuinely floats, and the design casts no shadows, so a solid ground and
// a full rule are what lift it off the text underneath.
const skipLinkClass =
  'sr-only text-ink text-sm focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-10 focus:border focus:border-ink focus:bg-background focus:px-4 focus:py-2 focus:outline-2 focus:outline-offset-2 focus:outline-ink';

/**
 * The date in what the page's route loaded, if it loaded a day. Only the two
 * routes that show a room load an entry, so this is how the bar knows a room
 * is open, and which one, without asking which day today is.
 */
const loadedDay = (loaderData: unknown): JournalDate | undefined => {
  if (typeof loaderData !== 'object' || loaderData === null) {
    return;
  }
  const entry: unknown = Reflect.get(loaderData, 'entry');
  if (typeof entry !== 'object' || entry === null) {
    return;
  }
  const date: unknown = Reflect.get(entry, 'date');
  return typeof date === 'string' && isJournalDate(date) ? date : undefined;
};

/** The day whose room is being shown: today's at `/`, or another day's. */
const useOpenDay = (): OpenDay | undefined => {
  const day = useRouterState({
    select: (state) => loadedDay(state.matches.at(-1)?.loaderData),
  });
  return day === undefined ? undefined : { month: journalMonthOf(day), day };
};

const AppShell = () => {
  const mainId = useId();
  const router = useRouter();
  const openDay = useOpenDay();
  const [blockedInsightsDay, setBlockedInsightsDay] = useState<
    JournalDate | undefined
  >();
  const [insightsNavigationPending, setInsightsNavigationPending] =
    useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const insightsNavigationStartedRef: RefObject<boolean> = useRef(false);
  // A ref rather than `isPending`: mutation state lands in a later render, so
  // two activations inside one React batch would both read "not pending" and
  // fire the request twice. Flipping a ref before the call closes that window.
  const signOutStartedRef: RefObject<boolean> = useRef(false);
  const signOutMutation = useMutation({
    mutationFn: () => authClient.signOut().then(rejectAuthError),
    onSuccess: () => {
      // The last search answer holds lines of the journal, and this step to
      // the sign-in page does not reload the script that remembers it.
      forgetSearchAtSignOut();
      return router.navigate({ to: '/login' });
    },
    onSettled: () => {
      signOutStartedRef.current = false;
    },
  });
  const startSignOut = () => {
    if (signOutStartedRef.current) {
      return;
    }
    signOutStartedRef.current = true;
    signOutMutation.mutate();
  };
  const openInsights = async (
    event: MouseEvent<HTMLAnchorElement>,
  ): Promise<void> => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    if (insightsNavigationStartedRef.current) {
      return;
    }
    insightsNavigationStartedRef.current = true;
    setInsightsNavigationPending(true);
    try {
      const result = await navigateAfterAutosavesSettle(
        prepareInsightsNavigation,
        () => router.navigate({ to: '/insights' }),
      );
      setBlockedInsightsDay(
        result._tag === 'blocked' ? result.date : undefined,
      );
    } finally {
      discardPreparedInsightsNavigation();
      insightsNavigationStartedRef.current = false;
      setInsightsNavigationPending(false);
    }
  };

  return (
    <div className="relative flex min-h-svh flex-col bg-background">
      <a className={skipLinkClass} href={`#${mainId}`}>
        Skip to content
      </a>
      {/* The bar is part of the wall: no rule closes it off, because what
          follows is the same wall, the week above a day or a month of
          windows. */}
      <header>
        <PageFrame className="flex min-h-14 flex-wrap items-center justify-between gap-x-8">
          <p>
            <BrandLink />
          </p>
          <MainNavigation
            insightsPending={insightsNavigationPending}
            onOpenInsights={openInsights}
            onPrepareInsights={preloadInsightsNavigation}
            openDay={openDay}
            stepBack={zoomOut}
          />
        </PageFrame>
      </header>
      {blockedInsightsDay === undefined ? null : (
        <PageFrame className="pt-4">
          <InsightsNavigationFailure
            date={blockedInsightsDay}
            onOpen={() => setBlockedInsightsDay(undefined)}
          />
        </PageFrame>
      )}
      {/* No frame and no room above or below here. A day's room has to run
          edge to edge and reach the foot of the page, and it cannot escape a
          frame the shell has already closed around it, so each page sets the
          shared frame and its own room above and below. */}
      <main
        // Focus is moved here after a step so reading starts at the page, and
        // a ring around the whole page would mark nothing a reader can press.
        className="flex flex-1 flex-col outline-none"
        id={mainId}
        ref={mainRef}
        tabIndex={-1}
      >
        {/* A route that fails renders its fallback here, in place of the page
            it replaces, so the fallback has to know it is already inside the
            one main landmark this page gets. */}
        <InsideMainLandmark>
          <Outlet />
        </InsideMainLandmark>
      </main>
      {/*
        The way out of the app lives at the foot of the page rather than beside
        the places at the top. It is used about once a year, and a control at a
        link's weight standing in the navigation row reads as another page — as
        the one you are on, since the pages are told apart by weight. The
        frame is set here, not by the page, because this belongs to the app
        rather than to whatever is being read above it.
      */}
      <footer className="border-border border-t">
        <PageFrame className="py-6">
          <Button
            // Staying enabled keeps focus on the button while the request is
            // in flight; disabling it here would drop focus to <body> and
            // announce the new label to nobody.
            aria-busy={signOutMutation.isPending}
            variant="quiet"
            onClick={startSignOut}
            type="button"
          >
            {signOutMutation.isPending ? 'Signing out …' : 'Sign out'}
          </Button>
          {signOutMutation.isError ? (
            <p
              className="mt-4 border border-critical bg-critical-subtle px-3 py-2 text-ink text-sm"
              role="alert"
            >
              Sign-out failed. You are still signed in; check your connection
              and try again.
            </p>
          ) : null}
        </PageFrame>
      </footer>
    </div>
  );
};

export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ location }) => {
    if (!(await hasAuthorizedSessionFn())) {
      const date = dayOfPath(location.pathname);
      throw redirect({
        to: '/login',
        search: date === undefined ? {} : { date },
      });
    }
  },
  component: AppShell,
});
