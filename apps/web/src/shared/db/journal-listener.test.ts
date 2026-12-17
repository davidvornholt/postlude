import { expect, it } from 'bun:test';
import { migrateDatabase } from '@postlude/db/migrate';
import { Effect } from 'effect';
import { openTestDatabase } from '../testing/test-database.ts';
import { journalListener } from './journal-listener.ts';

it('shares one listening session, drops it after the last tab and can subscribe again', async () => {
  await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { pool } = yield* openTestDatabase(migrateDatabase);
        const listener = journalListener(pool);
        yield* Effect.addFinalizer(() => Effect.sync(listener.close));
        const subscribe = () => {
          const ready = Promise.withResolvers<void>();
          const changed = Promise.withResolvers<string>();
          const closed = Promise.withResolvers<void>();
          const leave = listener.subscribe({
            ready: ready.resolve,
            changed: changed.resolve,
            close: closed.resolve,
          });
          return {
            ready: ready.promise,
            changed: changed.promise,
            closed: closed.promise,
            leave,
          };
        };
        const first = subscribe();
        const second = subscribe();
        yield* Effect.promise(() => Promise.all([first.ready, second.ready]));
        expect(pool.totalCount - pool.idleCount).toBe(1);
        const day = '2020-12-29';
        yield* Effect.tryPromise(() =>
          pool.query("select pg_notify('journal_changes', $1)", [day]),
        );
        const changes = yield* Effect.promise(() =>
          Promise.all([first.changed, second.changed]),
        );
        expect(changes).toEqual([day, day]);
        first.leave();
        expect(pool.totalCount - pool.idleCount).toBe(1);
        second.leave();
        expect(pool.totalCount - pool.idleCount).toBe(0);
        const third = subscribe();
        yield* Effect.promise(() => third.ready);
        listener.close();
        yield* Effect.promise(() => third.closed);
      }),
    ),
  );
});
