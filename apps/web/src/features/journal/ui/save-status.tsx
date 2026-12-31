/**
 * What the writer is told about the state of their words.
 *
 * The page saves itself, but successful autosaves are routine rather than an
 * event the interface should narrate. The visible line therefore stays on the
 * still promise "Autosave on", in the faintest ink, while a draft waits, saves
 * and settles; nothing on it moves while the words are being written. Only a
 * save that is still on its way after a few seconds changes the line, to say
 * so in the full ink, and so does a check for newer text that holds typing
 * back noticeably long. A save that failed says why and what to do. The
 * exact state remains available to assistive technology without becoming a
 * live announcement on every pause in writing.
 *
 * Nothing here is said in colour alone. Each state is its own words, and the
 * one that needs attention adds a control rather than a hue.
 */

import { useEffect, useState } from 'react';

import { ActionAnchor, Button } from '#/shared/ui/action.tsx';

import { eyebrowClass } from '#/shared/ui/design-classes.ts';
import type { AutosaveFailure, SaveStatus } from '../autosave.ts';

const assistiveWording: Record<Exclude<SaveStatus, 'failed'>, string> = {
  saved: 'All changes saved',
  saving: 'Saving changes',
  unsaved: 'Changes waiting to save',
};

/** Long enough for a save on a slow connection; past it, the wait is news. */
const slowSaveMs = 4000;

/** Long enough that a usual check on returning to the page changes nothing. */
const slowCheckMs = 400;

/** Past this, the writer is offered to write without waiting. */
const longCheckMs = 3000;

/** Whether something has been going on for longer than it should take. */
const useSlow = (active: boolean, afterMs: number): boolean => {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) {
      return;
    }
    const timer = setTimeout(() => setSlow(true), afterMs);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [active, afterMs]);
  return active && slow;
};

type SaveStatusProps = {
  readonly status: SaveStatus;
  readonly failure: AutosaveFailure | undefined;
  readonly onRetry: () => void;
  /** Typing is held back while the page asks for newer text. */
  readonly checking?: boolean;
  /** Lets the writer write before the check is done. */
  readonly onStopChecking?: () => void;
};

const failureAction = (
  failure: AutosaveFailure | undefined,
  onRetry: () => void,
) => {
  if (failure?.kind === 'authentication') {
    return (
      <ActionAnchor variant="quiet" href="/login">
        Sign in again
      </ActionAnchor>
    );
  }
  return failure?.kind === 'network' ? (
    <Button variant="quiet" onClick={onRetry} type="button">
      Try again
    </Button>
  ) : null;
};

export const SaveStatusLine = ({
  status,
  failure,
  onRetry,
  checking = false,
  onStopChecking,
}: SaveStatusProps) => {
  const slowSave = useSlow(status === 'saving', slowSaveMs);
  const slowCheck = useSlow(checking, slowCheckMs);
  const longCheck = useSlow(checking, longCheckMs);
  if (status === 'failed') {
    return (
      <p
        className={[eyebrowClass, 'flex items-baseline gap-4'].join(' ')}
        data-save-status={status}
      >
        <span aria-live="polite" className="text-critical">
          {failure?.message ?? 'This entry could not be saved.'}
        </span>
        {failureAction(failure, onRetry)}
      </p>
    );
  }

  let wording = 'Autosave on';
  if (slowCheck) {
    wording = 'Checking for newer text …';
  } else if (slowSave) {
    wording = 'Still saving …';
  }
  return (
    <p
      className={[
        eyebrowClass,
        'flex items-baseline gap-4',
        slowSave || slowCheck ? 'text-ink' : 'text-ink-faint',
      ].join(' ')}
      data-save-status={status}
    >
      <span aria-hidden="true">{wording}</span>
      <span className="sr-only">
        {slowCheck ? 'Checking for newer text' : assistiveWording[status]}
      </span>
      {longCheck && onStopChecking !== undefined ? (
        <Button variant="quiet" onClick={onStopChecking} type="button">
          Write without waiting
        </Button>
      ) : null}
    </p>
  );
};
