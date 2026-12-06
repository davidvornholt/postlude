/**
 * The signed-in shell is the one surface nothing else in the repository can
 * see. Signing in runs through a real GitHub OAuth round trip, so the browser
 * accessibility suite in `a11y/routes.a11y.ts` stops at the sign-in page and
 * never renders this header at all. Without the assertions below, an edit that
 * takes the "you are here" marking down to a difference in hue, collapses the
 * page to two main landmarks, or points the skip link at nothing, passes every
 * gate the repository has.
 *
 * The shell is rendered through a real router rather than on its own, because
 * which link the router marks as current is the whole subject: the marking is
 * something the router decides from the address, not something the component
 * can be asked for.
 *
 * Two modules are replaced to get there:
 *
 * - `session-fn.ts` holds the route's `beforeLoad` guard, and importing it
 *   reaches better-auth, the Drizzle adapter, the connection pool, and the
 *   validated server environment. None of that decides a character of the
 *   markup, and leaving it in place would make rendering a header require a
 *   database URL and an OAuth secret.
 * - `useMutation` is where the sign-out control's pending and error states come
 *   from. Server rendering never dispatches a click, so handing the component
 *   the state a click would produce is the only way to see the in-flight markup
 *   at all. The hook is replaced rather than the control, because the wiring
 *   from mutation state to `aria-busy` is exactly what has to stay visible.
 */

import { afterAll, expect, it, mock } from 'bun:test';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { renderToString } from 'react-dom/server';

import {
  attributeValue,
  classNames,
  countElements,
  elementAttributes,
  openingTag,
  plainText,
} from '#/shared/testing/rendered-html.ts';

const expectedPageFrame = 'mx-auto w-full max-w-[80rem] px-5 sm:px-12';

type SignOutState = {
  readonly isError: boolean;
  readonly isPending: boolean;
};

const idle: SignOutState = { isError: false, isPending: false };
let signOutState: SignOutState = idle;

// Copied out of the module namespace, not held as it. Mocking a module rewrites
// the bindings of the namespace object every importer already has, so a
// reference kept to it would be the replacement by the time it was read back,
// and putting the module back from it would put the replacement back.
const reactQuery = { ...(await import('@tanstack/react-query')) };

mock.module('@tanstack/react-query', () => ({
  ...reactQuery,
  useMutation: () => ({ ...signOutState, mutate: () => undefined }),
}));

// A Bun module mock replaces the module for the whole test process rather than
// for this file, so react-query goes back afterwards: a later test of any other
// surface that mutates would otherwise render against a `mutate` that does
// nothing and still pass. The session guard stays replaced — putting it back
// would import the chain this file exists to avoid, and only a route reads it.
afterAll(() => {
  mock.module('@tanstack/react-query', () => reactQuery);
});

mock.module('#/shared/auth/session-fn.ts', () => ({
  hasAuthorizedSessionFn: () => Promise.resolve(true),
}));

const { Route } = await import('#/routes/_app.tsx');

// A stand-in page: what a page puts inside the landmark is its own to test, and
// `_app/page-frames.test.tsx` tests it against the real pages.
const pageComponent = () => <h1>A page</h1>;

const rootRoute = createRootRoute();

const shellRoute = createRoute({
  component: Route.options.component,
  getParentRoute: () => rootRoute,
  id: 'shell',
});

const todayRoute = createRoute({
  component: pageComponent,
  getParentRoute: () => shellRoute,
  path: '/',
});

const insightsRoute = createRoute({
  component: pageComponent,
  getParentRoute: () => shellRoute,
  path: '/insights',
});

const calendarRoute = createRoute({
  component: pageComponent,
  getParentRoute: () => shellRoute,
  path: '/calendar',
});

// A day's route loads its entry, which is how the shell learns a room is open.
const dayRoute = createRoute({
  component: pageComponent,
  getParentRoute: () => shellRoute,
  loader: ({ params }) => ({ entry: { date: params.date } }),
  path: '/day/$date',
});

const routeTree = rootRoute.addChildren([
  shellRoute.addChildren([todayRoute, insightsRoute, calendarRoute, dayRoute]),
]);

const renderAt = async (
  path: string,
  state: SignOutState = idle,
): Promise<string> => {
  signOutState = state;
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [path] }),
    routeTree,
  });
  await router.load();
  const html = renderToString(<RouterProvider router={router} />);
  signOutState = idle;
  return html;
};

/**
 * The design's "you are here" that is not a colour: the place being shown is
 * set a weight heavier than the others, and a small lit window stands before
 * it. Both are asserted on the marked link and on an unmarked one, so removing
 * either half fails here, and so does handing it to every link.
 */
const heavierWeight = 'font-semibold';
const restingWeight = 'font-medium';

const navLink = (html: string, label: string): string =>
  elementAttributes(html, 'a', label);

const linkPattern = /<a\s[^>]*>(?<content>.*?)<\/a>/gsu;

/** Everything inside the one link that reads as `label`, or `''`. */
const navLinkContent = (html: string, label: string): string =>
  Array.from(
    html.matchAll(linkPattern),
    (match) => match.groups?.content ?? '',
  ).find((content) => plainText(content) === label) ?? '';

const hiddenWindow = /<span\s[^>]*aria-hidden="true"[^>]*>/gu;

type Marking = {
  /** What the link tells assistive technology, or `''` when it says nothing. */
  readonly current: string;
  readonly heavier: boolean;
  readonly resting: boolean;
  /** Lit windows inside the link, each hidden from assistive technology. */
  readonly windows: number;
};

const markingOf = (html: string, label: string): Marking => {
  const link = navLink(html, label);
  return {
    current: attributeValue(link, 'aria-current'),
    heavier: classNames(link).has(heavierWeight),
    resting: classNames(link).has(restingWeight),
    windows: navLinkContent(html, label).match(hiddenWindow)?.length ?? 0,
  };
};

const marked = (current: 'page' | 'true'): Marking => ({
  current,
  heavier: true,
  resting: false,
  windows: 1,
});

/** A link that is missing or renamed reads as neither weight and fails this. */
const unmarked: Marking = {
  current: '',
  heavier: false,
  resting: true,
  windows: 0,
};

/** How many links on the page say they are where the reader is. */
const countCurrent = (html: string): number =>
  html.split('aria-current=').length - 1;

it('marks the page you are on by more than its colour', async () => {
  const html = await renderAt('/');

  expect(markingOf(html, 'Today')).toEqual(marked('page'));
  expect(navLink(html, 'Insights')).toContain('href="/insights"');
  expect(markingOf(html, 'Insights')).toEqual(unmarked);
});

/*
 * The same shape at another address, because the marking has to follow the
 * address rather than sit on a link. A marker handed to every link, or one
 * baked into the first item in the list, still reads as correct at "/" and only
 * comes apart here, where the reader would be told they are in two places at
 * once. The count covers the wordmark too: it leads home and is never a place.
 */
it('marks only one page as current away from home', async () => {
  const html = await renderAt('/insights');

  expect(markingOf(html, 'Insights')).toEqual(marked('page'));
  expect(navLink(html, 'Today')).toContain('href="/"');
  expect(markingOf(html, 'Today')).toEqual(unmarked);
  expect(countCurrent(html)).toBe(1);
});

/*
 * A day other than today is none of the four places, so the bar marks none of
 * them: a place marked over a page of another kind, the calendar over a day,
 * says the reader is somewhere they are not. The week above the room marks
 * the day instead.
 */
it('marks no place while another day is open', async () => {
  const html = await renderAt('/day/2026-03-01');

  expect(markingOf(html, 'Calendar')).toEqual(unmarked);
  expect(markingOf(html, 'Today')).toEqual(unmarked);
  expect(attributeValue(navLink(html, 'Calendar'), 'aria-current')).toBe('');
});

/*
 * Stepping back from a room leads to its month with the day's window marked,
 * whichever way it is done. The bar's link has to agree with the one under
 * the date, or the same word would lead to two different months.
 */
it('opens the calendar on the month of the day that is open', async () => {
  const html = await renderAt('/day/2026-03-01');

  // The markup escapes the ampersand between the two parts of the address.
  expect(attributeValue(navLink(html, 'Calendar'), 'href')).toBe(
    '/calendar?month=2026-03&amp;day=2026-03-01',
  );
});

it('marks the calendar as the page on the calendar itself', async () => {
  const html = await renderAt('/calendar');

  expect(markingOf(html, 'Calendar')).toEqual(marked('page'));
  expect(countCurrent(html)).toBe(1);
});

// Any class the frame recipe is built from, so a frame put back on <main> is
// caught whichever part of it went back.
const frameNames = new Set(expectedPageFrame.split(' '));

const setsAFrame = (attributes: string): boolean =>
  [...classNames(attributes)].some((name) => frameNames.has(name));

/** Padding on any side at any width, such as `py-8` or `sm:pt-12`. */
const padding = /^(?:[a-z0-9]+:)*p[xytblrse]?-/u;

/*
 * Frame ownership, which the shell gave up so a day's room can run from one
 * edge of the viewport to the other and down to the foot of the page. A frame
 * or padding back on <main> would close the wall around every room, and
 * nothing else can see it: the production-server browser suite stops at the
 * sign-in page. The header keeps its own frame, which is the shell's to set
 * around the bar, so this reads the landmark rather than counting across the
 * page.
 */
it('leaves the frame and the room around a page to the page', async () => {
  const main = openingTag(await renderAt('/'), 'main');

  expect(setsAFrame(main)).toBe(false);
  expect([...classNames(main)].filter((name) => padding.test(name))).toEqual(
    [],
  );
});

/*
 * The bar is part of the wall, and what follows it is the same wall. A rule
 * under it would turn the bar back into a strip above the page.
 */
it('draws no rule under the bar', async () => {
  const header = classNames(openingTag(await renderAt('/'), 'header'));

  expect([...header].filter((name) => name.includes('border'))).toEqual([]);
});

it('opens one main landmark and points the skip link at it', async () => {
  const html = await renderAt('/');

  expect(countElements(html, 'main')).toBe(1);
  const target = attributeValue(openingTag(html, 'main'), 'id');
  expect(target).not.toBe('');
  expect(attributeValue(navLink(html, 'Skip to content'), 'href')).toBe(
    `#${target}`,
  );
});

/*
 * Postlude is read and written on a phone, and this button is the only way out
 * of the app. A `hover:` utility is emitted inside `@media (hover: hover)`, so
 * a coarse pointer never applies one: whatever says these words can be pressed
 * has to be in the resting class set. The rule is asserted as present and as
 * not resting at zero width, so a change that puts the affordance back behind
 * the pointer fails here rather than shipping as inert-looking type.
 *
 * All five classes are named, not only the two that paint: an `::after` with no
 * `after:absolute` collapses inline, and one with no `after:inset-x-0`
 * shrink-wraps its empty content to nothing. Either deletion alone leaves no
 * visible rule while a thickness-and-colour assertion still reads as true.
 */
const restingRule = [
  'after:absolute',
  'after:inset-x-0',
  'after:bottom-0',
  'after:h-px',
  'after:bg-current',
];

/** The rule drawn at no width, which is how a rule is held back for a pointer. */
const ruleAtZeroWidth = 'after:scale-x-0';

/** An `after:` utility a pointer state has to reach before it applies. */
const pointerGatedRule = /^(?:hover|focus|focus-visible|active):after:/u;

it('gives the sign-out control a rule without waiting for a pointer', async () => {
  const html = await renderAt('/');
  const control = classNames(openingTag(html, 'button'));

  expect(restingRule.filter((name) => !control.has(name))).toEqual([]);
  expect(control.has(ruleAtZeroWidth)).toBe(false);
  expect([...control].filter((name) => pointerGatedRule.test(name))).toEqual(
    [],
  );
});

it('says the sign-out control is busy only while it is signing out', async () => {
  const resting = await renderAt('/');
  const signingOut = await renderAt('/', { isError: false, isPending: true });

  expect(countElements(resting, 'button')).toBe(1);
  expect(openingTag(resting, 'button')).toContain('type="button"');
  expect(openingTag(resting, 'button')).toContain('aria-busy="false"');
  expect(openingTag(signingOut, 'button')).toContain('aria-busy="true"');
});

it('raises a failed sign-out as an alert', async () => {
  const resting = await renderAt('/');
  const failed = await renderAt('/', { isError: true, isPending: false });

  expect(resting).not.toContain('role="alert"');
  expect(failed).toContain('role="alert"');
});
