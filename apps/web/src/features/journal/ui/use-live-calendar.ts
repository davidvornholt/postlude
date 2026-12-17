import { useEffect, useState } from 'react';
import { subscribeToJournal } from '../browser-journal-events.ts';
import { frontWeeks } from '../calendar.ts';
import type { CalendarView } from '../services/calendar-fns.ts';

/** Keep the selected day and keyboard focus while its preview changes. */
export const useLiveCalendar = (initial: CalendarView) => {
  const [updated, setUpdated] = useState<{
    readonly initial: CalendarView;
    readonly view: CalendarView;
  }>();
  useEffect(() => {
    const { month } = initial;
    const visible = new Set(frontWeeks(month).flat());
    let latest = 0;
    const unsubscribe = subscribeToJournal(async (date) => {
      if (date !== undefined && !visible.has(date)) {
        return;
      }
      latest += 1;
      const request = latest;
      const { readCalendarFn } = await import('../services/calendar-fns.ts');
      const view = await readCalendarFn({ data: { month } });
      if (latest === request) {
        setUpdated({ initial, view });
      }
    });
    return () => {
      latest += 1;
      unsubscribe();
    };
  }, [initial]);
  return updated?.initial === initial ? updated.view : initial;
};
