import { expect, it } from 'bun:test';
import { is, SQL } from 'drizzle-orm';
import { getTableConfig, PgDialect } from 'drizzle-orm/pg-core';

import { entry } from './schema.ts';

const dialect = new PgDialect();

/**
 * Renders a check predicate or column default the way Postgres will receive it,
 * so a test can pin what a constraint actually refuses rather than only its
 * name. A non-SQL value renders as a readable marker instead of throwing, which
 * keeps the failure message useful.
 */
const renderSql = (value: unknown): string =>
  is(value, SQL)
    ? dialect.sqlToQuery(value).sql.replaceAll(/\s+/gu, ' ').trim()
    : `not sql: ${String(value)}`;

/** Constraint name paired with the predicate Postgres will enforce. */
const expectedChecks: ReadonlyArray<readonly [string, string]> = [
  [
    'entry_search_evidence_current',
    '"entry"."search_evidence_revision" = "entry"."revision"',
  ],
  ['entry_revision_positive', '"entry"."revision" >= 1'],
  [
    'entry_search_projection_current',
    '"entry"."search_projection_revision" = "entry"."revision"',
  ],
  [
    'entry_journal_word_count_non_negative',
    '"entry"."journal_word_count" >= 0',
  ],
  [
    'entry_scripture_word_count_non_negative',
    '"entry"."scripture_word_count" >= 0',
  ],
  // A book and a chapter travel together; the verse is genuinely optional,
  // because "Psalms 23" is a whole chapter and a reference a writer will type.
  [
    'entry_scripture_reference_complete',
    'num_nonnulls("entry"."scripture_book", "entry"."scripture_chapter") in (0, 2)',
  ],
  [
    'entry_scripture_verse_start_needs_chapter',
    '"entry"."scripture_verse_start" is null or "entry"."scripture_chapter" is not null',
  ],
  [
    'entry_scripture_verse_end_after_start',
    '"entry"."scripture_verse_end" is null or ("entry"."scripture_verse_start" is not null and "entry"."scripture_verse_end" >= "entry"."scripture_verse_start")',
  ],
  [
    'entry_scripture_chapter_positive',
    '"entry"."scripture_chapter" is null or "entry"."scripture_chapter" >= 1',
  ],
  [
    'entry_scripture_verse_start_positive',
    '"entry"."scripture_verse_start" is null or "entry"."scripture_verse_start" >= 1',
  ],
  // Requires a letter rather than a non-`[:space:]` character: Postgres does
  // not count a non-breaking space, a zero-width space, or a soft hyphen as
  // `[:space:]`, so a whitespace-only test accepts a book that renders blank.
  [
    'entry_scripture_book_not_blank',
    `"entry"."scripture_book" is null or "entry"."scripture_book" ~ '[[:alpha:]]'`,
  ],
  // A morning studies a passage or a topic, never both at once.
  [
    'entry_scripture_topic_without_reference',
    '"entry"."scripture_topic" is null or "entry"."scripture_book" is null',
  ],
  [
    'entry_scripture_topic_not_blank',
    `"entry"."scripture_topic" is null or "entry"."scripture_topic" ~ '[^[:space:]]'`,
  ],
];

it('the database rejects incoherent word counts and scripture references', () => {
  const config = getTableConfig(entry);
  const actual = config.checks.map(
    (constraint) => [constraint.name, renderSql(constraint.value)] as const,
  );
  const byName = (a: readonly [string, string], b: readonly [string, string]) =>
    a[0].localeCompare(b[0]);
  expect(actual.toSorted(byName)).toEqual([...expectedChecks].toSorted(byName));
});
