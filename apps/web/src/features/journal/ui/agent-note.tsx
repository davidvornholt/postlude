/**
 * What agents wrote about the closed day, and how that stands.
 *
 * Closing a day asks an agent for its day in brief, which the day opens with
 * (`day-brief.tsx`). Closing a Sunday also asks for a note on the week it ends,
 * which has a row of its own below the closing. Until then agents wrote a note
 * on every day; a day that has one still shows it.
 *
 * A note is never mistaken for the writer's own words: it is set in the sans
 * face, where the writer's own text is in the serif, under a line that says
 * an agent wrote it, and it is shown as plain text exactly as stored, never as
 * markup.
 */

import { Button } from '#/shared/ui/action.tsx';
import type { AgentState } from '../agent-note-state.ts';
import { agentTextLanguage, journalLanguage } from '../journal-language.ts';
import type { AgentNoteView } from '../schemas/agent-area.ts';

const NoteText = ({
  text,
  model,
  earlier,
  lang,
}: {
  readonly text: string;
  readonly model: string | null;
  readonly earlier: boolean;
  readonly lang: string;
}) => (
  <figure>
    <figcaption className="text-ink-muted text-sm">
      {earlier ? 'Earlier note, written by an agent' : 'Written by an agent'}
      {model === null ? null : <>, {model}</>}
    </figcaption>
    <p
      className={[
        'mt-2 hyphens-auto whitespace-pre-wrap text-[1.0625rem] leading-7',
        earlier ? 'text-ink-muted' : 'text-ink',
      ].join(' ')}
      lang={lang}
    >
      {text}
    </p>
  </figure>
);

/** The state's line, and on a closed day the way to ask again. */
export const AgentStatus = ({
  state,
  status,
  closed,
  regenerating,
  blocked,
  onRegenerate,
  className = '',
}: {
  readonly state: AgentState;
  readonly status: AgentNoteView['status'];
  readonly closed: boolean;
  readonly regenerating: boolean;
  /** Something else is in progress, such as closing or reopening the day. */
  readonly blocked: boolean;
  readonly onRegenerate: () => void;
  /** Where the line sits, on the line alone, so an empty state takes no room. */
  readonly className?: string;
}) => (
  <>
    <div aria-live="polite" role="status">
      {state.line === undefined ? null : (
        <p
          className={[
            'text-pretty',
            status === 'stale' ? 'text-ink' : 'text-ink-muted',
            className,
          ].join(' ')}
          data-agent-note-status={status}
        >
          {state.line}
        </p>
      )}
    </div>
    {closed && state.action !== undefined ? (
      <Button
        aria-busy={regenerating}
        className="mt-5"
        disabled={regenerating || blocked}
        onClick={onRegenerate}
        variant="quiet"
      >
        {regenerating ? 'Asking…' : state.action}
      </Button>
    ) : null}
  </>
);

/** The week's note as its Sunday shows it, set back while it is being replaced. */
export const WeekNoteText = ({ note }: { readonly note: AgentNoteView }) =>
  note.weekNote === null ? null : (
    <NoteText
      earlier={note.status !== 'ready' && note.status !== 'stale'}
      lang={journalLanguage}
      model={note.model}
      text={note.weekNote}
    />
  );

/**
 * The note an agent wrote on the day itself. The model isn't named, because
 * the day's brief may have been written again since, by another one.
 */
export const DayNoteText = ({
  text,
  journalIsEmpty,
}: {
  readonly text: string;
  readonly journalIsEmpty: boolean;
}) => (
  <NoteText
    earlier={false}
    lang={agentTextLanguage(journalIsEmpty)}
    model={null}
    text={text}
  />
);
