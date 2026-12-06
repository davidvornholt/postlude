/**
 * The Insights server function: everything the page draws for one range, read
 * in one round trip.
 *
 * It carries `sessionRequired` like every other function here. Insights is a
 * map of the whole journal — when it was written, how much, and how the days
 * felt — so an unguarded one would leak the shape of a private journal to
 * anyone who found the address.
 *
 * Every stored day is read whatever the range, because a finding looks past
 * its range: a week is set against the eight weeks before it, a word is new
 * only against every earlier evening, and a record is one against the whole
 * journal. The findings are worked out here (`insights-view-of.ts`) rather
 * than in the browser, so neither years of days nor a word of the journal's
 * text travel to it, only the answers and the few words they name. The times
 * of day are read against the configured zone here too, because the browser's
 * zone is whatever a phone was carried into last week.
 */

import { createServerFn } from '@tanstack/react-start';
import { Effect } from 'effect';

import { sessionRequired } from '#/shared/auth/auth-middleware.ts';
import { rangeOfSearch } from '../insights-address.ts';
import { insightsDayOf } from '../insights-day.ts';
import { rangeDates } from '../insights-range.ts';
import type { InsightsView } from '../insights-view.ts';
import { insightsViewOf } from '../insights-view-of.ts';
import type { JournalDate } from '../journal-day.ts';
import { dayRangeLimit } from '../schemas/day-overview.ts';
import { decodeInsightsQuery } from '../schemas/insights-query.ts';
import { AgentAreaRepository } from './agent-area-repository.ts';
import { EntryRepository } from './entry-repository.ts';
import { EveningTexts } from './evening-texts.ts';
import { currentJournalDate } from './journal-fns.ts';
import { runJournalEffect } from './journal-runtime.ts';

/** The dates in pieces the day listing accepts in one call. */
const chunksOf = (
  dates: ReadonlyArray<JournalDate>,
): ReadonlyArray<readonly [JournalDate, JournalDate]> => {
  const chunks: Array<readonly [JournalDate, JournalDate]> = [];
  for (let start = 0; start < dates.length; start += dayRangeLimit) {
    const piece = dates.slice(start, start + dayRangeLimit);
    const [from] = piece;
    const to = piece.at(-1);
    if (from !== undefined && to !== undefined) {
      chunks.push([from, to]);
    }
  }
  return chunks;
};

export const readInsightsFn = createServerFn({ method: 'GET' })
  .middleware([sessionRequired])
  .validator((input: unknown) => decodeInsightsQuery(input ?? {}))
  .handler(({ data }): Promise<InsightsView> => {
    const today = currentJournalDate();
    return runJournalEffect(
      Effect.gen(function* () {
        const entries = yield* EntryRepository;
        const areas = yield* AgentAreaRepository;
        const evenings = yield* EveningTexts;
        // Read when the function runs rather than when this module is
        // imported, so a route can be loaded where no environment is set.
        const { env } = yield* Effect.promise(() => import('#/shared/env.ts'));
        const {
          earliest: firstWritten,
          summaries,
          exportAvailable,
        } = yield* entries.readHistory({ today });
        // Ratings and /wrap reports count as much as writing: a day that holds
        // only those is still a day Insights can show.
        const firstRatedOrMeasured =
          yield* areas.earliestRatedOrMeasured(today);
        const earliest =
          firstRatedOrMeasured !== undefined &&
          (firstWritten === undefined || firstRatedOrMeasured < firstWritten)
            ? firstRatedOrMeasured
            : firstWritten;
        const range = rangeOfSearch(data, today, earliest);
        const overviews =
          earliest === undefined
            ? []
            : (yield* Effect.forEach(
                chunksOf(
                  rangeDates({ kind: 'all', from: earliest, to: today }),
                ),
                ([from, to]) => areas.listDays(from, to),
              )).flat();
        const summaryByDate = new Map(
          summaries.map((summary) => [summary.date, summary]),
        );
        return insightsViewOf({
          range,
          today,
          earliest,
          journal: overviews.map((overview) =>
            insightsDayOf(
              overview,
              summaryByDate.get(overview.date),
              env.JOURNAL_TIME_ZONE,
            ),
          ),
          texts: yield* evenings.listThrough(today),
          exportAvailable,
        });
      }),
    );
  });
