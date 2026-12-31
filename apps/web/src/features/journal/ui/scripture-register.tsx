/**
 * The morning scripture: what was studied, and what the writer made of it.
 *
 * It is the first row of the day's room and optional every day; an untouched
 * one is a line to write on above the evening and costs nothing to skip. On a
 * closed day it folds to what was studied.
 *
 * What was studied is one line, and it is either a passage or a topic. Only
 * the server decides which, with the same parser that runs here: a line that
 * reads as a passage is kept as one and links to it, and anything else is kept
 * as written, as the topic of the morning. So "Sprüche 12,5" opens the right
 * passage without being corrected first, and "Forgiveness" is never refused.
 * A long topic wraps onto further lines of the field rather than running out
 * of sight, and stays one paragraph.
 */

import { useId } from 'react';
import { focusRingClass } from '#/shared/ui/design-classes.ts';
import { WrappingTextField } from '#/shared/ui/text-field.tsx';
import {
  formatScriptureReference,
  parseScriptureReference,
  scriptureReferenceUrl,
  scriptureTopicOf,
} from '../scripture-reference.ts';
import { journalSnippet } from '../snippet.ts';
import { FoldedWords } from './day-row.tsx';
import { MarkdownEditor } from './markdown-editor.tsx';
import { type RowFold, WritingSection } from './writing-section.tsx';

type ScriptureRegisterProps = {
  readonly reference: string;
  readonly onReferenceChange: (reference: string) => void;
  readonly initialMarkdown: string;
  readonly onMarkdownChange: (markdown: string) => void;
  /** Save now, because the writer has finished with a field. */
  readonly onLeave: () => void;
  /** Typing is held back while the page asks for newer text. */
  readonly checking: boolean;
  readonly isChecking: () => boolean;
  /** Given on a closed day: whether the row is open, and the press that turns it. */
  readonly fold?: Pick<RowFold, 'open' | 'onToggle'>;
};

/**
 * What a folded morning says of itself: the passage in the house style, or
 * the topic as it was written, and failing both the first words of the notes.
 */
const MorningSummary = ({
  reference,
  markdown,
  open,
}: {
  readonly reference: string;
  readonly markdown: string;
  readonly open: boolean;
}) => {
  const parsed = parseScriptureReference(reference);
  const studied =
    parsed === undefined
      ? scriptureTopicOf(reference)
      : formatScriptureReference(parsed);
  if (studied !== undefined) {
    return (
      <FoldedWords className="font-medium text-ink" open={open}>
        {studied}
      </FoldedWords>
    );
  }
  const notes = journalSnippet(markdown) || 'Nothing noted.';
  return (
    <FoldedWords className="text-ink-muted" open={open}>
      {notes}
    </FoldedWords>
  );
};

/**
 * What the line will be kept as, said under it. The line holds its height
 * whether it has anything to say or not, so the notes below never jump as a
 * passage becomes a link. `noreferrer` goes with `_blank` so the new tab cannot
 * reach back through `opener`, and the destination is named in the link text,
 * because a link that opens somewhere else should say so before it is followed.
 */
const ReadingNote = ({ reference }: { readonly reference: string }) => {
  const parsed = parseScriptureReference(reference);
  if (parsed !== undefined) {
    return (
      <a
        className={[
          'text-ink underline underline-offset-4',
          focusRingClass,
        ].join(' ')}
        href={scriptureReferenceUrl(parsed)}
        rel="noreferrer"
        target="_blank"
      >
        Read {formatScriptureReference(parsed)} on bibleserver.com
      </a>
    );
  }
  return scriptureTopicOf(reference) === undefined ? null : (
    <span className="text-ink-muted">Kept as a topic</span>
  );
};

export const ScriptureRegister = ({
  reference,
  onReferenceChange,
  initialMarkdown,
  onMarkdownChange,
  onLeave,
  checking,
  isChecking,
  fold,
}: ScriptureRegisterProps) => {
  const fieldId = useId();

  return (
    <WritingSection
      fold={
        fold === undefined
          ? undefined
          : {
              ...fold,
              hide: 'Hide the morning scripture',
              show: 'Show the morning scripture',
              summary: (
                <MorningSummary
                  markdown={initialMarkdown}
                  open={fold.open}
                  reference={reference}
                />
              ),
            }
      }
      title="Morning scripture"
    >
      <div>
        <label className="block text-ink-muted text-sm" htmlFor={fieldId}>
          Passage or topic
        </label>
        <WrappingTextField
          autoComplete="off"
          className="mt-2 font-light text-xl"
          id={fieldId}
          // Leaving the field is a save, the same as leaving either editor,
          // and Enter leaves it.
          onBlur={onLeave}
          onValueChange={(line) => {
            if (!isChecking()) {
              onReferenceChange(line);
            }
          }}
          placeholder="Proverbs 12:5-13, or a topic"
          readOnly={checking}
          value={reference}
        />
        <p className="mt-2 min-h-6 text-sm">
          <ReadingNote reference={reference} />
        </p>
      </div>

      {/* The notes go by their prompt, as the evening does, and are named in
          full for assistive technology. */}
      <div className="mt-6">
        <MarkdownEditor
          checking={checking}
          initialMarkdown={initialMarkdown}
          isChecking={isChecking}
          label="Morning scripture notes"
          onChange={onMarkdownChange}
          onLeave={onLeave}
          placeholder="What did the morning's reading say?"
          proseClass="journal-prose"
          size="notes"
        />
      </div>
    </WritingSection>
  );
};
