/**
 * The day in brief: a short account of a closed day that an agent writes with
 * its note, for reading the day again years later.
 *
 * Like the note, it is never mistaken for the writer's own words. It sits
 * behind the same rule the note does, under a line that says an agent wrote
 * it, and it is shown as plain text exactly as stored.
 *
 * The day page opens with it, set large, above everything else on the day. The
 * calendar and the memories of earlier years show it in body text in place of
 * the entry's opening words, which it describes better.
 */

import { readingMeasureClass } from '#/shared/ui/design-classes.ts';
import { PageFrame } from '#/shared/ui/page-frame.tsx';
import type { DayBrief } from '../day-brief.ts';
import { agentTextLanguage } from '../journal-language.ts';
import type { AgentNoteView } from '../schemas/agent-area.ts';

type DayBriefTextProps = {
  readonly text: string;
  readonly lang: string;
  /** Who wrote it, in a few words; always says an agent did. */
  readonly caption: string;
  /** `lead` opens the day page; `compact` sits in a list or a side column. */
  readonly variant: 'lead' | 'compact';
  /** A brief the day has moved past is set back, as an earlier note is. */
  readonly earlier?: boolean;
  readonly className?: string;
};

const DayBriefText = ({
  text,
  lang,
  caption,
  variant,
  earlier = false,
  className = '',
}: DayBriefTextProps) => (
  <figure
    className={[
      'border-border-strong border-l-2',
      variant === 'lead' ? 'pl-5' : 'pl-4',
      className,
    ].join(' ')}
  >
    <figcaption className="text-ink-faint text-sm">{caption}</figcaption>
    <p
      className={[
        'hyphens-auto break-words',
        variant === 'lead'
          ? 'mt-2 font-display text-xl leading-8'
          : 'mt-1 leading-7',
        earlier ? 'text-ink-muted' : 'text-ink',
      ].join(' ')}
      lang={lang}
    >
      {text}
    </p>
  </figure>
);

/** A brief as the calendar and the memories of earlier years show it. */
export const CompactDayBrief = ({
  brief,
  className,
}: {
  readonly brief: DayBrief;
  readonly className?: string;
}) => (
  <DayBriefText
    caption="In brief, written by an agent"
    className={className}
    lang={brief.lang}
    text={brief.text}
    variant="compact"
  />
);

/**
 * The brief at the top of the day page. It follows the note: a brief written
 * with a note that is being replaced, or whose replacement failed, is shown as
 * the earlier brief it is, and the new one takes its place when it is written.
 */
export const DayBriefLead = ({
  note,
  journalIsEmpty,
}: {
  readonly note: AgentNoteView;
  readonly journalIsEmpty: boolean;
}) => {
  if (note.brief === null) {
    return null;
  }
  const earlier = note.status !== 'ready' && note.status !== 'stale';
  const model = note.model === null ? '' : `, ${note.model}`;
  return (
    <PageFrame className="pb-12">
      <DayBriefText
        caption={`${earlier ? 'Earlier brief' : 'In brief'}, written by an agent${model}`}
        className={readingMeasureClass}
        earlier={earlier}
        lang={agentTextLanguage(journalIsEmpty)}
        text={note.brief}
        variant="lead"
      />
    </PageFrame>
  );
};
