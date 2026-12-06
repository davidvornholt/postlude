/**
 * The week a day's page shows above the day: how much was written on each of
 * its days, the energy each was rated at and whether it is closed. That is
 * all a window shows, so nothing else of those days leaves the server.
 *
 * The journal's zone comes with it, so the page can say at what time the day
 * was closed as the journal's clock read it, on the server and on any device.
 */

import { createServerFn } from '@tanstack/react-start';
import { Effect, Schema } from 'effect';

import { sessionRequired } from '#/shared/auth/auth-middleware.ts';
import { rejectFailedResponse } from '../evening-failure.ts';
import type { DayOverview } from '../schemas/day-overview.ts';
import { DayInputSchema } from '../schemas/day-rating.ts';
import { type WeekDay, weekDatesOf } from '../week.ts';
import { AgentAreaRepository } from './agent-area-repository.ts';
import { runJournalEffect } from './journal-runtime.ts';

const decodeDay = Schema.decodeUnknownSync(DayInputSchema);

/** The week that holds a day, and the zone the journal keeps its clock in. */
export type WeekView = {
  readonly days: ReadonlyArray<WeekDay>;
  readonly timeZone: string;
};

const weekDayOf = (overview: DayOverview): WeekDay => ({
  date: overview.date,
  journalWords: overview.journalWordCount,
  scriptureWords: overview.scriptureWordCount,
  energy: overview.rating.energy,
  closed: overview.closedAt !== null,
});

export const readWeekFn = createServerFn({ method: 'GET' })
  .middleware([sessionRequired])
  .validator((input: unknown) => decodeDay(input))
  .handler(({ data }): Promise<WeekView> => {
    const dates = weekDatesOf(data.date);
    const from = dates[0] ?? data.date;
    const to = dates.at(-1) ?? data.date;
    return runJournalEffect(
      Effect.gen(function* () {
        const areas = yield* AgentAreaRepository;
        // Read when the function runs rather than when this module is
        // imported, so a route can be loaded where no environment is set.
        const { env } = yield* Effect.promise(() => import('#/shared/env.ts'));
        const days = yield* areas.listDays(from, to);
        return { days: days.map(weekDayOf), timeZone: env.JOURNAL_TIME_ZONE };
      }),
    );
  });

/**
 * The week as a day's page loads it. A failure leaves the week out rather
 * than failing the page: its windows are then drawn dark, and the day itself
 * still opens.
 */
export const readWeekWithDay = (date: string): Promise<WeekView | undefined> =>
  readWeekFn({ data: { date } })
    .then(rejectFailedResponse)
    .catch(() => undefined);
