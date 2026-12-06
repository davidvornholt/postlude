/**
 * Insights: what the journal says about a week, a month, a year, or all of
 * it, as questions with plain answers.
 *
 * It opens on a sentence, because that is what a look back usually wants:
 * how much got written and how it felt. Under it stand the three findings
 * that lie furthest from the usual, and under those every question the range
 * can be asked, each with its answer and what the answer rests on, opening in
 * place to the days behind it. The answers are worked out on the server
 * (`findings/findings.ts`); this page only draws them.
 *
 * Every picture is made of windows, the journal's mark for a day, and they
 * light up when the page opens, when the range changes and when a question
 * is opened (`styles/insights.css`). A question the reader opened stays open
 * from range to range, so one question can be followed through the years.
 *
 * While the next range loads the current one dims rather than blanking, so
 * the reader can see that the press was taken. The download sits at the foot,
 * because it answers a different question: what is in here, to take away.
 */

import { useRouterState } from '@tanstack/react-router';
import { useId, useState } from 'react';

import { PageFrame } from '#/shared/ui/page-frame.tsx';
import type { FindingId } from '../findings/finding.ts';
import { rangeLabel } from '../insights-range.ts';
import type { InsightsView } from '../insights-view.ts';
import { ExportControl, type SettleAutosaves } from './export-control.tsx';
import { RangeHeading, RangeSwitcher } from './insights-header.tsx';
import { InsightsLead } from './insights-lead.tsx';
import { InsightsQuestions } from './insights-questions.tsx';
import { MonthSheet, WeekSheet } from './insights-sheet.tsx';
import { InsightsStandouts } from './insights-standouts.tsx';

/** True while a step or switch within Insights is loading its range. */
const useRangePending = (): boolean =>
  useRouterState({
    select: (state) =>
      state.status === 'pending' && state.location.pathname === '/insights',
  });

const RangeSheet = ({ view }: { readonly view: InsightsView }) => {
  const headingId = useId();
  if (view.days.length === 0 || view.summary.elapsed === 0) {
    return null;
  }
  return (
    <section aria-labelledby={headingId} className="mt-14">
      <h2 className="text-ink-muted text-sm" id={headingId}>
        Day by day
      </h2>
      <div className="mt-5">
        {view.range.kind === 'week' ? (
          <WeekSheet days={view.days} today={view.today} />
        ) : (
          <MonthSheet days={view.days} today={view.today} />
        )}
      </div>
    </section>
  );
};

type InsightsPageProps = {
  readonly view: InsightsView;
  readonly settleAutosaves?: SettleAutosaves;
};

export const InsightsPage = ({ view, settleAutosaves }: InsightsPageProps) => {
  const exportHeadingId = useId();
  const [open, setOpen] = useState<ReadonlySet<FindingId>>(new Set());
  const pending = useRangePending();
  const bounds = { earliest: view.earliest ?? view.today, today: view.today };
  const toggle = (id: FindingId) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });

  return (
    <PageFrame className="pt-6 pb-24 sm:pt-8">
      {/* The switcher comes first and keeps its place whatever the range is
          called: above the name on a narrow page, where a long name wraps,
          and at the right of it on a wide one. */}
      <div className="grid gap-y-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-10">
        <div className="sm:col-start-2 sm:row-start-1">
          <RangeSwitcher bounds={bounds} range={view.range} />
        </div>
        <div className="sm:col-start-1 sm:row-start-1">
          <RangeHeading bounds={bounds} range={view.range} />
        </div>
      </div>
      {/* Keyed by the range, so its pictures are drawn anew and light up
          again when the reader steps to another. */}
      <div
        aria-busy={pending}
        className={[
          'mt-8 transition-opacity duration-200 ease-standard motion-reduce:transition-none',
          pending ? 'opacity-50 delay-150' : '',
        ].join(' ')}
        key={`${view.range.kind} ${rangeLabel(view.range)}`}
      >
        <InsightsLead view={view} />
        <RangeSheet view={view} />
        {view.findings.length === 0 ? null : (
          <>
            <div className="mt-16 sm:mt-20">
              <InsightsStandouts view={view} />
            </div>
            <div className="mt-16 sm:mt-24">
              <InsightsQuestions
                findings={view.findings}
                onToggle={toggle}
                open={open}
                today={view.today}
              />
            </div>
          </>
        )}
      </div>
      {view.exportAvailable ? (
        <section aria-labelledby={exportHeadingId} className="mt-20 sm:mt-24">
          <h2 className="text-ink-muted text-sm" id={exportHeadingId}>
            Your own copy
          </h2>
          <div className="mt-5">
            <ExportControl settleAutosaves={settleAutosaves} />
          </div>
        </section>
      ) : null}
    </PageFrame>
  );
};
