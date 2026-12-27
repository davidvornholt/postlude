import { expect, it } from 'bun:test';
import { failingWrites } from '@davidvornholt/failing-writes';
import { pgClientLayer } from '@postlude/db/connections';
import { Effect, Layer } from 'effect';
import { runCliCommand } from '../cli/cli-program.ts';
import { draft } from '../testing/database-harness.ts';
import { sampleDayMetrics } from '../testing/evening-view.ts';
import { withTemporaryDatabase } from '../testing/temporary-database.ts';
import { AgentAreaRepository } from './agent-area-repository.ts';
import { AgentNoteGenerator } from './agent-note-generator.ts';
import { AgentNotes } from './agent-notes.ts';
import { DayRatingRepository } from './day-rating-repository.ts';
import { EntryRepository } from './entry-repository.ts';
import { EntrySearch } from './entry-search.ts';
import { migrateJournalDatabase } from './journal-migration.ts';

const day = '2026-10-09';
const measuredUnder = (metricsVersion: number) => ({
  dayMetrics: { ...sampleDayMetrics(day), metricsVersion },
  metricsVersion,
});
const report = {
  ...measuredUnder(1),
  reportDocument: {
    version: 1,
    blocks: [{ kind: 'paragraph', text: ['A walk.'] }],
  },
  reportModel: 'wrap-model',
  areaCorrections: { threads: {}, windows: {} },
};

const servicesOn = (url: string) =>
  AgentNotes.layerAwaited.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        EntryRepository.layer,
        EntrySearch.layer,
        DayRatingRepository.layer,
        AgentAreaRepository.layer,
        // The app answers before it writes the note, so these requests end
        // where the writing starts.
        Layer.succeed(
          AgentNoteGenerator,
          AgentNoteGenerator.of({ generate: () => Effect.interrupt }),
        ),
      ),
    ),
    Layer.provideMerge(pgClientLayer(url)),
  );

const command = (
  kind: 'agent-area-put' | 'agent-area-remeasure',
  input: unknown,
) => runCliCommand({ kind, date: day }, Effect.succeed(JSON.stringify(input)));

const problems = Effect.gen(function* () {
  const entries = yield* EntryRepository;
  const ratings = yield* DayRatingRepository;
  const notes = yield* AgentNotes;
  const problemsOf = yield* failingWrites([]);
  // In this order, because each action starts from what the ones before stored.
  const found = [
    yield* problemsOf('saving a day', entries.save(draft(day, 'A walk.'))),
    yield* problemsOf(
      'saving it again',
      entries.save(draft(day, 'Another walk.', 'John 3:16', 1)),
    ),
    yield* problemsOf('storing a report', command('agent-area-put', report)),
    yield* problemsOf(
      'measuring it again',
      command('agent-area-remeasure', measuredUnder(2)),
    ),
    yield* problemsOf(
      'rating the day',
      ratings.save({
        date: day,
        energy: 'okay',
        progress: 'solid',
        repeatDay: 'yes',
      }),
    ),
    yield* problemsOf('closing the day', notes.closeDay(day)),
    yield* problemsOf('asking for a new note', notes.regenerate(day)),
    yield* problemsOf('reopening the day', ratings.reopen(day)),
  ];
  return found.flat();
});

it('changes nothing when an action reports an error', () =>
  withTemporaryDatabase(async (pool) => {
    await Effect.runPromise(migrateJournalDatabase(pool));
    const url = pool.options.connectionString ?? '';

    const found = await Effect.runPromise(
      problems.pipe(Effect.provide(servicesOn(url))),
    );

    expect(found).toEqual([]);
  }));
