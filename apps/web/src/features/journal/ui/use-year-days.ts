/**
 * The days of the year a picker shows, read once the year is shown and kept
 * while the picker is open. A year still loading, or one that could not be
 * read, has none: the picker then shows its days unlit and says nothing about
 * them, and going to a date works all the same.
 */

import { useEffect, useState } from 'react';

import { readCalendarYearRoute } from '../browser-calendar-navigation.ts';
import type { JournalDate } from '../journal-day.ts';
import type { CalendarYearDay } from '../services/calendar-fns.ts';

export type YearDays = ReadonlyMap<JournalDate, CalendarYearDay>;

export const useYearDays = (year: number): YearDays | undefined => {
  const [read, setRead] = useState<ReadonlyMap<number, YearDays>>(new Map());
  const known = read.has(year);
  useEffect(() => {
    if (known) {
      return;
    }
    let shown = true;
    readCalendarYearRoute({ year }).then(
      ({ days }) => {
        if (shown) {
          setRead((years) =>
            new Map(years).set(
              year,
              new Map(days.map((day) => [day.date, day])),
            ),
          );
        }
      },
      () => undefined,
    );
    return () => {
      shown = false;
    };
  }, [known, year]);
  return read.get(year);
};
