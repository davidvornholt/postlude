import { expect, it } from 'bun:test';

import {
  type AutosaveCommand,
  type AutosaveEvent,
  type AutosaveState,
  advanceAutosave,
  openAutosave,
  saveStatus,
} from './autosave.ts';
import { createAutosaveCoordinator } from './autosave-coordinator.ts';
import {
  conflictKeeping,
  observe,
  openDay,
  original,
  reloadRoute,
  reopenDay,
  savedAs,
  saveFromAnotherTab,
  settleEffects,
} from './autosave-lost-response.test-support.ts';

import { journalWriteConflictMessage } from './errors/journal-errors.ts';
import type { DraftRecovery } from './recoverable-draft.ts';
import { decodeSaveConfirmation } from './save-confirmation.ts';
import type { EntryDraft } from './schemas/entry.ts';

const signInExpired = 401;

const draft: EntryDraft = {
  date: '2026-08-27',
  journalMarkdown: '',
  scriptureMarkdown: '',
  scriptureReference: '',
  baseRevision: 100,
};
const writeConflictStatus = 409;
const currentRevision = 101;
const conflictFailure = {
  kind: 'conflict',
  message: journalWriteConflictMessage,
} as const;

const rejectConflict = (): Promise<unknown> =>
  decodeSaveConfirmation(
    new Response(journalWriteConflictMessage, { status: writeConflictStatus }),
  );

const run = (
  events: ReadonlyArray<AutosaveEvent>,
  from: AutosaveState = openAutosave({
    draft,
    revision: draft.baseRevision,
  }),
): { state: AutosaveState; commands: ReadonlyArray<AutosaveCommand> } => {
  let state = from;
  const commands: Array<AutosaveCommand> = [];
  for (const event of events) {
    const [next, issued] = advanceAutosave(state, event);
    state = next;
    commands.push(...issued);
  }
  return { state, commands };
};

it('keeps a conflict and the text on screen after an in-flight undo', () => {
  const { state, commands } = run([
    { _tag: 'edited', draft: { ...draft, journalMarkdown: 'Undone prose.' } },
    { _tag: 'quiet' },
    { _tag: 'edited', draft },
    { _tag: 'failed', failure: conflictFailure },
  ]);

  expect(commands.at(-1)).toEqual({ _tag: 'cancel' });
  expect(state.failure).toBe(conflictFailure);
  expect(state.draft).toEqual(draft);
  expect(saveStatus(state)).toBe('failed');

  const undoneAgain = run([{ _tag: 'edited', draft }], state).state;
  expect(undoneAgain.failure).toBe(conflictFailure);
  expect(saveStatus(undoneAgain)).toBe('failed');
});

it("keeps a paragraph put back while another tab's save refused its deletion", async () => {
  const day = openDay();
  day.coordinator.edit({ journalMarkdown: 'Two paragraphs' });
  await settleEffects();
  day.server.holdNextResponse();
  day.coordinator.edit({ journalMarkdown: 'One' });
  await settleEffects();
  await saveFromAnotherTab(day.server, 'Words from another tab');
  day.coordinator.edit({ journalMarkdown: 'Two paragraphs' });
  day.server.releaseResponses();
  await settleEffects();

  expect(observe(day)).toEqual(conflictKeeping('Two paragraphs'));
});

it('does not resubmit newer prose against the same conflicted revision', () => {
  const first = { ...draft, journalMarkdown: 'Sent first.' };
  const later = { ...draft, journalMarkdown: 'Typed later.' };
  const { state, commands } = run([
    { _tag: 'edited', draft: first },
    { _tag: 'quiet' },
    { _tag: 'edited', draft: later },
    { _tag: 'failed', failure: conflictFailure },
    { _tag: 'flush' },
  ]);

  expect(commands.filter((command) => command._tag === 'save')).toHaveLength(1);
  expect(state.draft).toEqual(later);
  expect(saveStatus(state)).toBe('failed');
});

it('does not overwrite newer server prose after a stale-base conflict', async () => {
  let recovered: EntryDraft | undefined;
  const recovery: DraftRecovery = {
    read: () => recovered,
    retain: (next) => {
      recovered = next;
    },
    clear: () => {
      recovered = undefined;
    },
  };
  const stored = { draft, revision: draft.baseRevision };
  const coordinator = createAutosaveCoordinator({
    stored,
    save: rejectConflict,
    recovery,
  });

  coordinator.edit({ journalMarkdown: 'Stale tab prose.' });
  coordinator.flush();
  coordinator.edit({ journalMarkdown: '' });
  await settleEffects();

  expect(coordinator.snapshot().failure).toEqual({
    kind: 'conflict',
    message: journalWriteConflictMessage,
  });
  expect(coordinator.snapshot().stored).toEqual(stored);
  expect(coordinator.snapshot().draft.journalMarkdown).toBe('');
  expect(recovered?.journalMarkdown).toBe('');

  const current = {
    draft: {
      ...draft,
      journalMarkdown: 'Other tab prose.',
      baseRevision: currentRevision,
    },
    revision: currentRevision,
  };
  const sent: Array<EntryDraft> = [];
  let server = current;
  coordinator.update(current, (next) => {
    sent.push(next);
    server = { draft: next, revision: currentRevision + 1 };
    return Promise.resolve({ revision: server.revision });
  });
  expect(coordinator.snapshot().failure).toEqual({
    kind: 'conflict',
    message: journalWriteConflictMessage,
  });
  expect(coordinator.snapshot().stored).toEqual(current);
  expect(coordinator.snapshot().draft).toEqual(draft);
  expect(recovered).toEqual(coordinator.snapshot().draft);

  coordinator.flush();
  await settleEffects();

  expect(sent).toHaveLength(0);
  expect(server).toEqual(current);
  expect(coordinator.snapshot().stored).toEqual(current);
  expect(saveStatus(coordinator.snapshot())).toBe('failed');
  expect(recovered?.journalMarkdown).toBe('');
});

it('settles a conflict when current server prose matches the recovery', async () => {
  let recovered: EntryDraft | undefined;
  const recovery: DraftRecovery = {
    read: () => recovered,
    retain: (next) => {
      recovered = next;
    },
    clear: () => {
      recovered = undefined;
    },
  };
  const coordinator = createAutosaveCoordinator({
    stored: { draft, revision: draft.baseRevision },
    save: rejectConflict,
    recovery,
  });

  coordinator.edit({ journalMarkdown: 'Shared prose.' });
  coordinator.flush();
  await settleEffects();
  const current = {
    draft: {
      ...draft,
      journalMarkdown: 'Shared prose.',
      baseRevision: currentRevision,
    },
    revision: currentRevision,
  };
  let followUpSaves = 0;
  coordinator.update(current, () => {
    followUpSaves += 1;
    return Promise.resolve({ revision: currentRevision + 1 });
  });
  coordinator.flush();
  await settleEffects();

  expect(coordinator.snapshot()).toEqual(openAutosave(current));
  expect(followUpSaves).toBe(0);
  expect(recovered).toBeUndefined();
});

it('settles a conflict once an edit matches the newer server text', async () => {
  const day = openDay();
  day.server.holdNextResponse();
  day.coordinator.edit({ journalMarkdown: 'One' });
  await settleEffects();
  await saveFromAnotherTab(day.server, 'One');
  day.coordinator.edit({ journalMarkdown: original.journalMarkdown });
  day.server.releaseResponses();
  await settleEffects();
  reloadRoute(day);
  expect(observe(day)).toEqual(conflictKeeping(original.journalMarkdown));

  day.coordinator.edit({ journalMarkdown: 'One' });
  day.coordinator.edit({ journalMarkdown: 'One, two' });
  await settleEffects();
  expect(observe(day)).toEqual(savedAs('One, two'));
});

it('keeps an undo when a save sent before a reload commits after it', async () => {
  const day = openDay();
  day.server.holdNextResponse();
  day.coordinator.edit({ journalMarkdown: 'One' });
  await settleEffects();
  day.coordinator.edit({ journalMarkdown: original.journalMarkdown });
  const reopened = reopenDay(day);
  await settleEffects();
  day.server.releaseResponses();
  reloadRoute(reopened);
  await settleEffects();

  expect(reopened.server.held().draft.journalMarkdown).toBe(
    original.journalMarkdown,
  );
  expect(observe(reopened)).toEqual(savedAs(original.journalMarkdown));
});

it('sends an undo made after a reload and an expired sign-in', async () => {
  const day = openDay();
  day.server.holdNextResponse();
  day.coordinator.edit({ journalMarkdown: 'One' });
  await settleEffects();
  day.server.expireSession(signInExpired);
  const reopened = reopenDay(day);
  await settleEffects();
  reopened.coordinator.edit({ journalMarkdown: original.journalMarkdown });
  expect(observe(reopened).status).not.toBe('saved');

  await settleEffects();
  day.server.signIn();
  day.server.releaseResponses();
  reopened.coordinator.flush();
  await settleEffects();
  expect(observe(reopened)).toEqual(conflictKeeping(original.journalMarkdown));
});

it('settles a refused save once the text matches the newer server text', async () => {
  const day = openDay();
  day.server.loseNextResponse();
  day.coordinator.edit({ journalMarkdown: 'One' });
  await settleEffects();
  await saveFromAnotherTab(day.server, 'Other tab');
  day.server.dropResponses();
  await settleEffects();
  day.server.holdNextResponse();
  reloadRoute(day);
  await settleEffects();
  day.coordinator.edit({ journalMarkdown: 'Other tab' });
  day.server.releaseResponses();
  await settleEffects();
  expect(observe(day)).toEqual(savedAs('Other tab'));
});

/**
 * The tab reopened with unsaved words after another tab saved, and its next
 * save is on its way with an expired sign-in.
 */
const reopenedOnStaleBase = async () => {
  const day = openDay();
  day.server.holdNextResponse();
  day.coordinator.edit({ journalMarkdown: 'One' });
  await settleEffects();
  await saveFromAnotherTab(day.server, 'Other tab');
  day.server.expireSession(signInExpired);
  day.server.holdNextResponse();
  const reopened = reopenDay(day);
  await settleEffects();
  return reopened;
};

it('builds on the newer server text once the writer has typed it', async () => {
  const day = await reopenedOnStaleBase();
  day.coordinator.edit({ journalMarkdown: 'Other tab' });
  day.server.releaseResponses();
  await settleEffects();
  day.server.signIn();
  day.coordinator.edit({ journalMarkdown: 'Other tab, and more' });
  await settleEffects();
  expect(observe(day)).toEqual(savedAs('Other tab, and more'));
});

it('does not call a server text saved that a later read replaced', async () => {
  const day = await reopenedOnStaleBase();
  day.server.releaseResponses();
  await settleEffects();
  day.server.signIn();
  await saveFromAnotherTab(day.server, 'Newer text');
  day.server.holdNextResponse();
  reloadRoute(day);
  await settleEffects();
  day.coordinator.edit({ journalMarkdown: 'Other tab' });
  day.server.releaseResponses();
  await settleEffects();
  expect(observe(day)).toEqual(conflictKeeping('Other tab'));
});
