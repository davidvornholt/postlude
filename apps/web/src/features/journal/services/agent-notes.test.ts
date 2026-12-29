import { describe, expect, it } from 'bun:test';
import Anthropic from '@anthropic-ai/sdk';
import { Effect, Layer, Logger } from 'effect';
import { AgentNoteGenerationError } from '../errors/journal-errors.ts';
import {
  closedDayNeededMessage,
  notConfiguredMessage,
} from '../evening-messages.ts';
import { shiftJournalDate } from '../journal-day.ts';
import { dayMetricsFor } from '../testing/agent-note-input.ts';
import { draft, journalDatabase } from '../testing/database-harness.ts';
import {
  type AgentNoteDraft,
  AgentNoteGenerator,
  type AgentNoteInput,
  weekNoteEarlierDays,
} from './agent-note-generator.ts';
import { AgentNotes, unexpectedFailureMessage } from './agent-notes.ts';
import {
  agentNoteGeneratorFor,
  claudeAgentNoteGenerator,
  claudeCreateMessage,
  requestFailedMessage,
} from './claude-agent-note-generator.ts';

const { withEvening } = journalDatabase();

/** A Friday, and the Sunday that ends its week. */
const day = '2026-10-09';
const sunday = '2026-10-11';
/** The day's three ratings, which closing it needs. */
const rated = {
  date: day,
  energy: 'okay',
  progress: 'solid',
  repeatDay: 'yes',
} as const;

/** `AgentNotes` with this generator, writing each note before returning. */
const notesWith = (
  generate: (
    input: AgentNoteInput,
  ) => Effect.Effect<AgentNoteDraft, AgentNoteGenerationError>,
) =>
  AgentNotes.pipe(
    Effect.provide(
      AgentNotes.layerAwaited.pipe(
        Layer.provide(
          Layer.succeed(
            AgentNoteGenerator,
            AgentNoteGenerator.of({ generate }),
          ),
        ),
      ),
    ),
  );

const notConfiguredNotes = notesWith(
  agentNoteGeneratorFor(undefined, claudeCreateMessage).generate,
);

const writing = (brief: string) => () =>
  Effect.succeed({ weekNote: null, brief, model: 'note-model' });

const steadyDay = {
  weekNote: null,
  brief: 'A walk, then work.',
  model: 'note-model',
};

/** `AgentNotes` that writes `steadyDay`, with a note on a Sunday, and keeps each input. */
const recordingNotes = (inputs: Array<AgentNoteInput>) =>
  notesWith((input) => {
    inputs.push(input);
    return Effect.succeed({
      ...steadyDay,
      weekNote: input.week === null ? null : 'A steady week.',
    });
  });

describe('closing a day', () => {
  it('writes the brief from the day, its ratings and /wrap alone', async () => {
    const inputs: Array<AgentNoteInput> = [];
    const outcome = await withEvening(({ entries, ratings }) =>
      Effect.gen(function* () {
        const notes = yield* recordingNotes(inputs);
        const entry = yield* entries.save(draft(day, 'Long walk, then work.'));
        yield* ratings.save(rated);
        const closed = yield* notes.closeDay(day);
        return { entry, closed };
      }),
    );
    expect(inputs).toHaveLength(1);
    const [given] = inputs;
    expect(given?.entry.journalMarkdown).toBe('Long walk, then work.');
    expect(given?.rating.energy).toBe('okay');
    expect(given?.wrap.dayMetrics).toBeNull();
    expect(given?.dayReport).toBeNull();
    expect(given?.week).toBeNull();
    expect(outcome.closed.rating.closedAt).toBeInstanceOf(Date);
    expect(outcome.closed.agentNote).toMatchObject({
      status: 'ready',
      weekNote: null,
      brief: 'A walk, then work.',
      model: 'note-model',
      basedOnRevision: outcome.entry.revision,
      entryRevision: outcome.entry.revision,
      error: null,
    });
  });

  it('writes a brief for a day with no entry from revision 0', async () => {
    const closed = await withEvening(({ ratings }) =>
      Effect.gen(function* () {
        const notes = yield* notesWith(writing('Nothing written.'));
        yield* ratings.save(rated);
        return yield* notes.closeDay(day);
      }),
    );
    expect(closed.agentNote.status).toBe('ready');
    expect(closed.agentNote.basedOnRevision).toBe(0);
  });

  it('says plainly that no generator is set up', async () => {
    const closed = await withEvening(({ ratings }) =>
      Effect.gen(function* () {
        const notes = yield* notConfiguredNotes;
        yield* ratings.save(rated);
        return yield* notes.closeDay(day);
      }),
    );
    expect(closed.rating.closedAt).toBeInstanceOf(Date);
    expect(closed.agentNote.status).toBe('failed');
    expect(closed.agentNote.error).toBe(notConfiguredMessage);
  });

  it('leaves the day open when its note could not be asked for', async () => {
    const outcome = await withEvening(({ ratings, sql }) =>
      Effect.gen(function* () {
        const notes = yield* notesWith(writing('A steady day.'));
        yield* ratings.save(rated);
        yield* sql`create function pg_temp.refuse() returns trigger language plpgsql
          as $$ begin raise exception 'refused'; end $$`;
        yield* sql`create trigger refuse before insert on agent_area
          execute function pg_temp.refuse()`;
        const error = yield* Effect.flip(notes.closeDay(day));
        const rating = yield* ratings.read(day);
        yield* sql`drop trigger refuse on agent_area`;
        return { error, rating, retried: yield* notes.closeDay(day) };
      }),
    );
    expect(outcome.error._tag).toBe('JournalWriteError');
    expect(outcome.rating.closedAt).toBeNull();
    expect(outcome.retried.agentNote.brief).toBe('A steady day.');
  });

  it('does not ask again for a day closed already', async () => {
    let calls = 0;
    await withEvening(({ ratings }) =>
      Effect.gen(function* () {
        const notes = yield* notesWith(() => {
          calls += 1;
          return writing('Once.')();
        });
        yield* ratings.save(rated);
        yield* notes.closeDay(day);
        yield* notes.closeDay(day);
      }),
    );
    expect(calls).toBe(1);
  });
});

describe('closing a Sunday', () => {
  it('writes the note from what was written that week and the briefs of the weeks before', async () => {
    const inputs: Array<AgentNoteInput> = [];
    const lastSunday = shiftJournalDate(sunday, -7);
    const closed = await withEvening(({ entries, ratings }) =>
      Effect.gen(function* () {
        const notes = yield* recordingNotes(inputs);
        yield* entries.save(draft(lastSunday, 'Written the week before.'));
        yield* entries.save(draft(day, 'Written on Friday.'));
        for (const date of [lastSunday, day, sunday]) {
          yield* ratings.save({ ...rated, date });
        }
        yield* notes.closeDay(lastSunday);
        yield* notes.closeDay(day);
        return yield* notes.closeDay(sunday);
      }),
    );
    expect(closed.agentNote).toMatchObject({
      status: 'ready',
      weekNote: 'A steady week.',
      brief: steadyDay.brief,
    });
    const week = inputs.at(-1)?.week;
    expect(week?.days.map(({ date }) => date)).toEqual([
      '2026-10-05',
      '2026-10-06',
      '2026-10-07',
      '2026-10-08',
      day,
      '2026-10-10',
    ]);
    expect(week?.days.find(({ date }) => date === day)).toMatchObject({
      journalMarkdown: 'Written on Friday.',
      brief: steadyDay.brief,
    });
    expect(week?.days[0]).toMatchObject({ journalMarkdown: '', brief: null });
    expect(week?.daysBefore).toHaveLength(weekNoteEarlierDays);
    expect(week?.daysBefore.at(-1)).toMatchObject({
      date: lastSunday,
      brief: steadyDay.brief,
    });
    expect(JSON.stringify(week)).not.toContain('Written the week before.');
  });

  it('makes the note stale when another day of the week is closed later, even without a brief', async () => {
    const outcome = await withEvening(({ ratings, sql }) =>
      Effect.gen(function* () {
        const notes = yield* recordingNotes([]);
        const failing = yield* notConfiguredNotes;
        yield* ratings.save({ ...rated, date: sunday });
        yield* ratings.save(rated);
        yield* notes.closeDay(sunday);
        const before = yield* notes.read(sunday);
        yield* failing.closeDay(day);
        // The test's transaction has one time for all it stores.
        yield* sql`
          update day_rating set closed_at = clock_timestamp()
          where entry_date = ${day}
        `;
        const after = yield* notes.read(sunday);
        return { before, after, friday: yield* notes.read(day) };
      }),
    );
    expect(outcome.before.status).toBe('ready');
    expect(outcome.after).toMatchObject({ status: 'stale', weekMovedOn: true });
    expect(outcome.friday.status).toBe('failed');
  });

  it('makes the note stale when another day of the week is corrected without being reopened', async () => {
    const outcome = await withEvening(({ entries, ratings, sql }) =>
      Effect.gen(function* () {
        const notes = yield* recordingNotes([]);
        const first = yield* entries.save(draft(day, 'Written on Friday.'));
        yield* ratings.save({ ...rated, date: sunday });
        yield* notes.closeDay(sunday);
        const before = yield* notes.read(sunday);
        yield* entries.save(draft(day, 'Corrected.', '', first.revision));
        // The test's transaction has one time for all it stores.
        yield* sql`
          update entry set updated_at = clock_timestamp()
          where entry_date = ${day}
        `;
        return { before, after: yield* notes.read(sunday) };
      }),
    );
    expect(outcome.before.status).toBe('ready');
    expect(outcome.after).toMatchObject({ status: 'stale', weekMovedOn: true });
  });
});

describe('the briefs a Sunday is given of its week', () => {
  it('leaves out a brief of the week from before its day was closed again', async () => {
    const inputs: Array<AgentNoteInput> = [];
    await withEvening(({ ratings }) =>
      Effect.gen(function* () {
        const notes = yield* recordingNotes(inputs);
        const failing = yield* notConfiguredNotes;
        yield* ratings.save(rated);
        yield* ratings.save({ ...rated, date: sunday });
        yield* notes.closeDay(day);
        yield* ratings.reopen(day);
        yield* ratings.save({ ...rated, energy: 'drained' });
        yield* failing.closeDay(day);
        yield* notes.closeDay(sunday);
      }),
    );
    expect(
      inputs.at(-1)?.week?.days.find(({ date }) => date === day),
    ).toMatchObject({
      rating: { energy: 'drained' },
      brief: null,
    });
  });

  it('leaves out a brief of the week that its day’s writing has moved past', async () => {
    const inputs: Array<AgentNoteInput> = [];
    await withEvening(({ entries, ratings }) =>
      Effect.gen(function* () {
        const notes = yield* recordingNotes(inputs);
        const first = yield* entries.save(draft(day, 'Written on Friday.'));
        yield* ratings.save(rated);
        yield* ratings.save({ ...rated, date: sunday });
        yield* notes.closeDay(day);
        yield* entries.save(
          draft(day, 'Corrected on Saturday.', '', first.revision),
        );
        yield* notes.closeDay(sunday);
      }),
    );
    expect(
      inputs.at(-1)?.week?.days.find(({ date }) => date === day),
    ).toMatchObject({ journalMarkdown: 'Corrected on Saturday.', brief: null });
  });
});

describe('a day with a note from before the notes on weeks', () => {
  it('keeps it when its brief is written again', async () => {
    const note = await withEvening(({ ratings, sql }) =>
      Effect.gen(function* () {
        const before = yield* notesWith(writing('The first brief.'));
        const notes = yield* notesWith(writing('A new brief.'));
        yield* ratings.save(rated);
        yield* before.closeDay(day);
        yield* sql`
          update agent_area set agent_note = 'A note on the day.'
          where entry_date = ${day}
        `;
        return yield* notes.regenerate(day);
      }),
    );
    expect(note).toMatchObject({
      dayNote: 'A note on the day.',
      brief: 'A new brief.',
    });
  });
});

describe("the day's report as the model is given it", () => {
  it("gives the model the text of the day's report, and no earlier day's", async () => {
    const marker = 'Dayreportmarker';
    const earlier = shiftJournalDate(day, -1);
    const inputs: Array<AgentNoteInput> = [];
    await withEvening(({ entries, ratings, areas }) =>
      Effect.gen(function* () {
        const notes = yield* recordingNotes(inputs);
        for (const date of [earlier, day]) {
          yield* areas.putWrap(date, {
            dayMetrics: dayMetricsFor(date),
            metricsVersion: 2,
            reportDocument: {
              version: 1,
              blocks: [
                {
                  kind: 'section',
                  heading: 'Day report',
                  blocks: [
                    {
                      kind: 'paragraph',
                      text: [`09:00–10:00 ${marker} on ${date}.`],
                    },
                  ],
                },
              ],
            },
            reportModel: 'wrap-model',
            areaCorrections: { threads: {}, windows: {} },
          });
        }
        yield* entries.save(draft(day, 'Long walk, then work.'));
        yield* ratings.save(rated);
        yield* notes.closeDay(day);
      }),
    );
    expect(inputs).toHaveLength(1);
    const [given] = inputs;
    expect(given?.dayReport).toBe(
      `Day report 09:00–10:00 ${marker} on ${day}.`,
    );
    expect(given?.wrap.dayMetrics?.day).toBe(day);
    expect(JSON.stringify(inputs)).not.toContain(`${marker} on ${earlier}`);
  });

  it('gives the model no Focus tile or Focus fact from a stored report', async () => {
    const inputs: Array<AgentNoteInput> = [];
    await withEvening(({ ratings, areas }) =>
      Effect.gen(function* () {
        const notes = yield* recordingNotes(inputs);
        yield* areas.putWrap(day, {
          dayMetrics: dayMetricsFor(day),
          metricsVersion: 2,
          reportDocument: {
            version: 1,
            blocks: [
              {
                kind: 'tiles',
                tiles: [
                  { label: 'Screen time', value: { minutes: 380 } },
                  {
                    label: 'Focus',
                    value: { minutes: 180 },
                    note: ['Short stretches: 1 h 10 min'],
                  },
                ],
              },
              {
                kind: 'section',
                heading: 'Day report',
                blocks: [
                  {
                    kind: 'facts',
                    items: [
                      { term: 'Output', details: [['Two pull requests.']] },
                      { term: 'Focus', details: [['Three long blocks.']] },
                    ],
                  },
                ],
              },
            ],
          },
          reportModel: 'wrap-model',
          areaCorrections: { threads: {}, windows: {} },
        });
        yield* ratings.save(rated);
        yield* notes.closeDay(day);
      }),
    );
    expect(inputs[0]?.dayReport).toBe(
      'Screen time 6 h 20 min Day report Output Two pull requests.',
    );
  });
});

describe('a failed note', () => {
  it('keeps the previous note and shows why the new one failed', async () => {
    const note = await withEvening(({ ratings }) =>
      Effect.gen(function* () {
        yield* ratings.save(rated);
        const first = yield* notesWith(writing('The first brief.'));
        yield* first.closeDay(day);
        const failing = yield* notesWith(() =>
          Effect.fail(
            new AgentNoteGenerationError({ message: 'The model is busy.' }),
          ),
        );
        return yield* failing.regenerate(day);
      }),
    );
    expect(note.status).toBe('failed');
    expect(note.error).toBe('The model is busy.');
    expect(note.brief).toBe('The first brief.');
  });

  it('stores a generic message when the generator dies', async () => {
    const note = await withEvening(({ ratings }) =>
      Effect.gen(function* () {
        yield* ratings.save(rated);
        const dying = yield* notesWith(() =>
          Effect.die(new Error('secret prompt text')),
        );
        return (yield* dying.closeDay(day)).agentNote;
      }),
    );
    expect(note.status).toBe('failed');
    expect(note.error).toBe(unexpectedFailureMessage);
  });
});

describe('what a failed note leaves behind', () => {
  it('logs and stores none of the journal text a service error echoes', async () => {
    const journalText = 'PRIVATE-JOURNAL-TEXT Heute war ich müde.';
    const logged: Array<string> = [];
    const capture = Logger.make((options) => {
      logged.push(Logger.formatSimple.log(options));
      logged.push(JSON.stringify(Logger.formatStructured.log(options)));
    });
    const echoing = claudeAgentNoteGenerator((request) =>
      Promise.reject(
        Anthropic.APIError.generate(
          400,
          {
            type: 'error',
            error: {
              type: 'invalid_request_error',
              message: `Malformed input: ${JSON.stringify(request.messages)}`,
            },
          },
          undefined,
          new Headers({ 'request-id': 'request-1' }),
        ),
      ),
    );
    const note = await withEvening(({ entries, ratings }) =>
      Effect.gen(function* () {
        const notes = yield* notesWith(echoing.generate);
        yield* entries.save(draft(day, journalText));
        yield* ratings.save(rated);
        return (yield* notes.closeDay(day)).agentNote;
      }).pipe(Effect.provide(Logger.layer([capture]))),
    );
    expect(note.status).toBe('failed');
    expect(note.error).toBe(requestFailedMessage);
    expect(logged.join('\n')).toContain('request-1');
    expect(logged.join('\n')).not.toContain('PRIVATE-JOURNAL-TEXT');
    expect(logged.join('\n')).not.toContain('day_data');
  });
});

describe('regenerating', () => {
  it('needs a closed day', async () => {
    const error = await withEvening(({ ratings }) =>
      Effect.gen(function* () {
        const notes = yield* notesWith(writing('Never.'));
        yield* ratings.save(rated);
        return yield* Effect.flip(notes.regenerate(day));
      }),
    );
    expect(error.message).toBe(closedDayNeededMessage);
  });

  it('replaces a stale brief with one from the current entry', async () => {
    const outcome = await withEvening(({ entries, ratings }) =>
      Effect.gen(function* () {
        let version = 0;
        const notes = yield* notesWith(() => {
          version += 1;
          return Effect.succeed({
            weekNote: null,
            brief: `Brief ${version}.`,
            model: 'note-model',
          });
        });
        const first = yield* entries.save(draft(day, 'First words.'));
        yield* ratings.save(rated);
        yield* notes.closeDay(day);
        yield* entries.save(draft(day, 'Second words.', '', first.revision));
        const stale = yield* notes.read(day);
        const renewed = yield* notes.regenerate(day);
        return { stale, renewed };
      }),
    );
    expect(outcome.stale.status).toBe('stale');
    expect(outcome.stale.brief).toBe('Brief 1.');
    expect(outcome.renewed.status).toBe('ready');
    expect(outcome.renewed.brief).toBe('Brief 2.');
    expect(outcome.renewed.basedOnRevision).toBe(outcome.renewed.entryRevision);
  });

  it('leaves the note in place when the day is reopened', async () => {
    const note = await withEvening(({ ratings }) =>
      Effect.gen(function* () {
        const notes = yield* notesWith(writing('Kept.'));
        yield* ratings.save(rated);
        yield* notes.closeDay(day);
        yield* ratings.reopen(day);
        return yield* notes.read(day);
      }),
    );
    expect(note.status).toBe('ready');
    expect(note.brief).toBe('Kept.');
  });
});
