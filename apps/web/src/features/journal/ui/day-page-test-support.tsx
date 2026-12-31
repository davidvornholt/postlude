import { renderInRouter } from '#/shared/testing/render-in-router.tsx';
import type { Anniversary } from '../anniversary.ts';
import type { JournalEntry } from '../schemas/entry.ts';
import type { EveningView } from '../services/evening-fns.ts';
import type { WeekView } from '../services/week-fns.ts';
import {
  emptyEvening,
  emptyWeek,
  unansweredEveningActions,
} from '../testing/evening-view.ts';
import { DayPage } from './day-page.tsx';

export const today = '2026-08-26';

export const entryOn = (
  overrides: Partial<JournalEntry> = {},
): JournalEntry => ({
  date: today,
  journalMarkdown: '',
  journalWordCount: 0,
  journalFirstUsedAt: null,
  scriptureMarkdown: '',
  scriptureWordCount: 0,
  revision: 0,
  scriptureFirstUsedAt: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  ...overrides,
});

const neverSaves = () => new Promise<never>(() => undefined);

/**
 * The day page with this evening, where undefined is one that couldn't be
 * read, and under this week, where `'unavailable'` is one that couldn't be.
 */
export const renderDayWith = (
  entry: JournalEntry,
  evening: EveningView | undefined,
  anniversaries: ReadonlyArray<Anniversary> = [],
  week: WeekView | 'unavailable' = emptyWeek,
): Promise<string> =>
  renderInRouter(
    <DayPage
      anniversaries={anniversaries}
      entry={entry}
      evening={evening}
      eveningActions={unansweredEveningActions}
      readEntry={neverSaves}
      save={neverSaves}
      today={today}
      week={week === 'unavailable' ? undefined : week}
    />,
  );

export const renderDay = (entry: JournalEntry): Promise<string> =>
  renderDayWith(entry, emptyEvening(entry.date, entry.revision));
