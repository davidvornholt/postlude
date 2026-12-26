/**
 * The same date in earlier years, at the end of the day being read.
 *
 * It follows the day on the page, so moving to another day moves the memories
 * with it, and it comes last, after the writing and the close of the day, so
 * the past never stands between the writer and today's page. Each year is one
 * line: its window, as high as that day was written, the year, its opening
 * words and the way to that day. A year with a day in brief shows the brief
 * instead, in the sans face an agent's words are set in.
 *
 * A line opens in place, like the rows of a closed day, and then shows the
 * morning and the evening as they were written, in read-only Markdown. The
 * year opens by growing to its height, so the years below slide rather than
 * jump.
 *
 * A leap day written in an earlier year is read on February 28 when the year
 * being read has none (see `anniversary.ts`). Its line says "Feb 29" beside
 * the year, which tells it from that year's own February 28, and the open
 * year says why it is there.
 */

import { useId, useState } from 'react';

import { Collapsible } from '#/shared/ui/collapsible.tsx';
import { focusRingClass } from '#/shared/ui/design-classes.ts';
import type { Anniversary } from '../anniversary.ts';
import { journalDateLabel } from '../day-label.ts';
import { type JournalDate, parseJournalDate } from '../journal-day.ts';
import { journalLanguage } from '../journal-language.ts';
import {
  findScriptureBook,
  formatScriptureReference,
  scriptureReferenceUrl,
} from '../scripture-reference.ts';
import { journalSnippet } from '../snippet.ts';
import { litSlats, windowSlats } from '../window-light.ts';
import { CompactDayBrief } from './day-brief.tsx';
import { DayLink } from './day-link.tsx';
import { DayRow, FoldedWords, RowFoldLine, RowFoldToggle } from './day-row.tsx';
import { MiniWindow } from './day-window.tsx';
import { ReadOnlyMarkdown } from './read-only-markdown.tsx';

const proseClass =
  'journal-prose min-w-0 hyphens-auto break-words text-ink text-lg leading-7';

const hasWords = (markdown: string): boolean => markdown.trim() !== '';

/** What a folded year shows of itself: its first words, or what it studied. */
const openingOf = (anniversary: Anniversary): string => {
  if (hasWords(anniversary.journalMarkdown)) {
    return journalSnippet(anniversary.journalMarkdown);
  }
  if (hasWords(anniversary.scriptureMarkdown)) {
    return journalSnippet(anniversary.scriptureMarkdown);
  }
  if (anniversary.scriptureReference !== undefined) {
    return formatScriptureReference(anniversary.scriptureReference);
  }
  return anniversary.scriptureTopic ?? '';
};

const StudiedLine = ({
  anniversary,
}: {
  readonly anniversary: Anniversary;
}) => {
  const reference = anniversary.scriptureReference;
  if (reference === undefined) {
    return anniversary.scriptureTopic === undefined ? null : (
      <p className="font-medium text-ink">{anniversary.scriptureTopic}</p>
    );
  }
  const label = formatScriptureReference(reference);
  if (findScriptureBook(reference.book) === undefined) {
    return <p className="font-medium text-ink">{label}</p>;
  }
  return (
    <a
      aria-label={`Read ${label} on bibleserver.com in a new tab`}
      className={[
        'font-medium text-ink underline underline-offset-4',
        focusRingClass,
      ].join(' ')}
      href={scriptureReferenceUrl(reference)}
      rel="noreferrer"
      target="_blank"
    >
      {label}
    </a>
  );
};

const PartLabel = ({ children }: { readonly children: string }) => (
  <p className="text-ink-muted text-sm">{children}</p>
);

/** The morning as it was kept: what was studied, and the notes on it. */
const MorningPart = ({
  anniversary,
  labelled,
}: {
  readonly anniversary: Anniversary;
  readonly labelled: boolean;
}) => {
  const studied =
    anniversary.scriptureReference !== undefined ||
    anniversary.scriptureTopic !== undefined;
  return (
    <div>
      {labelled ? <PartLabel>Morning</PartLabel> : null}
      <div className={labelled ? 'mt-2' : ''}>
        <StudiedLine anniversary={anniversary} />
      </div>
      {hasWords(anniversary.scriptureMarkdown) ? (
        <ReadOnlyMarkdown
          className={[proseClass, studied ? 'mt-3' : ''].join(' ')}
          markdown={anniversary.scriptureMarkdown}
        />
      ) : null}
    </div>
  );
};

const EveningPart = ({
  anniversary,
  labelled,
}: {
  readonly anniversary: Anniversary;
  readonly labelled: boolean;
}) => (
  <div className={labelled ? 'mt-8' : ''}>
    {labelled ? <PartLabel>Evening</PartLabel> : null}
    <ReadOnlyMarkdown
      className={[proseClass, labelled ? 'mt-2' : ''].join(' ')}
      markdown={anniversary.journalMarkdown}
    />
  </div>
);

/**
 * The words on a folded year's line. The writer's own are set in the serif they
 * were written in; a brief is an agent's and keeps the sans.
 */
const OpeningWords = ({
  anniversary,
  open,
}: {
  readonly anniversary: Anniversary;
  readonly open: boolean;
}) =>
  anniversary.brief === undefined ? (
    <FoldedWords
      className="font-serif text-ink-muted text-lg"
      lang={journalLanguage}
      open={open}
    >
      {openingOf(anniversary)}
    </FoldedWords>
  ) : (
    <FoldedWords
      className="text-ink-muted"
      lang={anniversary.brief.lang}
      open={open}
    >
      {anniversary.brief.text}
    </FoldedWords>
  );

const Memory = ({
  anniversary,
  today,
}: {
  readonly anniversary: Anniversary;
  readonly today: JournalDate;
}) => {
  const bodyId = useId();
  const [open, setOpen] = useState(false);
  const morning =
    anniversary.scriptureReference !== undefined ||
    anniversary.scriptureTopic !== undefined ||
    hasWords(anniversary.scriptureMarkdown);
  const evening = hasWords(anniversary.journalMarkdown);
  // The parts are named only when there are two of them to tell apart.
  const both = morning && evening;
  const date = journalDateLabel(anniversary.date);
  return (
    <li>
      <RowFoldLine
        toggle={
          <RowFoldToggle
            controls={bodyId}
            hide={`Hide ${date}`}
            onToggle={() => setOpen((current) => !current)}
            open={open}
            show={`Show ${date}`}
          />
        }
      >
        <MiniWindow
          fill={litSlats(anniversary.words) / windowSlats}
          state={anniversary.words > 0 ? 'lit' : 'empty'}
        />
        <h3 className="shrink-0 font-medium text-ink tabular-nums">
          {parseJournalDate(anniversary.date).year}
        </h3>
        {anniversary.leapDayOnFebruary28 ? (
          <p className="-ml-2 shrink-0 text-ink-muted text-sm">Feb 29</p>
        ) : null}
        <OpeningWords anniversary={anniversary} open={open} />
        {/* The line is the chevron's target, so the link stands above it. */}
        <DayLink
          className="z-10 shrink-0"
          date={anniversary.date}
          today={today}
          turnsPage={true}
          variant="quiet"
        >
          Open<span className="sr-only"> {date}</span>
        </DayLink>
      </RowFoldLine>
      <Collapsible id={bodyId} open={open}>
        <div className="relative pt-2 pb-8">
          {anniversary.leapDayOnFebruary28 ? (
            <p className="mb-4 text-ink-muted text-sm">
              Written on a leap day, and shown on February 28 because this year
              has no February 29.
            </p>
          ) : null}
          {anniversary.brief === undefined ? null : (
            <CompactDayBrief brief={anniversary.brief} className="mb-6" />
          )}
          {morning ? (
            <MorningPart anniversary={anniversary} labelled={both} />
          ) : null}
          {evening ? (
            <EveningPart anniversary={anniversary} labelled={both} />
          ) : null}
        </div>
      </Collapsible>
    </li>
  );
};

type OnThisDayProps = {
  readonly today: JournalDate;
  readonly anniversaries: ReadonlyArray<Anniversary>;
};

export const OnThisDay = ({ today, anniversaries }: OnThisDayProps) => (
  <DayRow title="On this day">
    <p className="text-ink-muted">
      {anniversaries.length === 0
        ? 'Nothing was written on this date in an earlier year.'
        : 'The same date, in earlier years.'}
    </p>
    {anniversaries.length === 0 ? null : (
      <ul className="mt-2">
        {anniversaries.map((anniversary) => (
          <Memory
            anniversary={anniversary}
            key={anniversary.date}
            today={today}
          />
        ))}
      </ul>
    )}
  </DayRow>
);
