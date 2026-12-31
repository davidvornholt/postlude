/**
 * Keeps an open day in step with the text the server holds.
 *
 * The day may be written on another device while this page is hidden, asleep
 * or out of focus. When the writer comes back, the page asks for the current
 * text at once and holds back typing until the answer is there, so nobody
 * writes on in a copy that is about to be replaced. That wait ends when the
 * read succeeds, fails or times out, or when the writer chooses not to wait.
 * A page with unsaved words is never held back.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  type AutosaveFailure,
  type ConfirmedDraft,
  saveStatus,
} from '../autosave.ts';
import type { AutosaveCoordinator } from '../autosave-coordinator.ts';
import { autosaveFailureOf } from '../autosave-error.ts';
import { subscribeToJournal } from '../browser-journal-events.ts';

export type ServerCopy = {
  readonly checking: boolean;
  /** The same as `checking`, but right from the event that began it. */
  readonly isChecking: () => boolean;
  readonly stopChecking: () => void;
  /** Why the newer text a refused save needs could not be read. */
  readonly unavailable: AutosaveFailure['kind'] | undefined;
  readonly retry: () => void;
};

const useCheck = () => {
  const [checking, setChecking] = useState(false);
  const checkingRef = useRef(false);
  const end = useCallback(() => {
    checkingRef.current = false;
    setChecking(false);
  }, []);
  const begin = useCallback(() => {
    checkingRef.current = true;
    setChecking(true);
  }, []);
  const isChecking = useCallback(() => checkingRef.current, []);
  return { begin, checking, end, isChecking };
};

export const useServerCopy = ({
  coordinator,
  read,
  wanted,
}: {
  readonly coordinator: AutosaveCoordinator | undefined;
  readonly read: () => Promise<ConfirmedDraft>;
  /** A save was refused and the text that refused it isn't known yet. */
  readonly wanted: boolean;
}): ServerCopy => {
  const { begin, checking, end, isChecking } = useCheck();
  const [unavailable, setUnavailable] = useState<ServerCopy['unavailable']>();

  useEffect(() => {
    if (coordinator === undefined) {
      return;
    }
    let latestReturn = 0;
    const receive = async () => coordinator.receive(await read());
    const unsubscribe = subscribeToJournal(
      // An event that names a day is about what agents wrote, not the entry.
      (changed) =>
        changed === undefined ? receive() : Promise.resolve(undefined),
      () => {
        if (saveStatus(coordinator.snapshot()) === 'saved') {
          begin();
        }
        latestReturn += 1;
        const thisReturn = latestReturn;
        receive()
          .catch(() => undefined)
          .finally(() => {
            if (thisReturn === latestReturn) {
              end();
            }
          });
      },
    );
    return () => {
      latestReturn += 1;
      end();
      unsubscribe();
    };
  }, [begin, coordinator, end, read]);

  const fetchNewer = useCallback(() => {
    setUnavailable(undefined);
    read().then(
      (current) => {
        coordinator?.receive(current);
        setUnavailable('network');
      },
      (error) => setUnavailable(autosaveFailureOf(error).kind),
    );
  }, [coordinator, read]);

  useEffect(() => {
    if (wanted) {
      fetchNewer();
    }
  }, [fetchNewer, wanted]);

  return {
    checking,
    isChecking,
    retry: fetchNewer,
    stopChecking: end,
    unavailable: wanted ? unavailable : undefined,
  };
};
