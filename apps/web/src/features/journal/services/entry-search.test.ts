/**
 * Search against a real Postgres, because everything it claims belongs to the
 * database: whether the stored index really covers the evening, the morning and
 * the book name, whether a term written as a prefix reaches the longer word,
 * and whether a day holding only some of the typed words is left out.
 *
 * `testing/database-harness.ts` owns the pool, the runtime and the rollback;
 * `shared/testing/test-database.ts` owns the database itself and says what
 * these tests do and do not touch.
 */

import { expect, it } from 'bun:test';
import { Effect } from 'effect';

import { searchHitOf } from '../search-contract.ts';
import { readableExcerpts } from '../search-excerpt.ts';
import { searchTerms } from '../search-query.ts';
import { draft, journalDatabase } from '../testing/database-harness.ts';
import { type SearchSpan, writingOnly } from './entry-search.ts';

const { withJournal } = journalDatabase();

/** More than any of these tests writes, so nothing is cut off by accident. */
const plenty = 20;

const asked = (query: string) => searchTerms(query);

/** Only whole words around the found one, with an ellipsis where text was left out. */
const wholeWordsAroundProblem = /^… (?:Wort )+\[Problem\](?: Wort)+ …$/u;

const datesFor = (query: string, limit = plenty) =>
  withJournal(({ entries, search }) =>
    Effect.gen(function* () {
      yield* entries.save(
        draft('2026-03-01', 'Evening. The rain fell all night.'),
      );
      yield* entries.save(
        draft('2026-03-02', 'Evening. A long walk, and then more rain.'),
      );
      yield* entries.save(draft('2026-03-03', 'Evening. Sun, nothing else.'));
      const matches = yield* search.search(asked(query), limit);
      return matches.map((match) => match.date);
    }),
  );

it('finds the days that hold the word', async () => {
  expect(await datesFor('rain')).toEqual(['2026-03-02', '2026-03-01']);
});

it('finds nothing for a word nobody wrote', async () => {
  expect(await datesFor('snow')).toEqual([]);
});

/*
 * Every term has to appear. A day holding only one of two typed words answers a
 * different question than the one that was asked.
 */
it('leaves out a day that holds only some of the words', async () => {
  expect(await datesFor('rain walk')).toEqual(['2026-03-02']);
});

it('reads the newest day first', async () => {
  expect(await datesFor('evening')).toEqual([
    '2026-03-03',
    '2026-03-02',
    '2026-03-01',
  ]);
});

it('stops at the number of days it was asked for', async () => {
  const one = 1;
  expect(await datesFor('rain', one)).toEqual(['2026-03-02']);
});

/** What the street is drawn from, and what one page of the list holds. */
const foundAndListed = (query: string, limit: number, span?: SearchSpan) =>
  withJournal(({ entries, search }) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2026-02-27', 'Evening. Rain on the roof.'));
      yield* entries.save(
        draft('2026-03-01', 'Evening. The rain fell all night.'),
      );
      yield* entries.save(
        draft('2026-03-02', 'Evening. A long walk, and then more rain.'),
      );
      yield* entries.save(draft('2026-03-03', 'Evening. Sun, nothing else.'));
      const found = yield* search.found(asked(query));
      const listed = yield* search.search(
        asked(query),
        limit,
        writingOnly,
        span,
      );
      return { found, listed: listed.map((match) => match.date) };
    }),
  );

/*
 * The street lights every day that holds the words, so the days found are not
 * cut off where the list is, and they read in the order the street is built.
 */
it('names every day that holds the words, oldest first, past the list’s limit', async () => {
  const one = 1;
  expect(await foundAndListed('rain', one)).toEqual({
    found: ['2026-02-27', '2026-03-01', '2026-03-02'],
    listed: ['2026-03-02'],
  });
  expect((await foundAndListed('rain walk', one)).found).toEqual([
    '2026-03-02',
  ]);
  expect((await foundAndListed('snow', one)).found).toEqual([]);
});

/* A house lists its own month, and the street keeps every other light. */
it('lists only the days of a span and still finds the days outside it', async () => {
  expect(
    await foundAndListed('rain', plenty, {
      from: '2026-02-01',
      to: '2026-02-28',
    }),
  ).toEqual({
    found: ['2026-02-27', '2026-03-01', '2026-03-02'],
    listed: ['2026-02-27'],
  });
  // Both ends of the span belong to it.
  expect(
    (
      await foundAndListed('rain', plenty, {
        from: '2026-03-01',
        to: '2026-03-02',
      })
    ).listed,
  ).toEqual(['2026-03-02', '2026-03-01']);
});

/*
 * Every term is matched as a prefix, so a search finds the longer word without
 * the database having to know which language the day was written in.
 */
it('reaches a longer word from the start of it', async () => {
  const dates = await withJournal(({ entries, search }) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2026-03-01', 'Gebete am Morgen.'));
      const matches = yield* search.search(asked('gebet'), plenty);
      return matches.map((match) => match.date);
    }),
  );
  expect(dates).toEqual(['2026-03-01']);
});

/*
 * Postgres refuses a lexeme over 2046 bytes, and the refusal failed the whole
 * save. The run is indexed as its longest prefix the index accepts instead.
 */
it('saves and finds a run of letters longer than the index accepts', async () => {
  const run = 'a'.repeat(2100);
  const dates = await withJournal(({ entries, search }) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2026-03-01', `Before ${run} after.`));
      const matches = yield* search.search(asked(run), plenty);
      return matches.map((match) => match.date);
    }),
  );
  expect(dates).toEqual(['2026-03-01']);
});

it('does not reach a word from the middle of it', async () => {
  const dates = await withJournal(({ entries, search }) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2026-03-01', 'Ein Vorgebet.'));
      const matches = yield* search.search(asked('gebet'), plenty);
      return matches.map((match) => match.date);
    }),
  );
  expect(dates).toEqual([]);
});

it('searches the morning passage as well as the evening', async () => {
  const dates = await withJournal(({ entries, search }) =>
    Effect.gen(function* () {
      yield* entries.save({
        date: '2026-03-01',
        journalMarkdown: 'A quiet evening.',
        scriptureMarkdown: 'Der Herr ist mein Hirte.',
        scriptureReference: 'Psalms 23',
        baseRevision: 0,
      });
      const matches = yield* search.search(asked('hirte'), plenty);
      return matches.map((match) => match.date);
    }),
  );
  expect(dates).toEqual(['2026-03-01']);
});

/*
 * The index is a stored column the database keeps for the row, so a rewritten
 * day is searchable as what it now says and not as what it used to.
 */
it('forgets a word the writer took back out', async () => {
  const dates = await withJournal(({ entries, search }) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2026-03-01', 'The rain fell all night.'));
      yield* entries.save(draft('2026-03-01', 'Clear, in the end.', '', 1));
      const matches = yield* search.search(asked('rain'), plenty);
      return matches.map((match) => match.date);
    }),
  );
  expect(dates).toEqual([]);
});

it('returns only contributing bounded sources and the day, counted', async () => {
  const words = 5;
  const match = await withJournal(({ entries, search }) =>
    Effect.gen(function* () {
      yield* entries.save({
        date: '2026-03-01',
        journalMarkdown: 'The rain fell all night.',
        scriptureMarkdown: '',
        scriptureReference: 'Psalms 23',
        baseRevision: 0,
      });
      const matches = yield* search.search(asked('rain'), plenty);
      return matches.at(0);
    }),
  );
  expect(match?.evidence).toEqual([
    {
      kind: 'evening',
      textIndex: 0,
      termIndex: 0,
      matchStart: 4,
      matchLength: 4,
      start: 'none',
      end: 'none',
    },
  ]);
  expect(match?.texts).toEqual(['The rain fell all night.']);
  expect(match?.words).toBe(words);
});

it('indexes rendered code and image alt text but not their hidden targets', async () => {
  const matches = await withJournal(({ entries, search }) =>
    Effect.gen(function* () {
      yield* entries.save(
        draft(
          '2026-03-01',
          '[visible](secret-target)\n```\nrendered-code\n```\n![rendered-alt](secret-file)',
        ),
      );
      const hidden = yield* search.search(asked('secret'), plenty);
      const code = yield* search.search(asked('rendered code'), plenty);
      const imageAlt = yield* search.search(asked('rendered alt'), plenty);
      return { hidden, code, imageAlt };
    }),
  );
  expect(matches.hidden).toEqual([]);
  expect(matches.code.map((match) => match.date)).toEqual(['2026-03-01']);
  expect(matches.imageAlt.map((match) => match.date)).toEqual(['2026-03-01']);
});

it('matches punctuation-delimited words and canonically normalized text', async () => {
  const dates = await withJournal(({ entries, search }) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2026-03-01', 'Rain,fell by Sprüche.'));
      const matches = yield* search.search(
        asked('rain fell Spru\u0308che'),
        plenty,
      );
      return matches.map((match) => match.date);
    }),
  );
  expect(dates).toEqual(['2026-03-01']);
});

it('finds a reference by its English and German names and keyboard aliases', async () => {
  const labels = await withJournal(({ entries, search }) =>
    Effect.gen(function* () {
      yield* entries.save(
        draft('2026-03-01', 'A quiet evening.', 'Sprüche 12,5-13'),
      );
      const english = yield* search.search(asked('proverbs'), plenty);
      const german = yield* search.search(asked('sprüche'), plenty);
      const keyboard = yield* search.search(asked('sprueche'), plenty);
      const alias = yield* search.search(asked('spr'), plenty);
      return [english, german, keyboard, alias].map(
        (matches) =>
          matches[0]?.texts[
            matches[0]?.evidence.find(
              (evidence) => evidence.kind === 'passage-reference',
            )?.textIndex ?? -1
          ],
      );
    }),
  );
  for (const label of labels) {
    expect(label).toContain('12:5-13');
  }
});

/** A day's evening excerpts as a reader sees them, found words in brackets. */
const readEvening = (text: string, query: string) =>
  withJournal(({ entries, search }) =>
    Effect.gen(function* () {
      yield* entries.save(draft('2026-03-01', text));
      const [match] = yield* search.search(asked(query), plenty);
      const source = match && searchHitOf(match).sources[0];
      return source === undefined
        ? []
        : readableExcerpts(source.excerpts, source.kind).map((segments) =>
            segments
              .map(({ match: found, text: part }) =>
                found ? `[${part}]` : part,
              )
              .join(''),
          );
    }),
  );

it('shows a note whole from its first word to its last, such as "kein"', async () => {
  const note =
    'kein Problem mit dem Termin, und danach war der Abend still, bis alle im Haus schliefen';
  expect(await readEvening(note, 'problem')).toEqual([
    note.replace('Problem', '[Problem]'),
  ]);
});

it('shows a note whole when a character beyond U+FFFF comes before the found word', async () => {
  const note = 'kein 😀 Problem mit dem Termin';
  expect(await readEvening(note, 'problem')).toEqual([
    note.replace('Problem', '[Problem]'),
  ]);
});

it('leaves out only the words a cut deep in a note split', async () => {
  const wordsBefore = 30;
  const wordsAfter = 60;
  const note = `${'Wort '.repeat(wordsBefore)}Problem${' Wort'.repeat(wordsAfter)}`;
  const [excerpt = ''] = await readEvening(note, 'problem');
  expect(excerpt).toMatch(wholeWordsAroundProblem);
});
