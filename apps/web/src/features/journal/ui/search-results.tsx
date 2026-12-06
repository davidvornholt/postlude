/**
 * The days a search found.
 *
 * Each result is one link to its day. The day's window stands first, lit as
 * it is on the street above, then the date, and beside the date the
 * attributed lines that explain the match. A query can span the evening,
 * morning notes, passage reference, and the report /wrap wrote, so a result
 * never hides the source that contributed one of its terms.
 *
 * What was written is set in the face it was written in. The report is the
 * agent's account of the day, not David's words, so it is labelled, set in the
 * interface's face and set apart by a rule.
 *
 * A found word is lit the way a window is: the lamp's colour behind dark
 * type, the same in both schemes. The marks are `<mark>` elements rather than
 * a colour on a span. A reader who cannot see the light still hears the
 * element, and the words are set a weight heavier as well, so nothing here is
 * said by colour alone.
 *
 * Opening a result zooms from its window into the day's room, as a window of
 * a month's front does (`zoom.ts`).
 */

import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { flushSync } from 'react-dom';

import {
  eyebrowClass,
  focusRingClass,
  readingMeasureClass,
} from '#/shared/ui/design-classes.ts';
import { journalDateLabel } from '../day-label.ts';
import type { JournalDate } from '../journal-day.ts';
import { journalLanguage } from '../journal-language.ts';
import type {
  ExcerptSegment,
  SearchHit,
  SearchHitSource,
} from '../search-contract.ts';
import { readableExcerpts } from '../search-excerpt.ts';
import { foundWindowLook } from '../search-window.ts';
import type { WindowDay } from '../window-light.ts';
import { DayWindow } from './day-window.tsx';
import { opensHere, roomTransitionClass, zoomIn } from './zoom.ts';

// The window and the date keep columns of their own from a tablet up, so the
// dates of a page of results read down one edge. On a phone they share a line
// above the day's lines.
const linkClass = [
  'group grid grid-cols-[1.375rem_minmax(0,1fr)] gap-x-5 gap-y-4 border-border border-t py-6 sm:grid-cols-[1.375rem_12rem_minmax(0,1fr)] sm:gap-x-8',
  'transition-colors duration-150 ease-standard hover:border-ink-muted',
  focusRingClass,
].join(' ');

// The light breaks with the line, so a found word that wraps is lit on both.
const markClass =
  'box-decoration-clone bg-rating-middle px-[0.12em] font-medium text-on-rating-middle';

const sourceLabels = {
  evening: 'Evening',
  'passage-reference': 'Passage reference',
  'scripture-notes': 'Morning notes',
  'day-report': 'From the day report',
} as const;

const excerptLanguages = {
  evening: journalLanguage,
  // A passage reference is shown in the app's English house style.
  'passage-reference': undefined,
  'scripture-notes': journalLanguage,
  // /wrap writes the report in English.
  'day-report': undefined,
} as const;

const excerptKey = (segments: ReadonlyArray<ExcerptSegment>): string =>
  segments.map(({ match, text }) => `${match ? '1' : '0'}:${text}`).join();

const Excerpt = ({
  agent,
  lang,
  segments,
}: {
  readonly agent: boolean;
  readonly lang: string | undefined;
  readonly segments: ReadonlyArray<ExcerptSegment>;
}) => (
  <span
    className={[
      readingMeasureClass,
      'mt-1.5 block min-w-0 break-words',
      agent
        ? 'text-base text-ink-muted'
        : 'font-serif text-ink text-xl oldstyle-nums leading-[1.55]',
    ].join(' ')}
    lang={lang}
  >
    {segments.map((segment) =>
      segment.match ? (
        <mark className={markClass} key={segment.at}>
          {segment.text}
        </mark>
      ) : (
        <span key={segment.at}>{segment.text}</span>
      ),
    )}
  </span>
);

const SourceEvidence = ({ source }: { readonly source: SearchHitSource }) => {
  const agent = source.kind === 'day-report';
  return (
    <span
      className={[
        'not-first:mt-5 block',
        agent ? 'border-border-strong border-l pl-4' : '',
      ].join(' ')}
    >
      <span className={[eyebrowClass, 'block text-ink-muted'].join(' ')}>
        {sourceLabels[source.kind]}
      </span>
      {readableExcerpts(source.excerpts, source.kind).map((excerpt) => (
        <Excerpt
          agent={agent}
          key={excerptKey(excerpt)}
          lang={excerptLanguages[source.kind]}
          segments={excerpt}
        />
      ))}
    </span>
  );
};

type SearchResultsProps = {
  readonly hits: ReadonlyArray<SearchHit>;
  readonly today: JournalDate;
  /** A day as its window needs it, for the days that have one on the street. */
  readonly dayOn: ReadonlyMap<JournalDate, WindowDay>;
};

export const SearchResults = ({ hits, today, dayOn }: SearchResultsProps) => {
  // The result pressed, from the press until its room has taken the page.
  const [entering, setEntering] = useState<JournalDate>();
  // The name has to be on the window before the router takes its picture of
  // this page, which it does as soon as the room is loaded.
  const enter = (date: JournalDate) => flushSync(() => setEntering(date));

  return (
    // The list is as wide as a window, a date and a line of writing, not as
    // the frame, so its rules end where its lines do. The last result closes
    // the list with a rule of its own, so the page does not end on an open
    // row.
    <div className="mt-10 max-w-[60rem] border-border border-b">
      {hits.map((hit) => (
        <Link
          key={hit.date}
          // Today keeps its plain address, as every other link to it does.
          {...(hit.date === today
            ? { to: '/' as const }
            : { to: '/day/$date' as const, params: { date: hit.date } })}
          className={linkClass}
          onClick={(event) => {
            if (opensHere(event)) {
              enter(hit.date);
            }
          }}
          viewTransition={zoomIn}
        >
          <DayWindow
            {...foundWindowLook(dayOn.get(hit.date))}
            className={`w-full outline-offset-4 group-hover:outline-2 group-hover:outline-ink-muted ${hit.date === entering ? roomTransitionClass : ''}`}
            size="small"
          />
          <span className="block self-center font-semibold text-[0.9375rem] text-ink underline-offset-4 group-hover:underline sm:self-start sm:pt-1.5">
            {journalDateLabel(hit.date)}
          </span>
          <span className="col-span-2 block min-w-0 sm:col-span-1">
            {hit.sources.map((source) => (
              <SourceEvidence key={source.kind} source={source} />
            ))}
          </span>
        </Link>
      ))}
    </div>
  );
};
