import { useMutation } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { type RefObject, useRef } from 'react';
import type { JournalDate } from '#/features/journal/journal-day.ts';
import {
  dayOfSearch,
  signInHref,
  signInReturnPath,
} from '#/features/journal/sign-in-return.ts';
import { DayWindow } from '#/features/journal/ui/day-window.tsx';
import type { WindowLight } from '#/features/journal/window-light.ts';
import { authClient } from '#/shared/auth/auth-client.ts';
import { rejectAuthError } from '#/shared/auth/auth-response.ts';
import { parseOAuthErrorSearch } from '#/shared/auth/oauth-error-search.ts';
import { hasAuthorizedSessionFn } from '#/shared/auth/session-fn.ts';
import { Button } from '#/shared/ui/action.tsx';
import {
  eyebrowClass,
  readingMeasureClass,
} from '#/shared/ui/design-classes.ts';
import { PageFrame } from '#/shared/ui/page-frame.tsx';
import { pageTitle } from '#/shared/ui/page-title.ts';

// A notice is one of the few places a filled ground is right: it has to be
// found by someone who was not looking for it. It still takes a rule rather
// than a shadow, like everything else on the page.
const noticeClass = [
  readingMeasureClass,
  'mt-6 border border-critical bg-critical-subtle px-4 py-3 text-ink',
].join(' ');

/*
 * The house front beside the words: five weeks of a month that is not over
 * yet. It is what the journal looks like once it is open, a window for each
 * day, lit as high as the day was written and in the colour of how it felt,
 * so the first screen already shows what the app does. Every value is chosen
 * by hand and fixed, so the server and the browser draw the same front.
 *
 * One week is one line and one window is three characters: its light (`l`ow,
 * `m`iddle, `h`igh or `n`ot rated), how many of its eight slats are lit, and
 * its turn to light up. `---` is a day nothing was written on, `now` the day
 * being written and `...` a day that has not begun.
 */
const houseFront = [
  'm43 h60 l26 --- m52 h37 n24',
  'l35 m51 m48 h73 --- m20 l16',
  'h52 --- m64 l47 m31 h85 ---',
  'm46 n32 h68 m50 l24 --- m47',
  'h51 m35 l43 now ... ... ...',
] as const;

const lights: Readonly<Record<string, WindowLight>> = {
  l: 'low',
  m: 'middle',
  h: 'high',
  n: 'none',
};

/*
 * A turn is a tenth of a second. The lights come on one by one and out of
 * order, the way a house's do in the evening, and all are on within a second
 * and a half. Each class is written out in full so the stylesheet generator
 * can find it.
 */
const lightsUpAfter: Readonly<Record<string, string>> = {
  '0': 'delay-[0ms]',
  '1': 'delay-[100ms]',
  '2': 'delay-[200ms]',
  '3': 'delay-[300ms]',
  '4': 'delay-[400ms]',
  '5': 'delay-[500ms]',
  '6': 'delay-[600ms]',
  '7': 'delay-[700ms]',
  '8': 'delay-[800ms]',
};

const unlit: Readonly<Record<string, 'empty' | 'open' | 'future'>> = {
  '---': 'empty',
  now: 'open',
  '...': 'future',
};

/*
 * A window's light comes on by a cover of its own glass fading away. Where the
 * browser knows no starting style the cover is never seen and the front is lit
 * from the start, as it is for a reader who asks for less motion.
 */
const coverClass =
  'absolute inset-0 bg-pane opacity-0 transition-opacity duration-700 ease-standard starting:opacity-100 motion-reduce:transition-none';

const FrontWindow = ({ window }: { readonly window: string }) => {
  const [light = '', slats = '', turn = ''] = window;
  const lit = lights[light];
  if (lit === undefined) {
    return <DayWindow size="fluid" state={unlit[window] ?? 'empty'} />;
  }
  return (
    <>
      <DayWindow light={lit} size="fluid" slats={Number(slats)} state="lit" />
      <span className={`${coverClass} ${lightsUpAfter[turn] ?? ''}`} />
    </>
  );
};

const HouseFront = () => (
  <div
    aria-hidden="true"
    className="order-first grid grid-cols-7 gap-x-2.5 gap-y-4 sm:gap-x-5 sm:gap-y-7 lg:order-none"
  >
    {houseFront
      .flatMap((week) => week.split(' '))
      .map((window, place) => (
        // eslint-disable-next-line react/no-array-index-key -- The front is a fixed list that is never reordered, and several of its windows are alike.
        <span className="relative block" key={place}>
          <FrontWindow window={window} />
        </span>
      ))}
  </div>
);

const SignInPage = () => {
  const { date, error } = Route.useSearch();
  // A ref rather than `isPending`: mutation state lands in a later render, so
  // two activations inside one React batch would both read "not pending" and
  // open the OAuth redirect twice. Flipping a ref before the call closes that
  // window.
  const signInStartedRef: RefObject<boolean> = useRef(false);
  const signInMutation = useMutation({
    mutationFn: () =>
      authClient.signIn
        .social({
          provider: 'github',
          callbackURL: signInReturnPath(date),
          errorCallbackURL: signInHref(date),
        })
        .then(rejectAuthError),
    onSettled: () => {
      signInStartedRef.current = false;
    },
  });
  const startSignIn = () => {
    if (signInStartedRef.current) {
      return;
    }
    signInStartedRef.current = true;
    signInMutation.mutate();
  };

  return (
    <main
      tabIndex={-1}
      className="bg-background flex min-h-svh flex-col justify-center py-12 sm:py-16"
    >
      {/* No card: the page is the sign-in, set on the wall in the frame every
          other page is set in. The words come first in the markup and the
          front is decoration, so on a phone the front is only moved above
          them, where a picture belongs on a narrow screen. */}
      <PageFrame className="grid items-center gap-x-20 gap-y-12 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <div>
          <p className={[eyebrowClass, 'text-ink-muted'].join(' ')}>
            Private journal
          </p>
          <h1 className="text-ink mt-4 text-6xl leading-none font-light tracking-tight sm:text-7xl">
            Postlude
          </h1>
          {/* No `role="alert"`: this notice is in the server-rendered markup of
              a freshly loaded page, not inserted into a page the reader is
              already on, so there is nothing for a live region to announce.
              Reading order right after the heading is what carries it instead.

              One wording for every code better-auth can put in `?error=`. The
              one this app produces itself, `account_not_allowed`, is
              permanent: the account gate turns the same GitHub account away
              every time, so copy that told the reader to try again would send
              them round a loop that cannot end. The rest — a cancelled consent
              screen, an expired or mismatched sign-in state, a failed token
              exchange — are transient, and for those the button below is right
              there. So the notice states what happened, names the one
              condition that makes another attempt pointless, and promises
              nothing either way. */}
          {error === undefined ? null : (
            <p className={noticeClass}>
              Sign-in did not go through, so you are still signed out. If the
              GitHub account you used is not the one with access, trying again
              will end the same way.
            </p>
          )}
          <p
            className={[readingMeasureClass, 'mt-8 text-ink text-lg'].join(' ')}
          >
            A calm place to close out the day. Every day you write lights a
            window.
          </p>
          <p className="mt-10">
            <Button
              // Staying enabled keeps focus on the button while the request is
              // in flight; disabling it here would drop focus to <body> and
              // announce the new label to nobody.
              aria-busy={signInMutation.isPending}
              variant="primary"
              onClick={startSignIn}
              type="button"
            >
              {signInMutation.isPending
                ? 'Opening GitHub sign-in …'
                : 'Sign in with GitHub'}
            </Button>
          </p>
          {/* This one keeps `role="alert"`: it appears in response to the
              reader pressing the button, on a page they are already reading. */}
          {signInMutation.isError ? (
            <p className={noticeClass} role="alert">
              GitHub sign-in could not be started. Check your connection and try
              again.
            </p>
          ) : null}
          <p className="text-ink-muted mt-10 text-sm">
            Private access: only the allowed GitHub account can sign in.
          </p>
        </div>
        <HouseFront />
      </PageFrame>
    </main>
  );
};

export const Route = createFileRoute('/login')({
  validateSearch: (
    search,
  ): { readonly date?: JournalDate; readonly error?: string } => {
    const date = dayOfSearch(search);
    return {
      ...parseOAuthErrorSearch(search),
      ...(date === undefined ? {} : { date }),
    };
  },
  beforeLoad: async ({ search: { date } }) => {
    if (await hasAuthorizedSessionFn()) {
      throw date === undefined
        ? redirect({ to: '/' })
        : redirect({ to: '/day/$date', params: { date } });
    }
  },
  component: SignInPage,
  head: () => ({ meta: [{ title: pageTitle('Sign in') }] }),
});
