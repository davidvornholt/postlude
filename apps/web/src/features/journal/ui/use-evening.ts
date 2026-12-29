/**
 * The evening's state: the day's ratings, whether it is closed, and its agent
 * note, kept in step with the server.
 *
 * A rating shows as chosen at once and is saved behind it. Every write goes
 * through one queue for its day, in the order it was made, so two quick
 * choices can't land in the wrong order and closing the day waits for the
 * ratings before it. A rating whose save failed falls back to the stored one
 * and says why.
 *
 * The queue outlives the page, so leaving the day and coming back keeps that
 * order, and a page that comes back to a day with calls made in this tab reads
 * its evening again once they have landed.
 *
 * Closing the day and asking for a new note first wait for the writing to be
 * saved, because the note is written from the stored entry: closing a moment
 * after the last keystroke would otherwise write it from the text as it was a
 * few seconds earlier.
 *
 * The ratings sit above the writing and the closing below it, so one state
 * serves both, held by the page rather than by either part. The page keeps it
 * while the evening comes and goes, because the router can hand over a day
 * read again whose evening could not be read this time, or now could be. The
 * writing between the two parts must never be built anew for that, so the
 * state starts over from the evening as read instead, as if the parts had
 * just appeared. A failure is shown beside the part whose call failed.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { settleBrowserAutosaves } from '../browser-autosaves.ts';
import {
  refreshJournalView,
  subscribeToJournal,
} from '../browser-journal-events.ts';
import {
  eveningFailureMessageOf,
  unsavedWritingMessage,
} from '../evening-failure.ts';
import { weekStartOf } from '../insights-range.ts';
import type { AgentNoteView, WrapArea } from '../schemas/agent-area.ts';
import type { DayRating } from '../schemas/day-rating.ts';
import type { EveningActions, EveningView } from '../services/evening-fns.ts';
import { endsWeek } from '../week.ts';

type RatingValues = Pick<DayRating, 'energy' | 'progress' | 'repeatDay'>;

export type EveningBusy = 'closing' | 'reopening' | 'regenerating';

export type EveningFailure = {
  readonly message: string;
  readonly part: 'ratings' | 'closing';
};

export type Evening = {
  /** The stored ratings, with any choice still being saved shown over them. */
  readonly rating: DayRating;
  readonly wrap: WrapArea;
  /** The note as the server reported it, stale once the entry moved on. */
  readonly agentNote: AgentNoteView;
  readonly busy: EveningBusy | undefined;
  readonly failure: EveningFailure | undefined;
  readonly rate: (change: Partial<RatingValues>) => void;
  readonly close: () => void;
  readonly reopen: () => void;
  readonly regenerate: () => void;
};

/** Each day's queue, dropped once it runs dry. */
const queues = new Map<string, Promise<void>>();

/**
 * Days with calls made in this tab. A page that comes back to one of them may
 * show an evening read before those calls landed, even once the queue has run
 * dry: the loader's read can answer after them, and the router shows a day it
 * still holds with the evening it read on an earlier visit while it reads the
 * day again in the background. A read made here doesn't change what the
 * router holds, so a day is never taken off the list.
 */
const calledDays = new Set<string>();

const enqueue = (date: string, task: () => Promise<void>): void => {
  calledDays.add(date);
  const queue: Promise<void> = (queues.get(date) ?? Promise.resolve())
    .then(task)
    .then(() => {
      if (queues.get(date) === queue) {
        queues.delete(date);
      }
    });
  queues.set(date, queue);
};

const withoutSettled = (
  overlay: Partial<RatingValues>,
  change: Partial<RatingValues>,
): Partial<RatingValues> => {
  const remaining: Record<string, unknown> = { ...overlay };
  for (const [key, value] of Object.entries(change)) {
    if (remaining[key] === value) {
      delete remaining[key];
    }
  }
  return remaining as Partial<RatingValues>;
};

/**
 * The note's status with the entry's latest saved revision taken into account:
 * writing saved after the note was written makes it stale even though the
 * server called it current when the page loaded.
 */
const currentNoteOf = (
  note: AgentNoteView,
  entryRevision: number,
): AgentNoteView =>
  note.status === 'ready' &&
  note.basedOnRevision !== null &&
  entryRevision > note.basedOnRevision
    ? { ...note, status: 'stale' }
    : note;

const useLiveEvening = (
  date: string,
  initial: EveningView | undefined,
  readEvening: EveningActions['readEvening'],
) => {
  const [stored, setStored] = useState(initial?.rating);
  const [wrap, setWrap] = useState(initial?.wrap);
  const [agentNote, setAgentNote] = useState(initial?.agentNote);
  const [failure, setFailure] = useState<EveningFailure | undefined>();
  const [overlay, setOverlay] = useState<Partial<RatingValues>>({});
  const available = initial !== undefined;
  const [shown, setShown] = useState(available);
  if (shown !== available) {
    setShown(available);
    setStored(initial?.rating);
    setAgentNote(initial?.agentNote);
    setWrap(initial?.wrap);
    setOverlay({});
    setFailure(undefined);
  }

  const noteGenerationRef = useRef(0);
  const queuedReadRef = useRef(false);
  useEffect(() => {
    if (!(available && calledDays.has(date))) {
      return;
    }
    queuedReadRef.current = true;
    enqueue(date, async () => {
      queuedReadRef.current = false;
      try {
        const evening = await readEvening(date);
        setStored(evening.rating);
        setAgentNote(evening.agentNote);
        setWrap(evening.wrap);
      } catch (error) {
        setFailure({
          message: eveningFailureMessageOf(error),
          part: 'ratings',
        });
      }
    });
  }, [available, date, readEvening]);

  const latestRef = useRef(0);
  const refresh = useCallback(
    async (changed?: string) => {
      // A Sunday's note also depends on when the other days of its week closed.
      const concerned =
        changed === undefined ||
        changed === date ||
        (endsWeek(date) && weekStartOf(changed) === weekStartOf(date));
      if (!concerned) {
        return;
      }
      if (queuedReadRef.current) {
        return;
      }
      latestRef.current += 1;
      const request = latestRef.current;
      // A completion can reach the tab before closeDay returns pending.
      // Wait for that write, but never make a write wait for a live read.
      await queues.get(date);
      if (request !== latestRef.current) {
        return;
      }
      const generation = noteGenerationRef.current;
      const evening = await readEvening(date);
      if (request === latestRef.current) {
        setWrap(evening.wrap);
        if (generation === noteGenerationRef.current) {
          setAgentNote(evening.agentNote);
        }
      }
    },
    [date, readEvening],
  );

  useEffect(() => {
    if (!available) {
      return;
    }
    const unsubscribe = subscribeToJournal(refresh);
    return () => {
      latestRef.current += 1;
      unsubscribe();
    };
  }, [available, refresh]);

  const checkAfterMs = agentNote?.checkAfterMs;
  useEffect(() => {
    if (checkAfterMs === undefined) {
      return;
    }
    const timer = setTimeout(() => refreshJournalView(refresh), checkAfterMs);
    return () => clearTimeout(timer);
  }, [checkAfterMs, refresh]);

  // Discard an older read only once a new request has actually succeeded.
  const requested = (note: AgentNoteView) => {
    noteGenerationRef.current += 1;
    setAgentNote(note);
  };
  return {
    stored,
    setStored,
    wrap,
    agentNote,
    requested,
    failure,
    setFailure,
    overlay,
    setOverlay,
  };
};

/**
 * The evening of the day at `date`, or undefined while there is none to show:
 * before the day has begun, or when it couldn't be read with the day.
 */
export const useEvening = (
  date: string,
  initial: EveningView | undefined,
  actions: EveningActions,
  entryRevision: number,
): Evening | undefined => {
  const [busy, setBusy] = useState<EveningBusy | undefined>();
  const {
    stored,
    setStored,
    wrap,
    agentNote,
    requested,
    failure,
    setFailure,
    overlay,
    setOverlay,
  } = useLiveEvening(date, initial, actions.readEvening);

  const fail = (part: EveningFailure['part'], error: unknown): void =>
    setFailure({ message: eveningFailureMessageOf(error), part });

  if (
    initial === undefined ||
    wrap === undefined ||
    stored === undefined ||
    agentNote === undefined
  ) {
    return;
  }

  const rate = (change: Partial<RatingValues>): void => {
    setFailure(undefined);
    setOverlay((current) => ({ ...current, ...change }));
    enqueue(date, async () => {
      try {
        setStored(await actions.saveRating({ date, ...change }));
      } catch (error) {
        fail('ratings', error);
      } finally {
        setOverlay((current) => withoutSettled(current, change));
      }
    });
  };

  /** Runs one action of the day, with the writing saved first if it needs it. */
  const act = (
    kind: EveningBusy,
    run: () => Promise<void>,
    afterWriting: boolean,
  ): void => {
    setFailure(undefined);
    setBusy(kind);
    enqueue(date, async () => {
      try {
        if (afterWriting) {
          try {
            await settleBrowserAutosaves();
          } catch {
            setFailure({ message: unsavedWritingMessage, part: 'closing' });
            return;
          }
        }
        await run();
      } catch (error) {
        fail('closing', error);
      } finally {
        setBusy(undefined);
      }
    });
  };

  return {
    rating: { ...stored, ...overlay },
    wrap,
    agentNote: currentNoteOf(agentNote, entryRevision),
    busy,
    failure,
    rate,
    close: () =>
      act(
        'closing',
        async () => {
          const closed = await actions.closeDay(date);
          setStored(closed.rating);
          requested(closed.agentNote);
        },
        true,
      ),
    reopen: () =>
      act(
        'reopening',
        async () => setStored(await actions.reopenDay(date)),
        false,
      ),
    regenerate: () =>
      act(
        'regenerating',
        async () => requested(await actions.regenerateNote(date)),
        true,
      ),
  };
};
