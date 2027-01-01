/**
 * A real Postgres for the tests that need one, and a way to leave it exactly as
 * they found it.
 *
 * Some claims are only settled by the database: whether an upsert really
 * replaces a row, whether a DATE column comes back as the calendar date it was
 * written as, whether a check constraint accepts a value. Those tests run here
 * rather than against a stand-in.
 *
 * Each `bun test` process gets a database of its own, created on demand beside
 * the configured one and migrated from the same generated migrations the app
 * deploys. Every checkout on a machine shares the dev Postgres, and a test holds
 * its locks until its rollback, so runs that shared one database blocked each
 * other and failed with timeouts and deadlocks. The run drops its database when
 * it ends (`test-database-teardown.ts`), and the next run drops any that a
 * crashed or interrupted run left behind. Nothing here touches the journal you
 * write in.
 */

import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { createPool } from '@postlude/db/connections';
import { Data, Duration, Effect, Exit, Scope } from 'effect';
import { SqlClient } from 'effect/sql';
import type { SqlError } from 'effect/sql/SqlError';

import { TestDatabaseSetupError } from './test-database-errors.ts';

/**
 * `bun test` runs with `NODE_ENV=test`, and Bun deliberately skips `.env.local`
 * in that mode, so the generated dev environment is invisible to exactly the
 * tests that need it. CI hands `DATABASE_URL` to the job directly and never
 * reaches this path. Locally the value is read back through Bun's own env
 * loader — the same way the canonical justfile reads it — rather than by
 * parsing the file here, so what a generated env file means still has one
 * implementation. Playwright loads this module under Node for the browser
 * database, so the child process is spawned through Node's API, which Bun also
 * provides.
 */
const generatedDevEnvFile = new URL('../../../.env.local', import.meta.url)
  .pathname;

const fromGeneratedDevEnv = (): string => {
  const loaded = spawnSync(
    'bun',
    [
      `--env-file=${generatedDevEnvFile}`,
      '-e',
      'process.stdout.write(process.env.DATABASE_URL ?? "")',
    ],
    { encoding: 'utf8' },
  );
  return loaded.status === 0 ? loaded.stdout : '';
};

/**
 * Missing configuration fails rather than skipping. A database test that
 * quietly does not run is a gate that quietly does not hold, and the two are
 * indistinguishable in a green build.
 */
export const configuredDatabaseUrl = (): Effect.Effect<
  string,
  TestDatabaseSetupError
> => {
  const configured = process.env.DATABASE_URL || fromGeneratedDevEnv();
  if (configured === '') {
    return Effect.fail(
      new TestDatabaseSetupError({
        message:
          'No DATABASE_URL. These tests need a Postgres to run against: run `just dev-env-generate` and `just dev-db-start`, or set DATABASE_URL in the environment.',
        cause: 'DATABASE_URL is empty.',
      }),
    );
  }
  return Effect.succeed(configured);
};

/**
 * The pool type as `@postlude/db` hands it over, rather than as `pg` names it:
 * the package owns the driver, and naming it here would make this file a second
 * declared consumer of a dependency it only ever receives.
 */
export type TestPool = ReturnType<typeof createPool>;

/** Postgres' codes for a database still in use and one already gone. */
const objectInUse = '55006';
const undefinedDatabase = '3D000';

const postgresCode = (cause: unknown): string | undefined =>
  (cause as { readonly code?: string } | null)?.code;

/**
 * A run's database is named after the configured one, the moment it was made,
 * and a random part, so that no two runs share one and a later run can tell how
 * old a leftover is.
 */
const runDatabasePrefix = (configuredName: string): string =>
  `${configuredName}_test_`;

const randomPartLength = 8;

/** What follows the prefix in a run database's name. */
const runDatabaseSuffix = /^(?<createdAt>\d+)_[0-9a-f]+$/u;

export const runDatabaseName = (
  configuredName: string,
  createdAt: number,
): string => {
  const randomPart = crypto
    .randomUUID()
    .replaceAll('-', '')
    .slice(0, randomPartLength);
  return `${runDatabasePrefix(configuredName)}${createdAt}_${randomPart}`;
};

/**
 * How old another run's database must be before this one tries to drop it.
 * Postgres refuses to drop a database while anyone is connected, and a run
 * stays connected to its own from just after it creates it until it drops it.
 * The age covers only the moment between the two.
 */
const leftoverAge = Duration.minutes(10);

/** The databases among `names` that this run may try to drop. */
export const leftoverRunDatabases = (
  configuredName: string,
  names: ReadonlyArray<string>,
  now: number,
): ReadonlyArray<string> => {
  const prefix = runDatabasePrefix(configuredName);
  return names.filter((name) => {
    const createdAt = runDatabaseSuffix.exec(name.slice(prefix.length))?.groups
      ?.createdAt;
    return (
      name.startsWith(prefix) &&
      createdAt !== undefined &&
      now - Number(createdAt) > Duration.toMillis(leftoverAge)
    );
  });
};

type TestDatabaseDependencies<Pool> = {
  readonly createPool: (connectionString: string) => Pool;
  /** Names the database to open, creating it if need be. */
  readonly runDatabase: Effect.Effect<string, TestDatabaseSetupError>;
  readonly migrateDatabase: (pool: Pool) => Effect.Effect<unknown, unknown>;
  readonly closePool: (pool: Pool) => Promise<unknown>;
};

/** A migrated test database: a pool on it, and the URL it was opened from. */
export type TestDatabase<Pool> = {
  readonly pool: Pool;
  readonly url: string;
};

const setupError = (cause: unknown): TestDatabaseSetupError =>
  new TestDatabaseSetupError({
    message: 'The test database could not be prepared.',
    cause,
  });

const withAdminPool = <A>(
  configuredUrl: URL,
  body: (admin: TestPool) => Promise<A>,
): Effect.Effect<A, TestDatabaseSetupError> =>
  Effect.acquireUseRelease(
    Effect.sync(() => createPool(configuredUrl.toString())),
    (admin) => Effect.tryPromise({ try: () => body(admin), catch: setupError }),
    (admin) => Effect.promise(() => admin.end()),
  );

/**
 * Drops what earlier runs left behind. A database that is still in use or that
 * another run dropped first is not this run's concern.
 */
export const dropLeftoverRunDatabases = async (
  admin: TestPool,
  configuredName: string,
): Promise<void> => {
  const { rows } = await admin.query<{ readonly datname: string }>(
    'select datname from pg_database where starts_with(datname, $1)',
    [runDatabasePrefix(configuredName)],
  );
  const leftovers = leftoverRunDatabases(
    configuredName,
    rows.map((row) => row.datname),
    Date.now(),
  );
  await Promise.all(
    leftovers.map((name) =>
      admin.query(`drop database "${name}"`).catch((error: unknown) => {
        const code = postgresCode(error);
        if (code !== objectInUse && code !== undefinedDatabase) {
          throw error;
        }
      }),
    ),
  );
};

/**
 * Lives as long as the test process, and holds this run's database and the
 * connection that keeps other runs from dropping it.
 */
const runScope = Effect.runSync(Scope.make());

/**
 * Creates this run's database the first time a test file asks for it and
 * returns its name every time after. The name cannot be a bound parameter, so it
 * is quoted instead; it comes from configuration rather than from input.
 */
const thisRunDatabase = Effect.runSync(
  Effect.cached(
    Effect.gen(function* () {
      const configured = yield* configuredDatabaseUrl();
      const configuredUrl = yield* Effect.try({
        try: () => new URL(configured),
        catch: setupError,
      });
      const configuredName = configuredUrl.pathname.slice(1);
      const name = runDatabaseName(configuredName, Date.now());
      yield* withAdminPool(configuredUrl, async (admin) => {
        await dropLeftoverRunDatabases(admin, configuredName);
        await admin.query(`create database "${name}"`);
      });
      const testUrl = new URL(configuredUrl.toString());
      testUrl.pathname = `/${name}`;
      yield* Effect.acquireRelease(
        Effect.tryPromise({
          try: async () => {
            const pool = createPool(testUrl.toString());
            const connection = await pool
              .connect()
              .catch(async (error: unknown) => {
                await pool.end();
                throw error;
              });
            // A dropped connection only lets another run drop this database
            // early, and the tests still using it then fail on their own.
            connection.on('error', () => undefined);
            return { pool, connection };
          },
          catch: setupError,
        }),
        ({ pool, connection }) =>
          Effect.promise(async () => {
            connection.release();
            await pool.end();
          }).pipe(
            Effect.andThen(
              withAdminPool(configuredUrl, (admin) =>
                admin.query(`drop database "${name}" with (force)`),
              ),
            ),
            Effect.orDie,
          ),
      ).pipe(Scope.provide(runScope));
      return name;
    }),
  ),
);

/**
 * Drops this run's database, if it made one. The preload in
 * `test-database-teardown.ts` calls it once every test file has finished.
 */
export const dropThisRunDatabase: Effect.Effect<void> = Scope.close(
  runScope,
  Exit.void,
);

/**
 * The scoped acquisition behind `openTestDatabase`, exported so its failure
 * cleanup can be tested without opening a real connection.
 */
export const acquireTestDatabase = <Pool>(
  configured: string,
  dependencies: TestDatabaseDependencies<Pool>,
): Effect.Effect<TestDatabase<Pool>, TestDatabaseSetupError, Scope.Scope> =>
  Effect.gen(function* () {
    const configuredUrl = yield* Effect.try({
      try: () => new URL(configured),
      catch: setupError,
    });
    const name = yield* dependencies.runDatabase;

    const testUrl = new URL(configuredUrl.toString());
    testUrl.pathname = `/${name}`;
    const url = testUrl.toString();
    const pool = yield* Effect.acquireRelease(
      Effect.try({
        try: () => dependencies.createPool(url),
        catch: setupError,
      }),
      (acquiredPool) =>
        Effect.tryPromise({
          try: () => dependencies.closePool(acquiredPool),
          catch: setupError,
        }).pipe(Effect.orDie),
    );
    yield* dependencies.migrateDatabase(pool).pipe(Effect.mapError(setupError));
    return { pool, url };
  });

/**
 * A pool on this run's migrated test database, and the database's URL for
 * clients that open their own connections.
 */
export const openTestDatabase = (
  migrateDatabase: TestDatabaseDependencies<TestPool>['migrateDatabase'],
): Effect.Effect<TestDatabase<TestPool>, TestDatabaseSetupError, Scope.Scope> =>
  configuredDatabaseUrl().pipe(
    Effect.flatMap((configured) =>
      acquireTestDatabase(configured, {
        createPool,
        runDatabase: thisRunDatabase,
        migrateDatabase,
        closePool: (pool) => pool.end(),
      }),
    ),
  );

class Rollback extends Data.TaggedError('Rollback')<{
  readonly outcome: Exit.Exit<unknown, unknown>;
}> {}

/**
 * Runs the body in a transaction and undoes it, so tests are independent of
 * each other and of the order they run in. The rollback is spelled as a
 * deliberate failure because that is how a transaction is undone in Effect; the
 * sentinel is caught again immediately.
 *
 * The body's own outcome is captured as an `Exit` before the sentinel is
 * raised, so what the transaction fails with is only ever the sentinel and a
 * body that failed still reports its own failure rather than the rollback. It
 * travels untyped because a tagged error cannot carry the caller's type
 * parameters; the signature restores them once, here.
 */
export const rolledBack = <A, E, R>(
  body: Effect.Effect<A, E, R>,
): Effect.Effect<A, E | SqlError, R | SqlClient.SqlClient> =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const outcome = yield* sql
      .withTransaction(
        Effect.exit(body).pipe(
          Effect.flatMap((exit) => new Rollback({ outcome: exit })),
        ),
      )
      .pipe(
        Effect.catchTag('Rollback', (rollback) =>
          Effect.succeed(rollback.outcome),
        ),
      );
    return yield* outcome as Exit.Exit<A, E>;
  });
