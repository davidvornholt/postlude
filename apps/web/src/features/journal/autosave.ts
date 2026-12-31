import { journalWriteConflictMessage } from './errors/journal-errors.ts';
import type { EntryDraft } from './schemas/entry.ts';
import { storedScriptureLineOf } from './scripture-reference.ts';
import { storableText } from './storable-text.ts';

export type SaveStatus = 'saving' | 'failed' | 'unsaved' | 'saved';

export type AutosaveFailure = {
  /** `network` is any failure without a clear answer, so it may have committed. */
  readonly kind: 'authentication' | 'conflict' | 'network';
  readonly message: string;
};

export const conflictFailure: AutosaveFailure = {
  kind: 'conflict',
  message: journalWriteConflictMessage,
};

export type AutosaveState = {
  /** The newest text, whether or not anyone has been told about it yet. */
  readonly draft: EntryDraft;
  /** The newest text the server has confirmed it holds. */
  readonly stored: ConfirmedDraft;
  /** The snapshot currently being written, or nothing when none is. */
  readonly inFlight: EntryDraft | undefined;
  /** Conflicts stay actionable and block writes until current prose matches. */
  readonly failure: AutosaveFailure | undefined;
  /**
   * Sent snapshots whose network failure may have hidden a committed write.
   * While there are any, the last confirmed copy proves nothing and even an
   * undo back to it has to be sent. Later failures, such as an expired
   * sign-in, say nothing about those writes, so only a confirmed save or a
   * fresh server copy clears them.
   */
  readonly unconfirmedWrites: ReadonlyArray<EntryDraft>;
};

export type ConfirmedDraft = {
  readonly draft: EntryDraft;
  readonly revision: number;
};

export type AutosaveCommand =
  | { readonly _tag: 'save'; readonly draft: EntryDraft }
  | { readonly _tag: 'schedule' }
  | { readonly _tag: 'cancel' };

export type AutosaveEvent =
  | { readonly _tag: 'edited'; readonly draft: EntryDraft }
  /** The writer chose what to keep of both versions, on the revision they saw. */
  | { readonly _tag: 'resolved'; readonly draft: EntryDraft }
  | { readonly _tag: 'quiet' }
  | { readonly _tag: 'flush' }
  | { readonly _tag: 'stored'; readonly revision: number }
  | { readonly _tag: 'failed'; readonly failure: AutosaveFailure };

type Step = readonly [AutosaveState, ReadonlyArray<AutosaveCommand>];

const storedAlike = (a: string, b: string): boolean =>
  a === b || storableText(a) === storableText(b);

/** Whether the table would hold the same texts for both. */
export const sameDraft = (a: EntryDraft, b: EntryDraft): boolean =>
  a.date === b.date &&
  storedAlike(a.journalMarkdown, b.journalMarkdown) &&
  storedAlike(a.scriptureMarkdown, b.scriptureMarkdown) &&
  storedAlike(a.scriptureReference, b.scriptureReference);

/** Whether the table would keep the same passage or topic for both lines. */
export const sameScriptureLine = (a: string, b: string): boolean =>
  storedScriptureLineOf(storableText(a)) ===
  storedScriptureLineOf(storableText(b));

/**
 * The draft with the newer copy's passage line where both mean the same. The
 * table keeps a passage in house style, which is no change by anyone.
 */
export const withStoredLine = (
  draft: EntryDraft,
  newer: EntryDraft,
): EntryDraft =>
  sameScriptureLine(draft.scriptureReference, newer.scriptureReference)
    ? { ...draft, scriptureReference: newer.scriptureReference }
    : draft;

/** A page that has just opened: what is on screen is what the table holds. */
export const openAutosave = (stored: ConfirmedDraft): AutosaveState => ({
  draft: stored.draft,
  stored,
  inFlight: undefined,
  failure: undefined,
  unconfirmedWrites: [],
});

/**
 * A page that opens with the tab's recovery copy. A save from before the
 * reload can still be on its way and commit while the revision both build on
 * is the current one. So whatever the writer wants next, an undo included, is
 * sent once more, and whichever commits second is refused. A copy on an older
 * revision would only be refused again, so it opens as the conflict it is.
 */
export const openRecovered = (
  stored: ConfirmedDraft,
  recovered: EntryDraft,
): AutosaveState => {
  const opened = openAutosave(stored);
  if (recovered.baseRevision === stored.revision) {
    return { ...opened, draft: recovered, unconfirmedWrites: [recovered] };
  }
  const draft = withStoredLine(recovered, stored.draft);
  return sameDraft(draft, stored.draft)
    ? opened
    : { ...opened, draft, failure: conflictFailure };
};

export const hasUnconfirmedWrite = (state: AutosaveState): boolean =>
  state.unconfirmedWrites.length > 0;

const rememberedUnconfirmedWrites = 10;

/**
 * Keep the first unconfirmed write and the latest ones. The first is the
 * likeliest to have committed, because a dropped connection usually fails every
 * later send before it reaches the server; the latest cover a flaky
 * connection. A write that falls out only means its fresh copy is reported as
 * a conflict, as for another tab's save.
 */
const rememberUnconfirmedWrite = (
  writes: ReadonlyArray<EntryDraft>,
  sent: EntryDraft,
): ReadonlyArray<EntryDraft> => {
  const remembered = [...writes, sent];
  return remembered.length <= rememberedUnconfirmedWrites
    ? remembered
    : [remembered[0], ...remembered.slice(1 - rememberedUnconfirmedWrites)];
};

/** The page has read a newer server copy than the one the draft builds on. */
export const hasStaleBase = ({ draft, stored }: AutosaveState): boolean =>
  stored.revision > draft.baseRevision;

/** The server's text that a refused draft has to be weighed against, once read. */
export const newerVersionOf = (state: AutosaveState): EntryDraft | undefined =>
  state.failure?.kind === 'conflict' && hasStaleBase(state)
    ? state.stored.draft
    : undefined;

export const saveStatus = (state: AutosaveState): SaveStatus => {
  if (state.inFlight !== undefined) {
    return 'saving';
  }
  if (state.failure !== undefined) {
    return 'failed';
  }
  return !hasUnconfirmedWrite(state) &&
    sameDraft(state.draft, state.stored.draft)
    ? 'saved'
    : 'unsaved';
};

/**
 * The text on screen is what a server copy newer than its base holds, so there
 * is nothing left to save, and no save sent on the old base can commit anymore.
 */
const matchesNewerCopy = (state: AutosaveState): boolean =>
  hasStaleBase(state) && sameDraft(state.draft, state.stored.draft);

const beginSave = (state: AutosaveState): Step => {
  if (state.inFlight !== undefined) {
    return [state, []];
  }
  if (state.failure?.kind === 'conflict') {
    return [state, [{ _tag: 'cancel' }]];
  }
  if (
    !hasUnconfirmedWrite(state) &&
    sameDraft(state.draft, state.stored.draft)
  ) {
    return [state, [{ _tag: 'cancel' }]];
  }
  return [
    { ...state, inFlight: state.draft },
    [{ _tag: 'save', draft: state.draft }],
  ];
};

/** Confirm the in-flight snapshot, then send any newer draft. */
const settleStored = (state: AutosaveState, revision: number): Step => {
  if (state.inFlight === undefined) {
    return [state, []];
  }
  const confirmedDraft = { ...state.inFlight, baseRevision: revision };
  const rebasedDraft = { ...state.draft, baseRevision: revision };
  const settled: AutosaveState = {
    ...state,
    draft: rebasedDraft,
    stored: { draft: confirmedDraft, revision },
    inFlight: undefined,
    failure: undefined,
    unconfirmedWrites: [],
  };
  return sameDraft(settled.draft, settled.stored.draft)
    ? [settled, []]
    : [
        { ...settled, inFlight: rebasedDraft },
        [{ _tag: 'save', draft: rebasedDraft }],
      ];
};

/**
 * Ignore a stale failure. Newer prose, an undo included, is sent against the
 * same base revision: if the failed write was committed, the server refuses it
 * as a conflict instead of overwriting anything.
 */
const settleFailed = (state: AutosaveState, failure: AutosaveFailure): Step => {
  if (state.inFlight === undefined) {
    return [state, []];
  }
  if (matchesNewerCopy(state)) {
    return [openAutosave(state.stored), [{ _tag: 'cancel' }]];
  }
  if (failure.kind === 'conflict') {
    // The draft stays as the writer left it, also after an undo: the text on
    // screen is the only copy of what they want, and an undo can be what
    // brought back a deleted paragraph.
    return [{ ...state, inFlight: undefined, failure }, [{ _tag: 'cancel' }]];
  }
  if (
    failure.kind === 'authentication' &&
    !hasUnconfirmedWrite(state) &&
    sameDraft(state.draft, state.stored.draft)
  ) {
    // A refused sign-in wrote nothing, so the undo is what the server holds.
    return [
      { ...state, inFlight: undefined, failure: undefined },
      [{ _tag: 'cancel' }],
    ];
  }
  const failed: AutosaveState = {
    ...state,
    failure,
    unconfirmedWrites:
      failure.kind === 'network'
        ? rememberUnconfirmedWrite(state.unconfirmedWrites, state.inFlight)
        : state.unconfirmedWrites,
  };
  if (!sameDraft(state.draft, state.inFlight)) {
    return [
      { ...failed, inFlight: state.draft },
      [{ _tag: 'save', draft: state.draft }],
    ];
  }
  return [{ ...failed, inFlight: undefined }, []];
};

const settling: Record<
  Exclude<
    AutosaveEvent,
    { readonly _tag: 'edited' | 'failed' | 'resolved' | 'stored' }
  >['_tag'],
  (state: AutosaveState) => Step
> = {
  quiet: beginSave,
  flush: beginSave,
};

const editDraft = (state: AutosaveState, draft: EntryDraft): Step => {
  const edited: AutosaveState = { ...state, draft };

  if (state.inFlight === undefined && matchesNewerCopy(edited)) {
    return [openAutosave(state.stored), [{ _tag: 'cancel' }]];
  }
  if (
    state.inFlight === undefined &&
    !hasUnconfirmedWrite(state) &&
    sameDraft(draft, state.stored.draft)
  ) {
    return state.failure?.kind === 'conflict'
      ? [edited, [{ _tag: 'cancel' }]]
      : [{ ...edited, failure: undefined }, [{ _tag: 'cancel' }]];
  }
  return [edited, [{ _tag: 'schedule' }]];
};

/**
 * Go on with what the writer chose to keep. No save sent on the old base can
 * commit anymore. If the server's text moved on again after the revision the
 * choice was made on, the choice itself is weighed against that newer text.
 */
const resolveConflict = (state: AutosaveState, draft: EntryDraft): Step => {
  if (state.inFlight !== undefined) {
    return [state, []];
  }
  if (sameDraft(draft, state.stored.draft)) {
    return [openAutosave(state.stored), [{ _tag: 'cancel' }]];
  }
  const resolved = { ...openAutosave(state.stored), draft };
  return hasStaleBase(resolved)
    ? [{ ...resolved, failure: conflictFailure }, [{ _tag: 'cancel' }]]
    : beginSave(resolved);
};

export const advanceAutosave = (
  state: AutosaveState,
  event: AutosaveEvent,
): Step => {
  if (event._tag === 'edited') {
    return editDraft(state, event.draft);
  }
  if (event._tag === 'resolved') {
    return resolveConflict(state, event.draft);
  }
  if (event._tag === 'failed') {
    return settleFailed(state, event.failure);
  }
  if (event._tag === 'stored') {
    return settleStored(state, event.revision);
  }
  return settling[event._tag](state);
};
