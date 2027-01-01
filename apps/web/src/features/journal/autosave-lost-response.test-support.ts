/**
 * The tab and server for the lost-response tests: the real coordinator and
 * leave guard against an in-memory server that checks the base revision and
 * stores the passage line the way the entry repository does.
 */

import { Schema } from 'effect';

import {
  createAutosaveCoordinator,
  type SaveDraft,
} from './autosave-coordinator.ts';
import { saveStatus } from './autosave.ts';
import { journalWriteConflictMessage } from './errors/journal-errors.ts';
import { createLeaveGuard } from './leave-guard.ts';
import type { DraftRecovery } from './recoverable-draft.ts';
import { decodeSaveConfirmation } from './save-confirmation.ts';
import {
  type EntryDraft,
  EntryDraftSchema,
  type SaveConfirmation,
} from './schemas/entry.ts';
import {
  parseScriptureReference,
  scriptureLineOf,
  scriptureTopicOf,
} from './scripture-reference.ts';

export const original: EntryDraft = {
  date: '2026-11-15',
  journalMarkdown: 'Original words',
  scriptureMarkdown: '',
  scriptureReference: '',
  baseRevision: 1,
};
const writeConflictStatus = 409;
const decodeDraft = Schema.decodeUnknownSync(EntryDraftSchema);

export const settleEffects = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
};

/** The passage line the day page shows after the repository stored `line`. */
const readBack = (line: string): string =>
  scriptureLineOf({
    scriptureReference: parseScriptureReference(line),
    scriptureTopic: scriptureTopicOf(line),
  });

/**
 * Commits like the entry repository, then lets a test lose the response or
 * hold it back.
 */
export const fakeServer = (start: EntryDraft = original) => {
  let held = { draft: start, revision: 1 };
  const history = [start.journalMarkdown];
  const lost: Array<() => void> = [];
  const heldBack: Array<() => void> = [];
  let loseNextResponse = false;
  let delayNextResponse = false;
  let holdNextResponse = false;
  let openTab = 0;
  let attempts = 0;
  let expiredSessionStatus: number | undefined;
  const answer = (
    response: () => Promise<SaveConfirmation>,
  ): Promise<SaveConfirmation> => {
    if (!holdNextResponse) {
      return response();
    }
    holdNextResponse = false;
    return new Promise((resolve, reject) => {
      heldBack.push(() => void response().then(resolve, reject));
    });
  };
  /** A closed tab gets no answers, though its saves still commit. */
  const save = (draft: EntryDraft): Promise<SaveConfirmation> => {
    const sentFrom = openTab;
    attempts += 1;
    return new Promise((resolve, reject) => {
      const whileOpen =
        <A>(deliver: (value: A) => void) =>
        (value: A): void => {
          if (sentFrom === openTab) {
            deliver(value);
          }
        };
      // A save sent before the sign-in expired still commits after it.
      const refused = expiredSessionStatus;
      answer(() =>
        refused === undefined ? commit(draft) : signInAgain(refused),
      ).then(whileOpen(resolve), whileOpen(reject));
    });
  };
  const signInAgain = (status: number): Promise<SaveConfirmation> =>
    decodeSaveConfirmation(new Response('Sign in again', { status }));
  const commit = (draft: EntryDraft): Promise<SaveConfirmation> => {
    if (draft.baseRevision !== held.revision) {
      return decodeSaveConfirmation(
        new Response(journalWriteConflictMessage, {
          status: writeConflictStatus,
        }),
      );
    }
    const revision = held.revision + 1;
    const arrived = decodeDraft(draft);
    held = {
      draft: {
        ...arrived,
        // Like the repository, an unchanged stored line is kept as it was.
        scriptureReference:
          arrived.scriptureReference.trim() === held.draft.scriptureReference
            ? held.draft.scriptureReference
            : readBack(arrived.scriptureReference),
        baseRevision: revision,
      },
      revision,
    };
    history.push(draft.journalMarkdown);
    if (delayNextResponse) {
      delayNextResponse = false;
      return new Promise((resolve) => {
        heldBack.push(() => resolve({ revision }));
      });
    }
    if (!loseNextResponse) {
      return Promise.resolve({ revision });
    }
    loseNextResponse = false;
    return new Promise((_, reject) => {
      lost.push(() => reject(new TypeError('Connection closed after commit')));
    });
  };
  return {
    save,
    held: () => held,
    /** Every journal text the server has held, the current one last. */
    history: (): ReadonlyArray<string> => history,
    /** How many saves were sent, refused ones included. */
    attempts: () => attempts,
    loseNextResponse: () => {
      loseNextResponse = true;
    },
    /** The save commits only once it is released. */
    holdNextResponse: () => {
      holdNextResponse = true;
    },
    /** The save commits at once, and only its answer waits. */
    delayNextResponse: () => {
      delayNextResponse = true;
    },
    closeTab: () => {
      openTab += 1;
    },
    releaseResponses: () => {
      for (const release of heldBack.splice(0)) {
        release();
      }
    },
    expireSession: (status: number) => {
      expiredSessionStatus = status;
    },
    signIn: () => {
      expiredSessionStatus = undefined;
    },
    dropResponses: () => {
      for (const drop of lost.splice(0)) {
        drop();
      }
    },
  };
};

const guardedTab = (recovered?: EntryDraft) => {
  const target = new EventTarget();
  let retained = recovered;
  const memory: DraftRecovery = {
    read: () => retained,
    retain: (draft) => {
      retained = draft;
    },
    clear: () => {
      retained = undefined;
    },
  };
  return {
    recovery: createLeaveGuard(() => target)(memory),
    retained: () => retained,
    closingIsQuestioned: () => {
      const closing = new Event('beforeunload', { cancelable: true });
      target.dispatchEvent(closing);
      return closing.defaultPrevented;
    },
  };
};

export const openDay = (
  save: (server: ReturnType<typeof fakeServer>) => SaveDraft = (server) =>
    server.save,
  start: EntryDraft = original,
) => {
  const server = fakeServer(start);
  const tab = guardedTab();
  const coordinator = createAutosaveCoordinator({
    stored: { draft: start, revision: 1 },
    save: save(server),
    recovery: tab.recovery,
    quietPeriodMs: 0,
  });
  return { server, tab, coordinator };
};

/** The tab reloads: a new page from the server's text and the recovery copy. */
export const reopenDay = ({
  server,
  tab: closed,
}: ReturnType<typeof openDay>): ReturnType<typeof openDay> => {
  server.closeTab();
  const tab = guardedTab(closed.retained());
  const { draft, revision } = server.held();
  const coordinator = createAutosaveCoordinator({
    stored: { draft, revision },
    save: server.save,
    recovery: tab.recovery,
    quietPeriodMs: 0,
  });
  coordinator.flush();
  return { server, tab, coordinator };
};

/** What the writer would see, keep and be asked when closing the tab. */
export const observe = ({ tab, coordinator }: ReturnType<typeof openDay>) => ({
  displayed: coordinator.snapshot().draft.journalMarkdown,
  status: saveStatus(coordinator.snapshot()),
  recovery: tab.retained()?.journalMarkdown,
  closingIsQuestioned: tab.closingIsQuestioned(),
});

/** What the day route does when its loader returns a fresh server copy. */
export const reloadRoute = ({
  server,
  coordinator,
}: ReturnType<typeof openDay>) => {
  coordinator.update(server.held(), server.save);
  coordinator.flush();
};

export const saveFromAnotherTab = async (
  server: ReturnType<typeof fakeServer>,
  journalMarkdown: string,
): Promise<void> => {
  const { draft, revision } = server.held();
  await server.save({ ...draft, journalMarkdown, baseRevision: revision });
};

export const savedAs = (journalMarkdown: string) => ({
  displayed: journalMarkdown,
  status: 'saved' as const,
  recovery: undefined,
  closingIsQuestioned: false,
});

export const conflictKeeping = (journalMarkdown: string) => ({
  displayed: journalMarkdown,
  status: 'failed' as const,
  recovery: journalMarkdown,
  closingIsQuestioned: true,
});
