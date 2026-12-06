/**
 * The days a search found.
 *
 * Each result is one link to its day: the date names it, and beside the date
 * stand the attributed lines that explain the match. A query can span the
 * evening, morning notes, passage reference, and the report /wrap wrote, so a
 * result never hides the source that contributed one of its terms.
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
 */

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
import { DayLink } from './day-link.tsx';

// The date keeps a column of its own from a tablet up, so the dates of a page
// of results read down one edge; on a phone it stands above its lines.
const linkClass = [
  'group grid gap-x-10 gap-y-3 border-border border-t py-6 sm:grid-cols-[13rem_minmax(0,1fr)]',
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
      {source.excerpts.map((excerpt) => (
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
};

export const SearchResults = ({ hits, today }: SearchResultsProps) => (
  // The list is as wide as a date and a line of writing, not as the frame, so
  // its rules end where its lines do. The last result closes the list with a
  // rule of its own, so the page does not end on an open row.
  <div className="max-w-[58rem] border-border border-b">
    {hits.map((hit) => (
      <DayLink
        variant="text"
        className={linkClass}
        date={hit.date}
        key={hit.date}
        today={today}
      >
        <span className="block font-semibold text-[0.9375rem] text-ink underline-offset-4 group-hover:underline">
          {journalDateLabel(hit.date)}
        </span>
        <span className="block min-w-0">
          {hit.sources.map((source) => (
            <SourceEvidence key={source.kind} source={source} />
          ))}
        </span>
      </DayLink>
    ))}
  </div>
);
