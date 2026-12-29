/** Evenings and the readers of their markup that the day's evening tests share. */

import type { AgentNoteView } from '../schemas/agent-area.ts';
import type { DayRating } from '../schemas/day-rating.ts';
import type { EveningView } from '../services/evening-fns.ts';
import {
  emptyEvening,
  noAgentNote,
  sampleDayMetrics,
} from '../testing/evening-view.ts';
import { entryOn, renderDayWith, today } from './day-page-test-support.tsx';

export const reportMarker = 'synthetic-report-body';
/** The Sunday before `today`, which is a Wednesday. */
export const sunday = '2026-08-23';
export const closedAt = new Date('2026-08-26T21:00:00.000Z');

export const eveningWith = ({
  rating = {},
  report = false,
  agentNote = {},
}: {
  readonly rating?: Partial<DayRating>;
  readonly report?: boolean;
  readonly agentNote?: Partial<AgentNoteView>;
} = {}): EveningView => {
  const empty = emptyEvening(today, 2);
  return {
    ...empty,
    rating: { ...empty.rating, ratingVersion: 1, ...rating },
    wrap: report
      ? {
          ...empty.wrap,
          dayMetrics: sampleDayMetrics(today),
          metricsVersion: 2,
          reportDocument: {
            version: 1,
            blocks: [{ kind: 'paragraph', text: [reportMarker] }],
          },
          reportModel: 'Synthetic Model 1',
          reportGeneratedAt: closedAt,
        }
      : empty.wrap,
    agentNote: { ...noAgentNote(2), ...agentNote },
  };
};

export const renderEvening = (
  evening: EveningView | undefined,
  journalMarkdown = '',
  date = today,
): Promise<string> =>
  renderDayWith(entryOn({ date, journalMarkdown, revision: 2 }), evening);

const closeControlTag =
  /<button(?<attributes>\s[^>]*)?><span>Close the day<\/span>/u;

/**
 * The control that closes the day. It is named by its first words alone: how
 * to press it stands beside them for the eye and is kept out of the name.
 */
export const closeControl = (html: string): string =>
  closeControlTag.exec(html)?.groups?.attributes ?? '';
