/** Copies the complete current draft without adding controls to each section. */

import { Check, Copy } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '#/shared/ui/action.tsx';

import {
  type CopyableJournalDay,
  dayCopyMarkdown,
} from '../day-copy-markdown.ts';

type CopyState = 'copying' | 'failed' | 'idle' | 'succeeded';

const statusText: Record<CopyState, string> = {
  copying: 'Copying …',
  failed: 'Could not copy. Try again.',
  idle: '',
  succeeded: 'Day copied as Markdown.',
};

const writeClipboardText = (markdown: string): Promise<void> => {
  const { clipboard } = globalThis.navigator;
  return clipboard === undefined
    ? Promise.reject(new Error('The Clipboard API is unavailable.'))
    : clipboard.writeText(markdown);
};

/**
 * Whether two drafts copy to the same text. A save's answer gives the draft a
 * new revision but leaves its words, so it doesn't undo a copy.
 */
const sameCopy = (a: CopyableJournalDay, b: CopyableJournalDay): boolean =>
  a.date === b.date &&
  a.journalMarkdown === b.journalMarkdown &&
  a.scriptureMarkdown === b.scriptureMarkdown &&
  a.scriptureReference === b.scriptureReference;

export const CopyDayControl = ({
  day,
}: {
  readonly day: CopyableJournalDay;
}) => {
  const [result, setResult] = useState<{
    readonly day: CopyableJournalDay;
    readonly state: CopyState;
  }>({ day, state: 'idle' });
  const [copying, setCopying] = useState(false);
  const nextRequestIdRef = useRef(0);
  const activeRequestRef = useRef<number | null>(null);
  let state: CopyState = 'idle';
  if (copying) {
    state = 'copying';
  } else {
    const { day: resultDay, state: resultState } = result;
    // A failed permission request still needs a recovery action after the
    // writer changes the draft while that request was pending.
    if (resultState === 'failed' || sameCopy(resultDay, day)) {
      state = resultState;
    }
  }

  const copy = () => {
    if (activeRequestRef.current !== null) {
      return;
    }

    const requestId = nextRequestIdRef.current + 1;
    nextRequestIdRef.current = requestId;
    activeRequestRef.current = requestId;
    setCopying(true);
    setResult({ day, state: 'copying' });

    const settle = (nextState: 'failed' | 'succeeded') => {
      if (activeRequestRef.current !== requestId) {
        return;
      }
      activeRequestRef.current = null;
      setCopying(false);
      setResult({ day, state: nextState });
    };

    try {
      writeClipboardText(dayCopyMarkdown(day)).then(
        () => settle('succeeded'),
        () => settle('failed'),
      );
    } catch {
      settle('failed');
    }
  };

  return (
    <div className="relative flex min-h-11 items-center">
      <Button
        aria-label="Copy day as Markdown"
        aria-busy={copying}
        aria-disabled={copying}
        variant="icon"
        data-copy-state={state}
        onClick={copy}
        title="Copy day as Markdown"
        type="button"
      >
        {state === 'succeeded' ? <Check /> : <Copy />}
      </Button>
      <span
        aria-atomic="true"
        aria-live="polite"
        className={
          state === 'failed'
            ? 'absolute right-3 bottom-full whitespace-nowrap text-critical text-sm'
            : 'sr-only'
        }
      >
        {statusText[state]}
      </span>
    </div>
  );
};
