/**
 * The day's /wrap report, folded away until all three ratings are in
 * (`evening-flow.tsx` says why). The open report ends with a way straight on
 * to the writing below it.
 *
 * The report is not the writer's own text, so its row is set apart from the
 * room: a panel sunk into the room's ground, which the open report fills
 * across both columns. On a closed day the row is one line like the rows
 * around it, the report's first words and who wrote it, and sinks into its
 * panel only once it is opened.
 *
 * The report and the line that says why it is locked both grow and shrink to
 * their height rather than appearing at once, so the writing below slides out
 * of the way instead of jumping. The report leaves the page once it is hidden,
 * so showing it again draws it afresh.
 *
 * The report is a document /wrap composed of blocks, which Postlude draws
 * itself (`day-report-view.tsx`), so every change to how a report looks
 * reaches every day.
 *
 * Where the screen is wide enough for more room to help its timeline, a
 * control beside the timeline's heading widens the timeline and narrows it
 * again. Every report opens in the panel, and the timeline stays wide only
 * until the page is left. Hidden while wide, the timeline narrows with its
 * panel as the report folds away, and it is wide again when shown again.
 */

import { useId, useState } from 'react';

import { Button } from '#/shared/ui/action.tsx';
import { Collapsible } from '#/shared/ui/collapsible.tsx';
import { clockTimeOnDay } from '../clock-time.ts';
import { type ReadDocument, readReportDocument } from '../day-report-reader.ts';
import { areaMinutesOf } from '../day-report-timeline-layout.ts';
import type { WrapArea } from '../schemas/agent-area.ts';
import { richTextPlain } from '../schemas/day-report-text.ts';
import type { WrapTime } from './day-report-timeline.tsx';
import { DayReportView } from './day-report-view.tsx';
import {
  DayRow,
  FoldedWords,
  PanelRow,
  RowFoldLine,
  RowFoldToggle,
  RowHeading,
} from './day-row.tsx';

type DayReportProps = {
  readonly wrap: WrapArea;
  /** Whether all three ratings are in, which is what opens the report. */
  readonly unlocked: boolean;
  /** A closed day folds the row to one line. */
  readonly closed: boolean;
  readonly onToWriting: () => void;
  /** The zone the journal keeps its clock in, when it is known. */
  readonly timeZone: string | undefined;
};

const title = 'Day report';

/** When the report was written, if on its own day, before the day was over. */
const wrapTimeOf = (
  wrap: WrapArea,
  timeZone: string | undefined,
): WrapTime | undefined => {
  const at = wrap.reportGeneratedAt;
  const clock =
    at === null || timeZone === undefined
      ? undefined
      : clockTimeOnDay(at, timeZone, wrap.date);
  return at === null || clock === undefined
    ? undefined
    : { at: at.getTime(), clock };
};

const disabledQuietClass =
  'disabled:cursor-not-allowed disabled:text-ink-faint disabled:hover:text-ink-faint';

/** What a folded report says of itself: its first paragraph, cut to the line. */
const openingOf = (document: ReadDocument): string => {
  for (const block of document.blocks) {
    if (block.kind === 'paragraph') {
      return richTextPlain(block.text);
    }
  }
  return 'A report was written for this day.';
};

type ReportLineProps = {
  readonly wrap: WrapArea;
  readonly regionId: string;
  readonly shown: boolean;
  readonly onToggle: () => void;
};

/** A closed day's row: the report's first words while it is folded, and who wrote it, on one line. */
const FoldedReportLine = ({
  wrap,
  regionId,
  shown,
  onToggle,
  opening,
}: ReportLineProps & { readonly opening: string }) => (
  <RowFoldLine
    toggle={
      <RowFoldToggle
        controls={regionId}
        hide="Hide the report"
        onToggle={onToggle}
        open={shown}
        show="Show the report"
      />
    }
  >
    <FoldedWords className="text-ink" open={shown}>
      {opening}
    </FoldedWords>
    {wrap.reportModel === null ? null : (
      <p className="max-w-[40%] shrink-0 truncate text-ink-muted text-sm">
        {wrap.reportModel}
      </p>
    )}
  </RowFoldLine>
);

/** An open day's row: the control that shows the report, locked until the day is rated. */
const OpenReportLine = ({
  wrap,
  regionId,
  shown,
  onToggle,
  unlocked,
}: ReportLineProps & { readonly unlocked: boolean }) => {
  const lockId = useId();
  return (
    <>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <Button
          aria-controls={regionId}
          aria-describedby={unlocked ? undefined : lockId}
          aria-expanded={shown}
          className={disabledQuietClass}
          disabled={!unlocked}
          onClick={onToggle}
          variant="quiet"
        >
          {shown ? 'Hide the report' : 'Show the report'}
        </Button>
        {wrap.reportModel === null ? null : (
          <p className="text-ink-muted text-sm">By {wrap.reportModel}</p>
        )}
      </div>
      <Collapsible open={!unlocked} unmountWhenClosed={true}>
        <p className="pb-2 text-ink-muted text-sm" id={lockId}>
          Rate the day first. The report opens once all three ratings are in.
        </p>
      </Collapsible>
    </>
  );
};

const NoReport = ({ closed }: { readonly closed: boolean }) => (
  <DayRow offset={closed ? 'control' : 'text'} title={title}>
    <p
      className={`text-ink-muted ${closed ? 'flex min-h-11 items-center' : ''}`}
    >
      There is no report for this day. /wrap writes one when it runs.
    </p>
  </DayRow>
);

export const DayReport = ({
  wrap,
  unlocked,
  closed,
  onToWriting,
  timeZone,
}: DayReportProps) => {
  // The report folds again whenever the day is closed or reopened, so a day
  // closed with its report open still folds to one line a row.
  const [view, setView] = useState({ closed, open: false });
  if (view.closed !== closed) {
    setView({ closed, open: false });
  }
  const [wide, setWide] = useState(false);
  const headingId = useId();
  const regionId = useId();
  const { reportDocument } = wrap;
  if (reportDocument === null) {
    return <NoReport closed={closed} />;
  }

  const document = readReportDocument(reportDocument);
  // A closed day's ratings can no longer be swayed, so its report is open to
  // read whatever was rated.
  const shown = view.open && (unlocked || closed);
  // The panel and the timeline take one width between them, so the timeline
  // never runs off the panel, not even while the report folds away.
  const shownWide = wide && shown;
  const line = {
    onToggle: () => setView((current) => ({ closed, open: !current.open })),
    regionId,
    shown,
    wrap,
  };
  return (
    <section aria-labelledby={headingId} className={closed ? '' : 'py-2.5'}>
      <PanelRow
        below={
          <Collapsible id={regionId} open={shown} unmountWhenClosed={true}>
            <div className="pt-3 pb-7">
              <DayReportView
                areaMinutes={areaMinutesOf(wrap.dayMetrics)}
                document={document}
                onWideChange={setWide}
                timeZone={timeZone}
                wide={shownWide}
                wrapped={wrapTimeOf(wrap, timeZone)}
              />
              <Button className="mt-6" onClick={onToWriting} variant="quiet">
                Go to the writing
              </Button>
            </div>
          </Collapsible>
        }
        className="py-2.5"
        label={
          <RowHeading id={headingId} offset="control">
            {title}
          </RowHeading>
        }
        sunken={!closed || shown}
        wide={shownWide}
      >
        {closed ? (
          <FoldedReportLine {...line} opening={openingOf(document)} />
        ) : (
          <OpenReportLine {...line} unlocked={unlocked} />
        )}
      </PanelRow>
    </section>
  );
};
