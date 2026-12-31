/**
 * The browser lifetime of one journal day's autosave.
 *
 * Components subscribe to this coordinator but do not own it. A request and
 * its queue therefore survive route unmounts, and the next mount for the same
 * date observes the same draft and in-flight save.
 */

import { Effect, Fiber } from 'effect';
import {
  type AutosaveCommand,
  type AutosaveEvent,
  type AutosaveState,
  advanceAutosave,
  type ConfirmedDraft,
  conflictFailure,
  hasStaleBase,
  hasUnconfirmedWrite,
  openAutosave,
  openRecovered,
  sameDraft,
  saveStatus,
  withStoredLine,
} from './autosave.ts';
import { autosaveFailureOf } from './autosave-error.ts';
import type { DraftRecovery } from './recoverable-draft.ts';
import { decodeSaveConfirmation } from './save-confirmation.ts';
import type { EntryDraft } from './schemas/entry.ts';
import { storedScriptureLineOf } from './scripture-reference.ts';
import { storableText } from './storable-text.ts';

export type SaveDraft = (draft: EntryDraft) => Promise<unknown>;

type CoordinatorOptions = {
  readonly stored: ConfirmedDraft;
  readonly save: SaveDraft;
  readonly recovery: DraftRecovery;
  readonly quietPeriodMs?: number;
  readonly onIdle?: () => void;
  readonly onConfirmed?: (stored: ConfirmedDraft) => void;
};

export type AutosaveCoordinator = {
  readonly snapshot: () => AutosaveState;
  readonly subscribe: (listener: () => void) => () => void;
  readonly edit: (fields: Partial<EntryDraft>) => void;
  readonly flush: () => void;
  readonly leave: () => void;
  readonly visibilityChanged: () => void;
  readonly update: (stored: ConfirmedDraft, save: SaveDraft) => void;
  /** Takes in a server copy read while the page is open. */
  readonly receive: (stored: ConfirmedDraft) => void;
  /** Saves what the writer kept of a refused draft and the newer text. */
  readonly resolve: (draft: EntryDraft) => void;
};

const defaultQuietPeriodMs = 1200;

/**
 * The server copy is exactly a snapshot this tab sent without learning the
 * outcome, as the repository stores it, at the revision that send would have
 * created. The repository keeps an unchanged stored passage line as it was
 * and rewrites any other in house style, so either form can come back. Even
 * if another tab happened to write the same text at that revision, building
 * on it loses nothing of theirs.
 */
const isOwnLostWrite = (
  state: AutosaveState,
  nextStored: ConfirmedDraft,
): boolean =>
  state.unconfirmedWrites.some((sent) => {
    const line = storableText(sent.scriptureReference);
    return (
      nextStored.revision === sent.baseRevision + 1 &&
      [line.trim(), storedScriptureLineOf(line)].some((scriptureReference) =>
        sameDraft({ ...sent, scriptureReference }, nextStored.draft),
      )
    );
  });

const reconcileServerState = (
  state: AutosaveState,
  nextStored: ConfirmedDraft,
): AutosaveState | undefined => {
  if (nextStored.revision <= state.stored.revision) {
    return undefined;
  }
  // After a conflict or a possibly committed write, or on a stale base, the old
  // confirmed copy says nothing about the server, so a draft that matches it
  // can still be what the writer wants kept.
  const nothingUnsaved =
    state.failure?.kind !== 'conflict' &&
    !hasUnconfirmedWrite(state) &&
    !hasStaleBase(state) &&
    sameDraft(state.draft, state.stored.draft);
  if (nothingUnsaved || sameDraft(state.draft, nextStored.draft)) {
    return openAutosave(nextStored);
  }
  if (isOwnLostWrite(state, nextStored)) {
    return {
      ...openAutosave(nextStored),
      draft: { ...state.draft, baseRevision: nextStored.revision },
    };
  }
  // The draft keeps its old base, so nothing overwrites a write this tab
  // never saw until the writer has chosen what to keep.
  const draft = withStoredLine(state.draft, nextStored.draft);
  return sameDraft(draft, nextStored.draft)
    ? openAutosave(nextStored)
    : { ...state, draft, stored: nextStored, failure: conflictFailure };
};

const newerServerState = (
  kept: ConfirmedDraft | undefined,
  arrived: ConfirmedDraft,
): ConfirmedDraft =>
  kept === undefined || arrived.revision > kept.revision ? arrived : kept;

const keepRecoveryInStep = (
  state: AutosaveState,
  recovery: DraftRecovery,
): void => {
  if (saveStatus(state) === 'saved') {
    recovery.clear(state.draft.date);
    return;
  }
  recovery.retain(state.draft);
};

const sendSave = (
  saving: SaveDraft,
  draft: EntryDraft,
  dispatch: (event: AutosaveEvent) => void,
): void => {
  Effect.runFork(
    Effect.tryPromise({
      try: async () => decodeSaveConfirmation(await saving(draft)),
      catch: autosaveFailureOf,
    }).pipe(
      Effect.match({
        onFailure: (failure) => dispatch({ _tag: 'failed', failure }),
        onSuccess: ({ revision }) => dispatch({ _tag: 'stored', revision }),
      }),
    ),
  );
};

const createQuietTimer = (periodMs: number, onQuiet: () => void) => {
  let scheduled: Fiber.Fiber<void, never> | undefined;
  return {
    running: (): boolean => scheduled !== undefined,
    cancel: (): void => {
      const pending = scheduled;
      scheduled = undefined;
      if (pending !== undefined) {
        Effect.runFork(Fiber.interrupt(pending));
      }
    },
    start: (): void => {
      scheduled = Effect.runFork(
        Effect.sleep(periodMs).pipe(
          Effect.andThen(
            Effect.sync(() => {
              scheduled = undefined;
              onQuiet();
            }),
          ),
        ),
      );
    },
  };
};

export const createAutosaveCoordinator = ({
  stored,
  save,
  recovery,
  quietPeriodMs = defaultQuietPeriodMs,
  onIdle,
  onConfirmed,
}: CoordinatorOptions): AutosaveCoordinator => {
  const recovered = recovery.read(stored.draft.date);
  let state =
    recovered === undefined
      ? openAutosave(stored)
      : openRecovered(stored, recovered);
  let saving = save;
  // A server copy that arrived while a save was in flight, weighed once the
  // save settles, because its answer may be the conflict this copy resolves.
  let deferredServerState: ConfirmedDraft | undefined;
  const quiet = createQuietTimer(quietPeriodMs, () =>
    dispatch({ _tag: 'quiet' }),
  );
  // After `onIdle`, the day's next page has a coordinator of its own, and a read
  // that answers late must not clear the recovery copy the two share.
  let released = false;
  const listeners = new Set<() => void>();

  const publish = (): void => {
    for (const listener of listeners) {
      listener();
    }
  };

  const acceptServerState = (nextStored: ConfirmedDraft): boolean => {
    if (state.inFlight !== undefined) {
      deferredServerState = newerServerState(deferredServerState, nextStored);
      return false;
    }
    const reconciled = reconcileServerState(state, nextStored);
    if (reconciled === undefined) {
      return false;
    }
    state = reconciled;
    keepRecoveryInStep(state, recovery);
    publish();
    return true;
  };

  const receive = (nextStored: ConfirmedDraft): void => {
    if (!released && acceptServerState(nextStored)) {
      dispatch({ _tag: 'flush' });
    }
  };

  const acceptDeferredServerState = (): void => {
    const deferred = deferredServerState;
    if (deferred === undefined || state.inFlight !== undefined) {
      return;
    }
    deferredServerState = undefined;
    receive(deferred);
  };

  const reportIdle = (): void => {
    if (
      listeners.size === 0 &&
      !quiet.running() &&
      saveStatus(state) === 'saved'
    ) {
      released = true;
      onIdle?.();
    }
  };

  const runCommand = (command: AutosaveCommand): void => {
    quiet.cancel();
    if (command._tag === 'save') {
      sendSave(saving, command.draft, dispatch);
    } else if (command._tag === 'schedule') {
      quiet.start();
    }
  };

  const dispatch = (event: AutosaveEvent): void => {
    const before = state;
    const [next, commands] = advanceAutosave(state, event);
    state = next;
    keepRecoveryInStep(state, recovery);
    publish();
    if (event._tag === 'stored' && before.inFlight !== undefined) {
      onConfirmed?.(state.stored);
    }
    for (const command of commands) {
      runCommand(command);
    }
    acceptDeferredServerState();
    reportIdle();
  };

  keepRecoveryInStep(state, recovery);

  return {
    snapshot: () => state,
    subscribe: (listener) => {
      released = false;
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        reportIdle();
      };
    },
    edit: (fields) => {
      released = false;
      dispatch({ _tag: 'edited', draft: { ...state.draft, ...fields } });
    },
    flush: () => dispatch({ _tag: 'flush' }),
    leave: () => dispatch({ _tag: 'flush' }),
    visibilityChanged: () => dispatch({ _tag: 'flush' }),
    update: (nextStored, nextSave) => {
      saving = nextSave;
      acceptServerState(nextStored);
    },
    receive,
    resolve: (draft) => dispatch({ _tag: 'resolved', draft }),
  };
};
