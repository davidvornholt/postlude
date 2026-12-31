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

import { ActionAnchor, Button } from '#/shared/ui/action.tsx';

import { eyebrowClass } from '#/shared/ui/design-classes.ts';
import type { AutosaveFailure, SaveStatus } from '../autosave.ts';
import type { JournalDate } from '../journal-day.ts';
import { signInHref } from '../sign-in-return.ts';
import { useSlow } from './use-slow.ts';

const assistiveWording: Record<Exclude<SaveStatus, 'failed'>, string> = {
  saved: 'All changes saved',
  saving: 'Saving changes',
  unsaved: 'Changes waiting to save',
};

/** Long enough for a save on a slow connection; past it, the wait is news. */
const slowSaveMs = 4000;

/** Long enough that a usual check on returning to the page changes nothing. */
const slowCheckMs = 400;

type SaveStatusProps = {
  readonly date: JournalDate;
  readonly status: SaveStatus;
  readonly failure: AutosaveFailure | undefined;
  readonly onRetry: () => void;
  /** Typing is held back while the page asks for newer text. */
  readonly checking?: boolean;
};

const failureAction = (
  date: JournalDate,
  failure: AutosaveFailure | undefined,
  onRetry: () => void,
) => {
  if (failure?.kind === 'authentication') {
    return (
      <ActionAnchor variant="quiet" href={signInHref(date)}>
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
  date,
  status,
  failure,
  onRetry,
  checking = false,
}: SaveStatusProps) => {
  const slowSave = useSlow(status === 'saving', slowSaveMs);
  const slowCheck = useSlow(checking, slowCheckMs);
  if (status === 'failed') {
    return (
      <p
        className={[eyebrowClass, 'flex items-baseline gap-4'].join(' ')}
        data-save-status={status}
      >
        <span aria-live="polite" className="text-critical">
          {failure?.message ?? 'This entry could not be saved.'}
        </span>
        {failureAction(date, failure, onRetry)}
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
        slowSave || slowCheck ? 'text-ink' : 'text-ink-faint',
      ].join(' ')}
      data-save-checking={slowCheck ? '' : undefined}
      data-save-status={status}
    >
      <span aria-hidden="true">{wording}</span>
      <span className="sr-only">
        {slowCheck ? 'Checking for newer text' : assistiveWording[status]}
      </span>
    </p>
  );
};
