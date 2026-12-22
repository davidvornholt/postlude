import { expect, it } from 'bun:test';
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { createPool } from '@postlude/db/connections';
import { Effect } from 'effect';
import {
  acquireTestDatabase,
  configuredDatabaseUrl,
  dropLeftoverRunDatabases,
  leftoverRunDatabases,
  runDatabaseName,
} from './test-database.ts';
import { TestDatabaseSetupError } from './test-database-errors.ts';

it('closes an acquired test pool when migration fails', async () => {
  type FakePool = { readonly connectionString: string };
  const closed: Array<string> = [];

  const error = await Effect.runPromise(
    Effect.scoped(
      acquireTestDatabase('postgres://localhost/postlude', {
        createPool: (connectionString): FakePool => ({ connectionString }),
        runDatabase: Effect.succeed('postlude_test_1_ab'),
        migrateDatabase: () => Effect.fail(new Error('migration failed')),
        closePool: (pool) => {
          closed.push(pool.connectionString);
          return Promise.resolve();
        },
      }),
    ).pipe(Effect.flip),
  );

  expect(error).toBeInstanceOf(TestDatabaseSetupError);
  expect(closed).toEqual(['postgres://localhost/postlude_test_1_ab']);
});

const runDatabaseNameAt1000 = /^postlude_dev_test_1000_[0-9a-f]{8}$/u;

it('gives every run a database name of its own', () => {
  const first = runDatabaseName('postlude_dev', 1000);
  const second = runDatabaseName('postlude_dev', 1000);

  expect(first).toMatch(runDatabaseNameAt1000);
  expect(second).not.toBe(first);
});

it('leaves recent runs and databases that are not run databases alone', () => {
  const now = Date.UTC(2026, 11, 22, 12);
  const hourAgo = now - 60 * 60 * 1000;
  const minuteAgo = now - 60 * 1000;

  expect(
    leftoverRunDatabases(
      'postlude_dev',
      [
        `postlude_dev_test_${hourAgo}_0123abcd`,
        `postlude_dev_test_${minuteAgo}_0123abcd`,
        'postlude_dev_test',
        'postlude_dev',
        `postlude_dev_test_${hourAgo}_not-hex`,
        `postlude_other_test_${hourAgo}_0123abcd`,
        'postlude_migration_0123abcd',
      ],
      now,
    ),
  ).toEqual([`postlude_dev_test_${hourAgo}_0123abcd`]);
});

it('drops a leftover run database unless someone is still connected to it', async () => {
  const configured = await Effect.runPromise(configuredDatabaseUrl());
  const configuredName = new URL(configured).pathname.slice(1);
  const longAgo = Date.now() - 24 * 60 * 60 * 1000;
  const abandoned = runDatabaseName(configuredName, longAgo);
  const inUse = runDatabaseName(configuredName, longAgo);
  const urlOf = (name: string) => {
    const url = new URL(configured);
    url.pathname = `/${name}`;
    return url.toString();
  };
  const existing = async (): Promise<ReadonlyArray<string>> =>
    (
      await admin.query<{ readonly datname: string }>(
        'select datname from pg_database where datname = any($1)',
        [[abandoned, inUse]],
      )
    ).rows.map((row) => row.datname);

  const admin = createPool(configured);
  const user = createPool(urlOf(inUse));
  try {
    await admin.query(`create database "${abandoned}"`);
    await admin.query(`create database "${inUse}"`);
    const connection = await user.connect();
    try {
      await dropLeftoverRunDatabases(admin, configuredName);
      expect(await existing()).toEqual([inUse]);
    } finally {
      connection.release();
    }
  } finally {
    await user.end();
    await Promise.all(
      [abandoned, inUse].map((name) =>
        admin.query(`drop database if exists "${name}" with (force)`),
      ),
    );
    await admin.end();
  }
}, 15_000);

// Playwright loads the browser database setup under Node, where `Bun` is not
// defined. Without DATABASE_URL the lookup falls back to the generated dev env
// file; it may find a URL or report the setup error, but it must not crash.
it('reads the generated dev env fallback under Node', () => {
  const { DATABASE_URL: _configured, ...environment } = process.env;
  const moduleUrl = new URL('test-database.ts', import.meta.url).href;
  const probe = spawnSync(
    'node',
    [
      '--input-type=module',
      '-e',
      `const { configuredDatabaseUrl } = await import(${JSON.stringify(moduleUrl)});
const { Effect } = await import('effect');
process.stdout.write(Effect.runSync(Effect.result(configuredDatabaseUrl()))._tag);`,
    ],
    {
      cwd: new URL('../../..', import.meta.url).pathname,
      encoding: 'utf8',
      env: environment,
    },
  );

  expect(probe.stderr).toBe('');
  expect(['Failure', 'Success']).toContain(probe.stdout);
});
