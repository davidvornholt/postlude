// biome-ignore-all lint/style/noExcessiveLinesPerFile: these tests hold the repository's database contract in the order the service declares its methods, and splitting them by query would make that contract harder to audit. The shared harness already lives in entry-repository-test-support.ts and the concurrency cases in their own file.
import { expect, it } from 'bun:test';
import { Deferred, Effect, Fiber } from 'effect';
import { SqlClient } from 'effect/sql';
import {
  anniversaryLimit,
  anniversaryMonthDays,
  anniversaryOf,
} from '../anniversary.ts';
import { countJournalWords } from '../word-count.ts';
import {
  draft,
  withCommittedRepository,
  withRepository,
} from './entry-repository-test-support.ts';
import { inRepeatableReadSnapshot } from './read-snapshot.ts';

const historyRequest = (today: string) => ({ today });
it('reads nothing for a day that was never written', async () => {
  const entry = await withRepository((entries) => entries.read('2019-04-02'));
  expect(entry).toBeUndefined();
});
it('gives back the day it stored, counted by the server', async () => {
  const prose = 'A quiet evening, and the rain finally stopped.';
  const words = 8;
  const entry = await withRepository((entries) =>
    entries.save(draft('2026-08-25', prose)),
  );
  expect(entry.date).toBe('2026-08-25');
  expect(entry.journalMarkdown).toBe(prose);
  expect(entry.journalWordCount).toBe(words);
  expect(entry.scriptureWordCount).toBe(0);
  expect(entry.scriptureReference).toBeUndefined();
});
it('keeps the date a calendar date rather than an instant', async () => {
  const entry = await withRepository((entries) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2026-01-01', 'The first day.'));
      return yield* entries.read('2026-01-01');
    }),
  );
  expect(entry?.date).toBe('2026-01-01');
});
it('replaces a day rather than failing on the second save', async () => {
  const words = 3;
  const entry = await withRepository((entries) =>
    Effect.gen(function* () {
      const first = yield* entries.save(
        draft('2026-08-25', 'A first pass at the evening.'),
      );
      return yield* entries.save(
        draft('2026-08-25', 'Rewritten, and shorter.', '', first.revision),
      );
    }),
  );
  expect(entry.journalMarkdown).toBe('Rewritten, and shorter.');
  expect(entry.journalWordCount).toBe(words);
});
it('lists the days saved after an instant, whatever their date', async () => {
  const changed = await withRepository((entries) =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const savedAt = (date: string, at: string) =>
        sql`update entry set updated_at = ${at}::timestamptz where entry_date = ${date}`;
      yield* entries.save(draft('2025-03-01', 'An old day, edited late.'));
      yield* entries.save(draft('2026-11-01', 'Saved at the instant.'));
      yield* entries.save(draft('2026-11-02', 'Saved before it.'));
      yield* savedAt('2025-03-01', '2026-11-07T10:00:00.000002Z');
      yield* savedAt('2026-11-01', '2026-11-07T10:00:00.000001Z');
      yield* savedAt('2026-11-02', '2026-11-02T20:00:00Z');
      return yield* entries.listChangedSince(
        '2026-11-07T11:00:00.000001+01:00',
      );
    }),
  );
  expect(changed).toEqual([
    {
      date: '2025-03-01',
      revision: 1,
      journalWordCount: 5,
      scriptureWordCount: 0,
      updatedAt: new Date('2026-11-07T10:00:00.000Z'),
    },
  ]);
});
it('saves and reads back a day whose search vector is long', async () => {
  // Postgres sends a tsvector in binary, starting with its lexeme count, and
  // the client decodes a type it has no codec for as UTF-8 text. A count whose
  // low byte is 128 or more is not valid UTF-8, so such a day failed to save.
  const prose = Array.from({ length: 200 }, (_, index) => `word${index}`).join(
    ' ',
  );
  const { saved, read, lexemes } = await withRepository((entries) =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const stored = yield* entries.save(draft('2026-10-05', prose));
      const reread = yield* entries.read('2026-10-05');
      const rows = yield* sql<{ readonly lexemes: number }>`
        select length(search_vector) as lexemes
        from entry
        where entry_date = '2026-10-05'
      `;
      return { saved: stored, read: reread, lexemes: rows[0]?.lexemes ?? 0 };
    }),
  );
  expect(lexemes % 256).toBeGreaterThanOrEqual(128);
  expect(saved.journalMarkdown).toBe(prose);
  expect(read?.journalMarkdown).toBe(prose);
});

it('advances the search projection with the same CAS revision', async () => {
  const stored = await withRepository((entries) =>
    Effect.gen(function* () {
      const first = yield* entries.save(
        draft('2026-08-25', 'First searchable thought.'),
      );
      const second = yield* entries.save(
        draft('2026-08-25', 'Second searchable thought.', '', first.revision),
      );
      const sql = yield* SqlClient.SqlClient;
      const projections = yield* sql<{
        readonly revision: number;
        readonly searchProjectionRevision: number;
        readonly searchTokenText: string;
      }>`
        select
          revision,
          search_projection_revision as "searchProjectionRevision",
          search_token_text as "searchTokenText"
        from entry
        where entry_date = '2026-08-25'
      `;
      return { second, projection: projections[0] } as const;
    }),
  );
  expect(stored.second.revision).toBe(2);
  expect(stored.projection).toEqual({
    revision: 2,
    searchProjectionRevision: 2,
    searchTokenText: 'second searchable thought',
  });
});
it('keeps the creation stamp of the day it is rewriting', async () => {
  const [first, second] = await withRepository((entries) =>
    Effect.gen(function* () {
      const created = yield* entries.save(draft('2026-08-25', 'First.'));
      const rewritten = yield* entries.save(
        draft('2026-08-25', 'Second.', '', created.revision),
      );
      return [created, rewritten] as const;
    }),
  );
  expect(second.createdAt.getTime()).toBe(first.createdAt.getTime());
  expect(second.updatedAt.getTime()).toBe(first.updatedAt.getTime());
  expect([first.revision, second.revision]).toEqual([1, 2]);
});

it('sets each first-use stamp independently and never rewrites it', async () => {
  const entries = await withRepository((repository) =>
    Effect.gen(function* () {
      const blank = yield* repository.save(draft('2026-08-25', ''));
      const journal = yield* repository.save(
        draft('2026-08-25', 'An evening.', '', blank.revision),
      );
      const both = yield* repository.save(
        draft('2026-08-25', 'An evening.', 'Psalms 23', journal.revision),
      );
      const cleared = yield* repository.save(
        draft('2026-08-25', '', '', both.revision),
      );
      const restored = yield* repository.save(
        draft('2026-08-25', 'Another evening.', 'Psalms 24', cleared.revision),
      );
      return { blank, journal, both, cleared, restored };
    }),
  );

  expect(entries.blank.journalFirstUsedAt).toBeNull();
  expect(entries.blank.scriptureFirstUsedAt).toBeNull();
  expect(entries.journal.journalFirstUsedAt).toBeInstanceOf(Date);
  expect(entries.journal.scriptureFirstUsedAt).toBeNull();
  expect(entries.both.scriptureFirstUsedAt).toBeInstanceOf(Date);
  expect(entries.cleared.journalFirstUsedAt).toEqual(
    entries.journal.journalFirstUsedAt,
  );
  expect(entries.cleared.scriptureFirstUsedAt).toEqual(
    entries.both.scriptureFirstUsedAt,
  );
  expect(entries.restored.journalFirstUsedAt).toEqual(
    entries.journal.journalFirstUsedAt,
  );
  expect(entries.restored.scriptureFirstUsedAt).toEqual(
    entries.both.scriptureFirstUsedAt,
  );
});

it('stores a verse range as the four columns the archive reads', async () => {
  const entry = await withRepository((entries) =>
    entries.save(draft('2026-08-25', 'Read it slowly.', 'Sprüche 12,5-13')),
  );
  expect(entry.scriptureReference).toEqual({
    book: 'Proverbs',
    chapter: 12,
    verseStart: 5,
    verseEnd: 13,
  });
});
it('accepts a whole chapter, which has no verse at all', async () => {
  const entry = await withRepository((entries) =>
    entries.save(draft('2026-08-25', 'The whole psalm.', 'Psalms 23')),
  );
  expect(entry.scriptureReference).toEqual({ book: 'Psalms', chapter: 23 });
});
it('drops a reference the writer removed', async () => {
  const entry = await withRepository((entries) =>
    Effect.gen(function* () {
      const withReference = yield* entries.save(
        draft('2026-08-25', 'With one.', 'Psalms 23'),
      );
      return yield* entries.save(
        draft('2026-08-25', 'Without one.', '', withReference.revision),
      );
    }),
  );
  expect(entry.scriptureReference).toBeUndefined();
});
it('keeps a line that names no passage as the morning topic', async () => {
  const entry = await withRepository((entries) =>
    entries.save(draft('2026-08-25', 'Thinking it over.', '  Forgiveness  ')),
  );
  expect(entry.scriptureReference).toBeUndefined();
  expect(entry.scriptureTopic).toBe('Forgiveness');
  expect(entry.scriptureFirstUsedAt).not.toBeNull();
});
it('holds a passage or a topic, never both', async () => {
  const entry = await withRepository((entries) =>
    Effect.gen(function* () {
      const topic = yield* entries.save(
        draft('2026-08-25', 'First a topic.', 'Proverbs 12:'),
      );
      return yield* entries.save(
        draft('2026-08-25', 'Then a passage.', 'Psalms 23', topic.revision),
      );
    }),
  );
  expect(entry.scriptureReference).toEqual({ book: 'Psalms', chapter: 23 });
  expect(entry.scriptureTopic).toBeUndefined();
});
it('keeps a topic made only of symbols and reads it back', async () => {
  const [saved, reread] = await withRepository((entries) =>
    Effect.gen(function* () {
      const first = yield* entries.save(
        draft('2026-08-25', 'Nothing named.', ' 🙏 '),
      );
      return [first, yield* entries.read('2026-08-25')] as const;
    }),
  );
  expect(saved.scriptureTopic).toBe('🙏');
  expect(saved.scriptureFirstUsedAt).not.toBeNull();
  expect(reread?.scriptureTopic).toBe('🙏');
  expect(reread?.scriptureReference).toBeUndefined();
});
it('stores no topic for a line of only spaces and invisible marks', async () => {
  const entry = await withRepository((entries) =>
    entries.save(draft('2026-08-25', 'Nothing named.', ' \u00a0\u200b\t ')),
  );
  expect(entry.scriptureTopic).toBeUndefined();
  expect(entry.scriptureFirstUsedAt).toBeNull();
});
it('keeps a stored passage the parser does not know when only the evening changes', async () => {
  const entry = await withRepository((entries) =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const first = yield* entries.save(
        draft('2026-08-25', 'Read it first.', 'Psalms 23'),
      );
      // An import can store a book this parser has no name for.
      yield* sql`
        update entry set scripture_book = 'Jubilees'
        where entry_date = '2026-08-25'
      `;
      return yield* entries.save(
        draft('2026-08-25', 'Then wrote more.', 'Jubilees 23', first.revision),
      );
    }),
  );
  expect(entry.journalMarkdown).toBe('Then wrote more.');
  expect(entry.scriptureReference).toEqual({ book: 'Jubilees', chapter: 23 });
  expect(entry.scriptureTopic).toBeUndefined();
});
it('keeps a stored topic that reads as a passage when only the evening changes', async () => {
  const entry = await withRepository((entries) =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const first = yield* entries.save(
        draft('2026-08-25', 'Read it first.', 'Forgiveness'),
      );
      // Stored before the parser learned to read this line as a passage.
      yield* sql`
        update entry set scripture_topic = 'Psalms 23'
        where entry_date = '2026-08-25'
      `;
      return yield* entries.save(
        draft('2026-08-25', 'Then wrote more.', 'Psalms 23', first.revision),
      );
    }),
  );
  expect(entry.scriptureReference).toBeUndefined();
  expect(entry.scriptureTopic).toBe('Psalms 23');
});
it('reads the line again once the writer changes it', async () => {
  const entry = await withRepository((entries) =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const first = yield* entries.save(
        draft('2026-08-25', 'Read it first.', 'Psalms 23'),
      );
      yield* sql`
        update entry set scripture_book = 'Jubilees'
        where entry_date = '2026-08-25'
      `;
      return yield* entries.save(
        draft('2026-08-25', 'Then wrote more.', 'Jubilees 24', first.revision),
      );
    }),
  );
  expect(entry.scriptureReference).toBeUndefined();
  expect(entry.scriptureTopic).toBe('Jubilees 24');
});
it('lists a range inclusively and in calendar order', async () => {
  const summaries = await withRepository((entries) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2026-03-01', 'One.'));
      yield* entries.save(draft('2026-03-15', 'Two words here.', 'Psalms 23'));
      yield* entries.save(draft('2026-03-20', '', 'Forgiveness'));
      yield* entries.save(draft('2026-03-31', 'Three.'));
      yield* entries.save(draft('2026-04-01', 'Outside the range.'));
      return yield* entries.readHistory(historyRequest('2026-03-31'));
    }),
  );
  expect(summaries.summaries.map((summary) => summary.date)).toEqual([
    '2026-03-01',
    '2026-03-15',
    '2026-03-20',
    '2026-03-31',
  ]);
  expect(summaries.summaries.map((summary) => summary.hasScripture)).toEqual([
    false,
    true,
    true,
    false,
  ]);
  expect(summaries.summaries.map((summary) => summary.scriptureBook)).toEqual([
    null,
    'Psalms',
    null,
    null,
  ]);
});

it('reads a calendar month with its earliest available day', async () => {
  const calendar = await withRepository((entries) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2024-11-01', '```text\nkept source\n```'));
      yield* entries.save(draft('2025-03-02', 'The prose began here.'));
      yield* entries.save(draft('2026-08-19', 'A quiet kind of progress.'));
      yield* entries.save(draft('2026-08-20', '```text\nkept source\n```'));
      yield* entries.save(draft('2026-08-25', '', 'Psalms 23'));
      yield* entries.save(draft('2026-08-27', 'A planned entry.'));
      yield* entries.save(draft('2026-09-01', 'Outside the month.'));
      return yield* entries.readCalendar({
        from: '2026-08-01',
        to: '2026-08-31',
        today: '2026-08-26',
      });
    }),
  );

  expect(calendar.earliest).toBe('2024-11-01');
  expect(
    calendar.entries.map((entry) => ({
      date: entry.date,
      journalMarkdown: entry.journalMarkdown,
      scriptureReference: entry.scriptureReference,
    })),
  ).toEqual([
    {
      date: '2026-08-19',
      journalMarkdown: 'A quiet kind of progress.',
      scriptureReference: undefined,
    },
    {
      date: '2026-08-20',
      journalMarkdown: '```text\nkept source\n```',
      scriptureReference: undefined,
    },
    {
      date: '2026-08-25',
      journalMarkdown: '',
      scriptureReference: { book: 'Psalms', chapter: 23 },
    },
    {
      date: '2026-08-27',
      journalMarkdown: 'A planned entry.',
      scriptureReference: undefined,
    },
  ]);
});

it('reads what each window of a month and of a year shows', async () => {
  const closedAt = '2026-08-19T20:10:00.000Z';
  const read = await withRepository((entries) =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* entries.save(draft('2025-12-31', 'The year before.'));
      yield* entries.save(draft('2026-01-01', 'New year.'));
      yield* entries.save(
        draft('2026-08-19', 'A quiet kind of progress.', 'Psalms 23'),
      );
      // A passage with no words to count lights no window.
      yield* entries.save(draft('2026-08-25', '', 'Psalms 23'));
      yield* entries.save(draft('2026-09-01', 'Outside the month.'));
      yield* sql`
        insert into day_rating (entry_date, energy, progress, repeat_day, rating_version, closed_at)
        values ('2026-08-19', 'fresh', 'solid', 'yes', 1, ${closedAt})
      `;
      // Rated and never written: it lights a window all the same.
      yield* sql`
        insert into day_rating (entry_date, energy, rating_version)
        values ('2026-08-21', 'drained', 1)
      `;
      // A rating that says nothing about energy lights nothing.
      yield* sql`
        insert into day_rating (entry_date, progress, rating_version)
        values ('2026-08-22', 'little', 1)
      `;
      const month = yield* entries.readCalendar({
        from: '2026-08-01',
        to: '2026-08-31',
        today: '2026-08-26',
      });
      const year = yield* entries.readCalendarYear({
        from: '2026-01-01',
        to: '2026-12-31',
        today: '2026-08-26',
      });
      return { month, year };
    }),
  );

  expect(read.month.lights).toEqual([
    {
      date: '2026-08-19',
      journalWords: 5,
      scriptureWords: 0,
      energy: 'fresh',
      closedAt: new Date(closedAt),
    },
    {
      date: '2026-08-21',
      journalWords: 0,
      scriptureWords: 0,
      energy: 'drained',
      closedAt: null,
    },
  ]);
  expect(read.year.earliest).toBe('2025-12-31');
  expect(read.year.lights.map((light) => light.date)).toEqual([
    '2026-01-01',
    '2026-08-19',
    '2026-08-21',
    '2026-09-01',
  ]);
});

it('finds the same day of the month in earlier years, newest first', async () => {
  const anniversaries = await withRepository((entries) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2024-08-26', 'Two years back.'));
      yield* entries.save(draft('2025-08-26', 'One year back.'));
      yield* entries.save(draft('2025-08-25', 'The day before, once.'));
      yield* entries.save(draft('2026-08-26', 'Today itself.'));
      return yield* entries.readAnniversaries(
        ['08-26'],
        '2026-08-26',
        anniversaryLimit,
      );
    }),
  );
  expect(anniversaries.map((entry) => entry.date)).toEqual([
    '2025-08-26',
    '2024-08-26',
  ]);
});
it('reads February 28 of a year without a leap day together with earlier leap days', async () => {
  const anniversaries = await withRepository((entries) =>
    Effect.gen(function* () {
      for (const date of [
        '2022-02-28',
        '2023-02-28',
        '2024-02-28',
        '2024-02-29',
        '2025-02-28',
        '2026-02-28',
        '2026-03-01',
      ]) {
        yield* entries.save(draft(date, `Written on ${date}.`));
      }
      const before = '2027-02-28';
      return yield* entries.readAnniversaries(
        anniversaryMonthDays(before),
        before,
        anniversaryLimit,
      );
    }),
  );

  // The leap day shares 2024's place, so the fourth year back still comes.
  expect(anniversaries.map((entry) => entry.date)).toEqual([
    '2026-02-28',
    '2025-02-28',
    '2024-02-29',
    '2024-02-28',
    '2023-02-28',
  ]);
});
it('keeps leap days off February 28 of a leap year', async () => {
  const anniversaries = await withRepository((entries) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2024-02-28', 'The day before the leap day.'));
      yield* entries.save(draft('2024-02-29', 'The leap day.'));
      yield* entries.save(draft('2027-02-28', 'The last day of February.'));
      const before = '2028-02-28';
      return yield* entries.readAnniversaries(
        anniversaryMonthDays(before),
        before,
        anniversaryLimit,
      );
    }),
  );

  expect(anniversaries.map((entry) => entry.date)).toEqual([
    '2027-02-28',
    '2024-02-28',
  ]);
});
it('limits leap-day anniversaries with the shared page limit', async () => {
  const anniversaries = await withRepository((entries) =>
    Effect.gen(function* () {
      for (const year of ['2004', '2008', '2012', '2016', '2020']) {
        yield* entries.save(draft(`${year}-02-29`, `Leap day ${year}.`));
      }
      yield* entries.save(draft('2020-02-28', 'The day before.'));
      const before = '2024-02-29';
      return yield* entries.readAnniversaries(
        anniversaryMonthDays(before),
        before,
        anniversaryLimit,
      );
    }),
  );

  expect(anniversaries.map((entry) => entry.date)).toEqual([
    '2020-02-29',
    '2016-02-29',
    '2012-02-29',
    '2008-02-29',
  ]);
});

it('reads only the bounded memory projection from rows with large search data', async () => {
  const hugeSearchWordCount = 2048;
  const largeSearchByteFloor = 10_000;
  const isoYearEnd = 4;
  const hugeScripture = 'searchable '.repeat(hugeSearchWordCount).trim();
  const before = '2026-08-26';
  const result = await withRepository((entries) =>
    Effect.gen(function* () {
      for (const year of ['2021', '2022', '2023', '2024', '2025']) {
        yield* entries.save({
          date: `${year}-08-26`,
          journalMarkdown: `## ${year} opening\n\nRecognisable words.`,
          scriptureMarkdown: hugeScripture,
          scriptureReference: '',
          baseRevision: 0,
        });
      }
      const sql = yield* SqlClient.SqlClient;
      const stored = yield* sql<{ readonly bytes: number }>`
        select max(octet_length(scripture_search_text))::integer as bytes
        from entry
      `;
      const rows = yield* entries.readAnniversaries(
        anniversaryMonthDays(before),
        before,
        anniversaryLimit,
      );
      return { rows, storedBytes: stored[0]?.bytes ?? 0 };
    }),
  );

  expect(result.storedBytes).toBeGreaterThan(largeSearchByteFloor);
  expect(
    Object.keys(result.rows[0] ?? {}).sort((left, right) =>
      left.localeCompare(right),
    ),
  ).toEqual([
    'date',
    'journalMarkdown',
    'journalWordCount',
    'revision',
    'scriptureMarkdown',
    'scriptureWordCount',
  ]);
  expect(result.rows.map(anniversaryOf(before))).toEqual(
    ['2025', '2024', '2023', '2022'].map((year) => ({
      date: `${year}-08-26`,
      journalMarkdown: `## ${year} opening\n\nRecognisable words.`,
      scriptureMarkdown: hugeScripture,
      yearsAgo: Number(before.slice(0, isoYearEnd)) - Number(year),
      words:
        countJournalWords(`## ${year} opening\n\nRecognisable words.`) +
        countJournalWords(hugeScripture),
    })),
  );
});
/*
 * Morning notes and a passage reference are both visible parts of a memory.
 */
it('includes scripture notes and a reference-only anniversary', async () => {
  const anniversaries = await withRepository((entries) =>
    Effect.gen(function* () {
      yield* entries.save({
        date: '2025-08-26',
        journalMarkdown: '',
        scriptureMarkdown: 'A morning worth remembering.',
        scriptureReference: '',
        baseRevision: 0,
      });
      yield* entries.save({
        date: '2024-08-26',
        journalMarkdown: '',
        scriptureMarkdown: '',
        scriptureReference: 'Psalms 23',
        baseRevision: 0,
      });
      return yield* entries.readAnniversaries(
        ['08-26'],
        '2026-08-26',
        anniversaryLimit,
      );
    }),
  );
  expect(
    anniversaries.map((entry) => ({
      date: entry.date,
      scriptureMarkdown: entry.scriptureMarkdown,
      scriptureReference: entry.scriptureReference,
    })),
  ).toEqual([
    {
      date: '2025-08-26',
      scriptureMarkdown: 'A morning worth remembering.',
      scriptureReference: undefined,
    },
    {
      date: '2024-08-26',
      scriptureMarkdown: '',
      scriptureReference: { book: 'Psalms', chapter: 23 },
    },
  ]);
});

it('reports no archive coverage while the journal is empty', async () => {
  const history = await withRepository((entries) =>
    entries.readHistory(historyRequest('2026-08-26')),
  );
  expect(history.earliest).toBeUndefined();
  expect(history.exportAvailable).toBe(false);
});

it('reports recoverable stored source separately from archive activity', async () => {
  const history = await withRepository((entries) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2026-08-20', '```\n\n```'));
      yield* entries.save({
        ...draft('2026-08-21', ''),
        scriptureMarkdown: '![](https://example.com/image.png)',
      });
      yield* entries.save(draft('2026-08-22', '---\n'));
      yield* entries.save({
        ...draft('2026-08-23', ''),
        scriptureMarkdown: ' \t\r\n',
      });
      return yield* entries.readHistory(historyRequest('2026-08-26'));
    }),
  );

  expect(history.exportAvailable).toBe(true);
  expect(history.earliest).toBeUndefined();
  expect(history.summaries).toEqual([]);
});

it('keeps planned future rows out of the historical archive', async () => {
  const history = await withRepository((entries) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2026-12-01', 'Later this year.'));
      yield* entries.save(draft('2027-01-01', 'Next year.'));
      return yield* entries.readHistory(historyRequest('2026-08-26'));
    }),
  );

  expect(history.earliest).toBeUndefined();
  expect(history.exportAvailable).toBe(true);
  expect(history.summaries).toEqual([]);
});

it('reports the oldest written day as where the archive starts', async () => {
  const earliest = await withRepository((entries) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2026-03-15', 'Later.'));
      yield* entries.save(draft('2025-11-02', 'Earlier.'));
      return yield* entries.readHistory(historyRequest('2026-08-26'));
    }),
  );
  expect(earliest.earliest).toBe('2025-11-02');
});

it('keeps an empty historical row without extending archive coverage', async () => {
  const history = await withRepository((entries) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2024-01-01', ''));
      yield* entries.save(draft('2025-11-02', 'Meaningful.'));
      return yield* entries.readHistory(historyRequest('2026-08-26'));
    }),
  );

  expect(history.earliest).toBe('2025-11-02');
  expect(history.summaries.map((summary) => summary.date)).toEqual([
    '2025-11-02',
  ]);
});

it('removes a cleared journal section from archive coverage', async () => {
  const history = await withRepository((entries) =>
    Effect.gen(function* () {
      const written = yield* entries.save(
        draft('2024-01-01', 'Once meaningful.'),
      );
      yield* entries.save(draft('2024-01-01', '', '', written.revision));
      yield* entries.save(draft('2025-11-02', '', 'Psalms 23'));
      return yield* entries.readHistory(historyRequest('2026-08-26'));
    }),
  );

  expect(history.earliest).toBe('2025-11-02');
  expect(history.summaries.map((summary) => summary.date)).toEqual([
    '2025-11-02',
  ]);
});

it('removes a cleared scripture section from archive coverage', async () => {
  const history = await withRepository((entries) =>
    Effect.gen(function* () {
      const written = yield* entries.save({
        ...draft('2024-01-01', ''),
        scriptureMarkdown: 'Once meaningful.',
      });
      yield* entries.save(draft('2024-01-01', '', '', written.revision));
      yield* entries.save(draft('2025-11-02', 'Still here.'));
      return yield* entries.readHistory(historyRequest('2026-08-26'));
    }),
  );

  expect(history.earliest).toBe('2025-11-02');
  expect(history.summaries.map((summary) => summary.date)).toEqual([
    '2025-11-02',
  ]);
});

it('reports a truly empty archive after every meaningful section is cleared', async () => {
  const history = await withRepository((entries) =>
    Effect.gen(function* () {
      const journal = yield* entries.save(
        draft('2024-01-01', 'Once meaningful.'),
      );
      const scripture = yield* entries.save(
        draft('2025-11-02', '', 'Psalms 23'),
      );
      yield* entries.save(draft('2024-01-01', '', '', journal.revision));
      yield* entries.save(draft('2025-11-02', '', '', scripture.revision));
      return yield* entries.readHistory(historyRequest('2026-08-26'));
    }),
  );

  expect(history.earliest).toBeUndefined();
  expect(history.exportAvailable).toBe(false);
  expect(history.summaries).toEqual([]);
});

it('holds one snapshot while a concurrent archive-visible row commits', async () => {
  const tableName = `archive_snapshot_test_${crypto.randomUUID().replaceAll('-', '')}`;
  const observed = await withCommittedRepository(() =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const table = sql(tableName);
      const rowExists = () =>
        sql<{ readonly present: boolean }>`
          select exists(
            select 1 from ${table}
          ) as present
        `.pipe(Effect.map((rows) => rows[0]?.present ?? false));

      yield* sql`create table ${table} (marker integer primary key)`;
      return yield* Effect.gen(function* () {
        const firstReadDone = yield* Deferred.make<void>();
        const continueRead = yield* Deferred.make<void>();
        const reader = yield* inRepeatableReadSnapshot(
          sql,
          Effect.gen(function* () {
            const before = yield* rowExists();
            yield* Deferred.succeed(firstReadDone, undefined);
            yield* Deferred.await(continueRead);
            const after = yield* rowExists();
            return { before, after };
          }),
        ).pipe(Effect.forkChild);

        yield* Deferred.await(firstReadDone);
        yield* sql`insert into ${table} (marker) values (1)`;
        yield* Deferred.succeed(continueRead, undefined);
        const snapshot = yield* Fiber.join(reader);
        const visibleAfterCommit = yield* rowExists();
        return { snapshot, visibleAfterCommit };
      }).pipe(Effect.ensuring(sql`drop table ${table}`.pipe(Effect.orDie)));
    }),
  );

  expect(observed.snapshot).toEqual({ before: false, after: false });
  expect(observed.visibleAfterCommit).toBe(true);
});
