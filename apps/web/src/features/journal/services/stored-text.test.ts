import { expect, it } from 'bun:test';
import { Effect, Schema } from 'effect';

import { runCliCommand } from '../cli/cli-program.ts';
import { EntryDraftSchema, type JournalEntry } from '../schemas/entry.ts';
import { scriptureLineOf } from '../scripture-reference.ts';
import { journalDatabase } from '../testing/database-harness.ts';
import { sampleDayMetrics } from '../testing/evening-view.ts';

// Text that PostgreSQL has refused at least once, which failed the whole day's
// save as if the connection had dropped.

const { withEveryService } = journalDatabase();
const day = '2026-10-30';

const words = Array.from({ length: 200 }, (_, index) => `word${index}`);
const longRun = `before ${'a'.repeat(3000)} after`;
/** Each kind with a text and what is stored of it. */
const texts = Object.entries({
  'a NUL character': ['before\0after', 'beforeafter'],
  'half an emoji': [`before${'🌧️'.slice(0, 1)}after`, 'beforeafter'],
  'halves of an emoji around a NUL': ['before\ud83d\0\ude00', 'before'],
  'a run longer than an index word': [longRun, longRun],
  'enough words for a long search vector': [words.join(' '), words.join(' ')],
  'a verse beyond a 32-bit integer': [
    'Psalms 23:99999999999',
    'Psalms 23:99999999999',
  ],
} as const).map(([kind, [text, stored]]) => ({ kind, text, stored }));

const emptyDraft = {
  date: day,
  journalMarkdown: '',
  scriptureMarkdown: '',
  scriptureReference: '',
  baseRevision: 0,
};
const shownFields = {
  journalMarkdown: ({ journalMarkdown }: JournalEntry) => journalMarkdown,
  scriptureMarkdown: ({ scriptureMarkdown }: JournalEntry) => scriptureMarkdown,
  scriptureReference: scriptureLineOf,
};
const decodeDraft = Schema.decodeUnknownEffect(EntryDraftSchema);

it.each(
  Object.entries(shownFields).flatMap(([field, shown]) =>
    texts.map((sample) => ({ ...sample, field, shown })),
  ),
)('saves a day whose $field holds $kind', async (sample) => {
  const saved = await withEveryService(({ entries }) =>
    decodeDraft({ ...emptyDraft, [sample.field]: sample.text }).pipe(
      Effect.flatMap(entries.save),
      Effect.andThen(entries.read(day)),
    ),
  );

  expect(saved && sample.shown(saved)).toBe(sample.stored);
});

it.each(texts)('stores a report that holds $kind', async ({ text, stored }) => {
  const wrapWith = (held: string) => ({
    reportDocument: {
      version: 1,
      blocks: [{ kind: 'paragraph', text: [held] }],
    },
    areaCorrections: { threads: {}, windows: { [held.slice(0, 20)]: 'admin' } },
  });
  const wrap = await withEveryService(() =>
    runCliCommand(
      { kind: 'agent-area-put', date: day },
      Effect.succeed(
        JSON.stringify({
          ...wrapWith(text),
          dayMetrics: { ...sampleDayMetrics(day), metricsVersion: 1 },
          metricsVersion: 1,
          reportModel: 'wrap-model',
        }),
      ),
    ).pipe(
      Effect.andThen(
        runCliCommand(
          { kind: 'agent-area-get', date: day },
          Effect.succeed(''),
        ),
      ),
    ),
  );

  expect(wrap).toMatchObject(wrapWith(stored));
});
