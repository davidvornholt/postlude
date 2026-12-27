import { expect, it } from 'bun:test';
import { Effect, Schema } from 'effect';

import { runCliCommand } from '../cli/cli-program.ts';
import { EntryDraftSchema } from '../schemas/entry.ts';
import { journalDatabase } from '../testing/database-harness.ts';
import { sampleDayMetrics } from '../testing/evening-view.ts';

// PostgreSQL refuses some text that is ordinary to a browser, and the refusal
// fails the whole day's save as if the connection had dropped. Every text a
// writer or the /wrap can send is saved here with each kind it has refused.

const { withEveryService } = journalDatabase();
const day = '2026-10-30';

const words = Array.from({ length: 200 }, (_, index) => `word${index}`);
const texts = {
  'a NUL character': 'before\0after',
  'half an emoji': `before${'🌧️'.slice(0, 1)}after`,
  'a run longer than an index word': `before ${'a'.repeat(3000)} after`,
  'enough words for a long search vector': words.join(' '),
  'a verse beyond a 32-bit integer': 'Psalms 23:99999999999',
};

const emptyDraft = {
  date: day,
  journalMarkdown: '',
  scriptureMarkdown: '',
  scriptureReference: '',
  baseRevision: 0,
};
const writtenFields = Object.entries(emptyDraft).flatMap(([field, value]) =>
  value === '' ? [field] : [],
);
const decodeDraft = Schema.decodeUnknownEffect(EntryDraftSchema);

it.each(
  Object.entries(texts).flatMap(([kind, text]) =>
    writtenFields.map((field) => [field, kind, text] as const),
  ),
)('saves a day whose %s holds %s', async (field, _kind, text) => {
  const failure = await withEveryService(({ entries }) =>
    decodeDraft({ ...emptyDraft, [field]: text }).pipe(
      Effect.flatMap(entries.save),
      Effect.andThen(entries.read(day)),
      Effect.as('none'),
      Effect.catch((error) => Effect.succeed(error._tag)),
    ),
  );

  // A reference the writer has to correct is refused with its own message.
  expect(['none', 'JournalValidationError']).toContain(failure);
});

it.each(Object.entries(texts))(
  'stores a report that holds %s',
  async (_kind, text) => {
    const wrap = {
      dayMetrics: { ...sampleDayMetrics(day), metricsVersion: 1 },
      metricsVersion: 1,
      reportDocument: {
        version: 1,
        blocks: [{ kind: 'paragraph', text: [text] }],
      },
      reportModel: 'wrap-model',
      areaCorrections: {
        threads: {},
        windows: { [text.slice(0, 20)]: 'admin' },
      },
    };
    await withEveryService(() =>
      runCliCommand(
        { kind: 'agent-area-put', date: day },
        Effect.succeed(JSON.stringify(wrap)),
      ),
    );
  },
);
