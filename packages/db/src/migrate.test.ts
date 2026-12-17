import { expect, it } from 'bun:test';
import { Effect } from 'effect';
import type { Pool } from 'pg';
import migrationJournal from '../drizzle/meta/_journal.json' with {
  type: 'json',
};
import { createPool } from './connections.ts';
import { migrateDatabase } from './migrate.ts';
import { databaseUrl } from './test-database-url.ts';

const testTimeoutMilliseconds = 30_000;

const closePool = (pool: Pool) =>
  Effect.promise(() => pool.end()).pipe(Effect.orDie);

const withTemporaryDatabase = <A, E>(
  configured: string,
  body: (pool: Pool) => Effect.Effect<A, E>,
) =>
  Effect.scoped(
    Effect.gen(function* () {
      const admin = yield* Effect.acquireRelease(
        Effect.sync(() => createPool(configured)),
        closePool,
      );
      const name = `postlude_migration_${crypto.randomUUID().replaceAll('-', '')}`;
      yield* Effect.tryPromise(() => admin.query(`create database "${name}"`));
      const targetUrl = new URL(configured);
      targetUrl.pathname = `/${name}`;
      const target = yield* Effect.acquireRelease(
        Effect.sync(() => createPool(targetUrl.toString())),
        (pool) =>
          closePool(pool).pipe(
            Effect.andThen(
              Effect.promise(() =>
                admin.query(`drop database "${name}" with (force)`),
              ).pipe(Effect.orDie),
            ),
          ),
      );
      return yield* body(target);
    }),
  );

const migrationCount = async (pool: Pool): Promise<number> => {
  const result = await pool.query<{ readonly count: number }>(
    'select count(*)::integer as count from drizzle.__drizzle_migrations',
  );
  return result.rows[0]?.count ?? 0;
};

it(
  'applies every generated migration to a fresh database once',
  async () => {
    await Effect.runPromise(
      withTemporaryDatabase(databaseUrl(), (pool) =>
        Effect.gen(function* () {
          yield* migrateDatabase(pool);
          yield* migrateDatabase(pool);
          expect(yield* Effect.promise(() => migrationCount(pool))).toBe(
            migrationJournal.entries.length,
          );
        }),
      ),
    );
  },
  testTimeoutMilliseconds,
);
