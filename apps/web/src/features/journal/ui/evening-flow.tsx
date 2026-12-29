/**
 * The ratings and the day's report above the writing, and the close and, on a
 * Sunday, the week's note below it, in the order the evening is spent.
 *
 * /wrap is started first, and the day is rated while it works. Its report
 * opens only once all three ratings are in, so its numbers can't colour any of
 * them. The report logs the time at the computer, so the writing after it is
 * for what the report can't know: why, what was thought and felt, and what
 * happened away from the screen. Closing needs the three ratings too and asks
 * an agent for the day in brief, and on a Sunday for the note on the week.
 *
 * The day is closed by pressing and holding its control, which lets a blind
 * down over the page (`use-close-hold.ts`). A closed day shows each of these
 * parts as one line: the three answers as a swatch and a word, and the time
 * the day was closed beside the way to reopen it.
 *
 * A day that hasn't begun by the server's clock can't be rated at all, and an
 * evening that couldn't be read leaves a line saying so where the ratings go.
 * Either way there is nothing to close.
 */

import { type RefObject, useId, useLayoutEffect, useRef } from 'react';

import { Button } from '#/shared/ui/action.tsx';
import { focusRingClass } from '#/shared/ui/design-classes.ts';
import { briefStateOf, weekNoteStateOf } from '../agent-note-state.ts';
import { closedSinceLabel } from '../clock-time.ts';
import {
  energyOptions,
  progressOptions,
  type RatingOption,
  repeatDayOptions,
} from '../evening-labels.ts';
import type { JournalDate } from '../journal-day.ts';
import { type DayRating, isDayRated } from '../schemas/day-rating.ts';
import { endsWeek } from '../week.ts';
import { AgentStatus, DayNoteText, WeekNoteText } from './agent-note.tsx';
import { DayReport } from './day-report.tsx';
import { DayRow } from './day-row.tsx';
import { MiniWindow } from './day-window.tsx';
import { RatingScale } from './rating-scale.tsx';
import type { CloseHold, ClosePress } from './use-close-hold.ts';
import type { Evening, EveningFailure } from './use-evening.ts';

const CLOSE_HINT = 'Answer all three ratings above to close the day.';

const FailureLine = ({
  failure,
  part,
}: {
  readonly failure: EveningFailure | undefined;
  readonly part: EveningFailure['part'];
}) => (
  <div aria-live="polite" role="status">
    {failure?.part === part ? (
      <p className="mt-3 text-critical">{failure.message}</p>
    ) : null}
  </div>
);

/**
 * The control that closes the day, and a line under it for what is still to
 * rate and for what the hold is doing. The line is always as tall as its
 * longest wording wraps to, so nothing below it moves.
 *
 * While the blind is coming down the control and its line are lifted above
 * it, on a ground of their own, so the press that holds the blind is never
 * covered by it. Once the hold is complete they go under the blind with the
 * rest of the page.
 */
const CloseTile = ({
  evening,
  hold,
}: {
  readonly evening: Evening;
  readonly hold: CloseHold;
}) => {
  const hintId = useId();
  const howId = useId();
  const { rating, busy } = evening;
  const rated = isDayRated(rating);
  const hint = rated ? undefined : CLOSE_HINT;
  const lifted =
    hold.phase === 'holding' ||
    hold.phase === 'auto' ||
    hold.phase === 'returning';
  return (
    <div className="mt-4">
      <div className={lifted ? 'relative z-50 -m-3 bg-room p-3' : ''}>
        <button
          aria-busy={busy === 'closing'}
          aria-describedby={hint === undefined ? howId : hintId}
          className={[
            'group/close relative flex h-14 w-full cursor-pointer touch-none select-none items-center justify-between gap-4 bg-sill px-5 text-left font-medium text-ink [--hold:0] [-webkit-touch-callout:none]',
            'disabled:cursor-not-allowed disabled:border disabled:border-border-strong disabled:bg-transparent disabled:text-ink-muted',
            focusRingClass,
          ].join(' ')}
          disabled={!rated || busy !== undefined}
          ref={hold.tileRef}
          type="button"
          {...hold.tileHandlers}
        >
          <span>{busy === 'closing' ? 'Closing…' : 'Close the day'}</span>
          {/* How to press it, in the words for the hand that is on it: a
              pointer holds, a keyboard presses once. The name stays "Close
              the day"; the description below says both. */}
          <span
            aria-hidden="true"
            className="font-normal text-sm group-disabled/close:hidden"
          >
            <span className="group-focus-visible/close:hidden">
              Press and hold
            </span>
            <span className="hidden group-focus-visible/close:inline">
              Press Enter
            </span>
          </span>
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-[5px] origin-left scale-x-(--hold) bg-ink group-disabled/close:hidden"
          />
        </button>
        <p className="mt-3 grid text-ink-muted text-sm">
          <span
            aria-hidden="true"
            className="invisible col-start-1 row-start-1"
          >
            {CLOSE_HINT}
          </span>
          <span className="col-start-1 row-start-1" id={hintId}>
            {hold.message === undefined ? hint : null}
          </span>
          <span
            aria-live="polite"
            className="col-start-1 row-start-1"
            role="status"
          >
            {hold.message}
          </span>
        </p>
        <span className="sr-only" id={howId}>
          Press and hold to close the day, or press Enter.
        </span>
      </div>
    </div>
  );
};

/** A closed day's line: that it is closed, since when, and the way to reopen it. */
const ClosedLine = ({
  evening,
  date,
  timeZone,
  reopenRef,
  onReopen,
}: {
  readonly evening: Evening;
  readonly date: JournalDate;
  readonly timeZone: string | undefined;
  readonly reopenRef: RefObject<HTMLButtonElement | null>;
  readonly onReopen: () => void;
}) => {
  const { rating, busy } = evening;
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-5 gap-y-2">
      <p className="font-medium text-ink">This day is closed.</p>
      {rating.closedAt === null || timeZone === undefined ? null : (
        <p className="text-ink-muted text-sm tabular-nums">
          {closedSinceLabel(rating.closedAt, timeZone, date)}
        </p>
      )}
      <Button
        aria-busy={busy === 'reopening'}
        className="border border-border-strong px-4 font-medium text-ink hover:border-ink"
        disabled={busy !== undefined}
        onClick={onReopen}
        ref={reopenRef}
        variant="plain"
      >
        {busy === 'reopening' ? 'Reopening…' : 'Reopen the day'}
      </Button>
    </div>
  );
};

/** One answer of a closed day: what was asked, the answer's light, and its word. */
const Answer = <Value extends string>({
  name,
  options,
  value,
}: {
  readonly name: string;
  readonly options: ReadonlyArray<RatingOption<Value>>;
  readonly value: Value | null;
}) => {
  const answer = options.find((option) => option.value === value);
  return answer === undefined ? null : (
    <div className="flex items-center gap-2.5">
      <dt className="text-ink-muted">{name}</dt>
      <dd className="flex items-center gap-2.5 font-medium text-ink">
        {/* The frame is the window's dark glass, which keeps the palest
            light apart from the room by day. */}
        <MiniWindow
          className="h-3.5 w-[22px] border border-pane"
          light={answer.step}
        />
        {answer.label}
      </dd>
    </div>
  );
};

const RatingSummary = ({ rating }: { readonly rating: DayRating }) => (
  <dl className="flex min-h-11 flex-wrap items-center gap-x-7 gap-y-1">
    <Answer name="Energy" options={energyOptions} value={rating.energy} />
    <Answer name="Progress" options={progressOptions} value={rating.progress} />
    <Answer
      name="Repeat it?"
      options={repeatDayOptions}
      value={rating.repeatDay}
    />
  </dl>
);

const Ratings = ({ evening }: { readonly evening: Evening }) => {
  const { rating, busy } = evening;
  const locked = busy === 'closing' || busy === 'reopening';
  return (
    <>
      <RatingScale
        disabled={locked}
        legend="Energy"
        onChange={(energy) => evening.rate({ energy })}
        options={energyOptions}
        value={rating.energy}
      />
      <RatingScale
        disabled={locked}
        legend="Progress"
        onChange={(progress) => evening.rate({ progress })}
        options={progressOptions}
        value={rating.progress}
      />
      <RatingScale
        disabled={locked}
        legend="Would you repeat this day?"
        onChange={(repeatDay) => evening.rate({ repeatDay })}
        options={repeatDayOptions}
        value={rating.repeatDay}
      />
    </>
  );
};

const ratingsTitle = 'Rate the day';

const ratingsIntro =
  'Rate it before you read the report, so its numbers can’t sway how the day felt.';

const unavailableMessage =
  'The ratings, the report and what agents wrote could not be loaded. Your writing is not affected. Reload the page to try again.';

export const EveningRatings = ({
  begun,
  evening,
  onToWriting,
  timeZone,
}: {
  /** False for a day that hasn't begun by the server's clock. */
  readonly begun: boolean;
  /** Undefined when the evening couldn't be read with the day. */
  readonly evening: Evening | undefined;
  readonly onToWriting: () => void;
  /** The zone the journal keeps its clock in, when it is known. */
  readonly timeZone: string | undefined;
}) => {
  if (!begun || evening === undefined) {
    return (
      <DayRow title={ratingsTitle}>
        <p className="text-pretty text-ink-muted">
          {begun
            ? unavailableMessage
            : 'This day has not begun yet. Rate it once it has.'}
        </p>
      </DayRow>
    );
  }
  const { rating } = evening;
  const closed = rating.closedAt !== null;
  return (
    <>
      <DayRow offset={closed ? 'control' : 'text'} title={ratingsTitle}>
        {closed ? (
          <RatingSummary rating={rating} />
        ) : (
          <>
            <p className="text-pretty text-ink-muted">{ratingsIntro}</p>
            <Ratings evening={evening} />
          </>
        )}
        <FailureLine failure={evening.failure} part="ratings" />
      </DayRow>
      <DayReport
        closed={closed}
        onToWriting={onToWriting}
        timeZone={timeZone}
        unlocked={isDayRated(rating)}
        wrap={evening.wrap}
      />
    </>
  );
};

/** How long a row takes to fold or unfold (`collapsible.tsx`), and a moment more. */
const foldMs = 340;

/** Whether rows fold at once, as they do for a reader who asks for less motion. */
const foldsAtOnce = (): boolean =>
  typeof globalThis.requestAnimationFrame !== 'function' ||
  (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true);

/**
 * Keeps an element at one height of the window while the rows above it fold
 * or unfold, by scrolling the page along with them, and leaves it whole in
 * the window. Returns how to stop.
 */
const keepInPlace = (element: HTMLElement, top: number): (() => void) => {
  let frame = 0;
  const until = foldsAtOnce() ? 0 : performance.now() + foldMs;
  const follow = () => {
    globalThis.scrollBy?.({
      behavior: 'instant',
      left: 0,
      top: element.getBoundingClientRect().top - top,
    });
    if (performance.now() < until) {
      frame = requestAnimationFrame(follow);
    } else {
      element.scrollIntoView?.({ block: 'nearest' });
    }
  };
  follow();
  return () => cancelAnimationFrame(frame);
};

/** Where the Reopen control stood and whether it held focus when it was pressed. */
type ReopenPress = { readonly focused: boolean; readonly top: number };

/** Shows a day just closed from its top, and returns how to stop looking for the control. */
const showClosedDay = (
  press: ClosePress,
  reopenRef: RefObject<HTMLButtonElement | null>,
): (() => void) | undefined => {
  globalThis.scrollTo?.({ behavior: 'instant', left: 0, top: 0 });
  if (!press.focused) {
    return;
  }
  reopenRef.current?.focus({ preventScroll: true });
  if (press.held) {
    // A pointer follows the eye, so the day is left showing from its top.
    return;
  }
  // A keyboard works where focus is, so the control is brought into view if
  // the fold left it below the window. The rows above are still folding, so
  // it is looked for once they have come to rest.
  const timer = setTimeout(
    () => reopenRef.current?.scrollIntoView?.({ block: 'nearest' }),
    foldsAtOnce() ? 0 : foldMs,
  );
  return () => clearTimeout(timer);
};

/** Keeps the control of a day just reopened where it was pressed, and returns how to stop. */
const showReopenedDay = (
  press: ReopenPress,
  tile: HTMLButtonElement,
): (() => void) => {
  if (press.focused) {
    tile.focus({ preventScroll: true });
  }
  return keepInPlace(tile, press.top);
};

/**
 * Closing or reopening the day replaces the control that was pressed with the
 * other one, and folds or unfolds the rows above it.
 *
 * A day closed here is shown from its top, so the blind rises on the whole
 * folded day and not on wherever the long page had been left. A day reopened
 * here keeps the control at the height it was pressed at while the page
 * unfolds above it. When focus was on the pressed control, it moves to the
 * one that took its place, so a keyboard stays where it was working.
 */
const usePlaceAcrossClosing = (
  closed: boolean,
  closePressRef: RefObject<ClosePress | undefined>,
  tileRef: RefObject<HTMLButtonElement | null>,
  reopenRef: RefObject<HTMLButtonElement | null>,
): (() => void) => {
  const reopenPressRef = useRef<ReopenPress | undefined>(undefined);
  const wasClosedRef = useRef(closed);
  const settleRef = useRef<(() => void) | undefined>(undefined);
  useLayoutEffect(() => {
    if (wasClosedRef.current === closed) {
      return;
    }
    wasClosedRef.current = closed;
    settleRef.current?.();
    settleRef.current = undefined;
    const closePress = closePressRef.current;
    const reopenPress = reopenPressRef.current;
    closePressRef.current = undefined;
    reopenPressRef.current = undefined;
    const tile = tileRef.current;
    if (closed && closePress !== undefined) {
      settleRef.current = showClosedDay(closePress, reopenRef);
    } else if (!closed && reopenPress !== undefined && tile !== null) {
      settleRef.current = showReopenedDay(reopenPress, tile);
    }
  }, [closed, closePressRef, tileRef, reopenRef]);
  useLayoutEffect(() => () => settleRef.current?.(), []);
  return () => {
    const reopen = reopenRef.current;
    reopenPressRef.current =
      reopen === null
        ? undefined
        : {
            focused: document.activeElement === reopen,
            top: reopen.getBoundingClientRect().top,
          };
  };
};

export const EveningClosing = ({
  evening,
  journalIsEmpty,
  hold,
  date,
  timeZone,
}: {
  readonly evening: Evening;
  readonly journalIsEmpty: boolean;
  readonly hold: CloseHold;
  readonly date: JournalDate;
  /** The zone the journal keeps its clock in, when it is known. */
  readonly timeZone: string | undefined;
}) => {
  const { rating, busy, agentNote } = evening;
  const closed = rating.closedAt !== null;
  const sunday = endsWeek(date);
  const asking = {
    blocked: busy !== undefined && busy !== 'regenerating',
    closed,
    onRegenerate: evening.regenerate,
    regenerating: busy === 'regenerating',
    status: agentNote.status,
  };
  const reopenRef = useRef<HTMLButtonElement>(null);
  const noteReopening = usePlaceAcrossClosing(
    closed,
    hold.closePressRef,
    hold.tileRef,
    reopenRef,
  );
  return (
    <>
      <DayRow offset={closed ? 'control' : 'text'} title="End of the day">
        {closed ? (
          <ClosedLine
            date={date}
            evening={evening}
            onReopen={() => {
              noteReopening();
              evening.reopen();
            }}
            reopenRef={reopenRef}
            timeZone={timeZone}
          />
        ) : (
          <>
            <p className="text-ink-muted">
              When the writing is done, close the day.
              {sunday ? null : ' An agent then writes the day in brief.'}
            </p>
            <CloseTile evening={evening} hold={hold} />
          </>
        )}
        <FailureLine failure={evening.failure} part="closing" />
        {sunday ? null : (
          <AgentStatus
            {...asking}
            className="mt-3"
            state={briefStateOf(agentNote, closed)}
          />
        )}
      </DayRow>
      {agentNote.dayNote === null ? null : (
        <DayRow title="Agent note">
          <DayNoteText
            journalIsEmpty={journalIsEmpty}
            text={agentNote.dayNote}
          />
        </DayRow>
      )}
      {sunday ? (
        <DayRow title="Week note">
          <AgentStatus
            {...asking}
            className={agentNote.weekNote === null ? '' : 'mb-4'}
            state={weekNoteStateOf(agentNote, closed)}
          />
          <WeekNoteText note={agentNote} />
        </DayRow>
      ) : null}
    </>
  );
};
