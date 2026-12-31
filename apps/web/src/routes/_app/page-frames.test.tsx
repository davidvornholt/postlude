/**
 * That every page under the shell sets the same frame around itself.
 *
 * The shell does not set one, because a day's room has to reach the viewport
 * edges and cannot do that from inside a frame the shell has already closed
 * around the page. So each page sets the shared frame itself
 * — and a frame nothing central sets is one a page can silently lose, since
 * dropping a wrapper is a one-line edit that looks like tidying.
 *
 * The production-route browser scan stops at the sign-in page because getting
 * past it needs a real GitHub OAuth round trip. The isolated writing-page
 * fixture renders the real day component, but it does not own the Insights page's
 * measure or count the exact wrappers on either page. Those contracts stay
 * here.
 *
 * Both pages are rendered as their components rather than through their routes,
 * because a route's whole body is its component and reaching it through the
 * route would need a loader, and with it a database.
 */

import { expect, it } from 'bun:test';
import type { JournalEntry } from '#/features/journal/schemas/entry.ts';
import {
  emptyEvening,
  emptyWeek,
  unansweredEveningActions,
} from '#/features/journal/testing/evening-view.ts';
import {
  sampleInsightsView,
  sampleJournal,
} from '#/features/journal/testing/insights-view.ts';
import { DayPage } from '#/features/journal/ui/day-page.tsx';
import { InsightsPage } from '#/features/journal/ui/insights-page.tsx';
import { renderInRouter } from '#/shared/testing/render-in-router.tsx';
import { countRecipe } from '#/shared/testing/rendered-html.ts';

const expectedPageFrame = 'mx-auto w-full max-w-[80rem] px-5 sm:px-12';

const emptyDay: JournalEntry = {
  date: '2026-08-26',
  journalMarkdown: '',
  journalWordCount: 0,
  journalFirstUsedAt: null,
  scriptureMarkdown: '',
  scriptureWordCount: 0,
  revision: 0,
  scriptureFirstUsedAt: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

// Nothing types during a render, so the save port is one that never resolves.
const neverSaves = () => new Promise<never>(() => undefined);

const today = await renderInRouter(
  <DayPage
    anniversaries={[]}
    entry={emptyDay}
    evening={emptyEvening(emptyDay.date)}
    eveningActions={unansweredEveningActions}
    readEntry={neverSaves}
    save={neverSaves}
    today={emptyDay.date}
    week={emptyWeek}
  />,
);
const insightsSeed = 20_260_826;
const sampleDays = 400;
const insights = await renderInRouter(
  <InsightsPage
    view={sampleInsightsView(
      sampleJournal(emptyDay.date, sampleDays, insightsSeed),
      { kind: 'year', year: 2026 },
      emptyDay.date,
    )}
  />,
);

/*
 * Twelve frames. On the wall, the week above the day. In the room, the cord
 * of the blind and the date, and then one for each row and for each of the two
 * bars of writing tools: the morning's tools and the morning scripture, the
 * ratings, the day report, the evening's tools and the evening, the end of the
 * day, and the same date in earlier years. Each sets its own
 * rather than sharing one around the page, which is the whole reason the shell
 * sets none: the room's ground has to reach the viewport edges, and cannot do
 * it from inside a frame.
 */
const writingPageFrames = 11;

it('wraps the writing page in the shared frame', () => {
  expect(countRecipe(today, expectedPageFrame)).toBe(writingPageFrames);
});

/*
 * The room's ground follows the week's frame and its sill as their sibling,
 * not as a child of a frame, and the rows' frames are inside it. Wrapping the
 * page in a single frame instead would leave the room inset, which reads as a
 * card, the one thing the design has none of.
 */
const roomAfterTheWeek =
  /<\/nav><\/div><div[^>]*\bbg-sill\b[^>]*><\/div><div[^>]*\bbg-room\b[^>]*>/u;

it('sets the room on its own ground, outside any frame', () => {
  expect(today).toMatch(roomAfterTheWeek);
});

/*
 * The same recipe as the writing page, not a second one that happens to be the
 * same width today: the masthead sits above both, and a page that drifted to
 * its own frame would move the brand under the reader as they walk from one to
 * the other. That is the complaint this frame was made one to answer.
 */
it('wraps Insights in the frame the writing page uses', () => {
  expect(countRecipe(insights, expectedPageFrame)).toBe(1);
});
