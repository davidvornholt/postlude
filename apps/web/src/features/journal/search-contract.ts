import { Schema } from 'effect';
import { JournalMonthSchema } from './schemas/calendar-query.ts';
import { JournalDateSchema } from './schemas/entry.ts';
import type { SearchMatch } from './services/entry-search.ts';

export const searchQueryLengthLimit = 200;
export const searchUnavailableMessage =
  'Search is unavailable right now. Try again in a moment.';
export const searchAuthenticationMessage =
  'Your sign-in ended before the search finished. Sign in again to search your journal.';

export const SearchQuery = Schema.Struct({
  q: Schema.optional(
    Schema.String.check(Schema.isMaxLength(searchQueryLengthLimit)),
  ),
  /** A month to narrow the listed days to. Every day found is still named. */
  month: Schema.optional(JournalMonthSchema),
});

export type SearchQueryParams = Schema.Schema.Type<typeof SearchQuery>;

const NonNegativeInteger = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

const SearchExcerptSegment = Schema.Struct({
  text: Schema.String,
  match: Schema.Boolean,
  at: NonNegativeInteger,
});
export type ExcerptSegment = Schema.Schema.Type<typeof SearchExcerptSegment>;

/**
 * How an excerpt's edge meets the rest of its text: `none` where the text
 * begins or ends there, `between` where text was left out between two words,
 * and `within` where the cut split a word.
 */
const ExcerptEdge = Schema.Literals(['none', 'between', 'within']);
export type ExcerptEdge = Schema.Schema.Type<typeof ExcerptEdge>;

const SearchExcerpt = Schema.Struct({
  segments: Schema.Array(SearchExcerptSegment),
  start: ExcerptEdge,
  end: ExcerptEdge,
});
export type SearchExcerpt = Schema.Schema.Type<typeof SearchExcerpt>;

/** Where a matched word was found. `day-report` is /wrap's text, not David's. */
export const SearchHitSourceKind = Schema.Literals([
  'evening',
  'passage-reference',
  'scripture-notes',
  'day-report',
]);
export type SearchHitSourceKind = Schema.Schema.Type<
  typeof SearchHitSourceKind
>;

export const SearchHitSource = Schema.Struct({
  kind: SearchHitSourceKind,
  /** One excerpt per matched term, so distant terms remain visible. */
  excerpts: Schema.Array(SearchExcerpt),
});
export type SearchHitSource = Schema.Schema.Type<typeof SearchHitSource>;

export const SearchHit = Schema.Struct({
  date: JournalDateSchema,
  words: NonNegativeInteger,
  /** Every visible source that contributed one or more words to the match. */
  sources: Schema.Array(SearchHitSource),
});
export type SearchHit = Schema.Schema.Type<typeof SearchHit>;

export const SearchResults = Schema.Struct({
  /** The line as typed, so the page can say what it answered. */
  query: Schema.String,
  /** Which day today is, so a result for it links to the page it lives on. */
  today: JournalDateSchema,
  /** The words it was reduced to; empty means nothing was actually asked. */
  terms: Schema.Array(Schema.String),
  /**
   * Every day that holds the words, oldest first, by its date alone. The
   * journal's street lights these, whichever of them are listed.
   */
  found: Schema.Array(JournalDateSchema),
  /** The month the listed days were narrowed to, when they were. */
  month: Schema.optional(JournalMonthSchema),
  /** The listed days, with the lines that explain each match. */
  hits: Schema.Array(SearchHit),
  /** More days hold the words than are listed; the list stopped at its limit. */
  limited: Schema.Boolean,
});
export type SearchResults = Schema.Schema.Type<typeof SearchResults>;

const wordCharacter = /[\p{L}\p{M}\p{N}]/u;

/** How the text meets the character outside it, `outside` being '' at the source's edge. */
const edgeOf = (outside: string, inside: string | undefined): ExcerptEdge => {
  if (outside === '') {
    return 'none';
  }
  return wordCharacter.test(outside) &&
    inside !== undefined &&
    wordCharacter.test(inside)
    ? 'within'
    : 'between';
};

const excerptOf = (
  text: string,
  evidence: ReadonlyArray<SearchMatch['evidence'][number]>,
): SearchExcerpt => {
  const characters = Array.from(text);
  const ranges = evidence
    .map(({ matchStart, matchLength }) => ({
      start: matchStart,
      end: matchStart + matchLength,
    }))
    .sort((a, b) => a.start - b.start);
  const segments: Array<ExcerptSegment> = [];
  let cursor = 0;
  let offset = 0;
  const append = (start: number, end: number, match: boolean) => {
    const content = characters.slice(start, end).join('');
    if (content !== '') {
      segments.push({ text: content, match, at: offset });
      offset += content.length;
    }
  };
  for (const range of ranges) {
    if (range.end > cursor) {
      append(cursor, range.start, false);
      append(Math.max(cursor, range.start), range.end, true);
      cursor = range.end;
    }
  }
  append(cursor, characters.length, false);
  const [first] = evidence;
  return {
    segments,
    start: edgeOf(first?.before ?? '', characters[0]),
    end: edgeOf(first?.after ?? '', characters.at(-1)),
  };
};

/** Only verified source coordinates are highlighted: a cropped suffix is not a new token. */
export const searchHitOf = (match: SearchMatch): SearchHit => ({
  date: match.date,
  words: match.words,
  sources: (
    ['evening', 'scripture-notes', 'passage-reference', 'day-report'] as const
  ).flatMap((kind) => {
    const groups = new Map<number, Array<SearchMatch['evidence'][number]>>();
    for (const evidence of match.evidence) {
      if (evidence.kind === kind) {
        const group = groups.get(evidence.textIndex) ?? [];
        group.push(evidence);
        groups.set(evidence.textIndex, group);
      }
    }
    const excerpts = [...groups].map(([index, evidence]) =>
      excerptOf(match.texts[index] ?? '', evidence),
    );
    return excerpts.length === 0 ? [] : [{ kind, excerpts }];
  }),
});
