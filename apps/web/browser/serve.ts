// biome-ignore-all lint/style/useNamingConvention: Bun.serve names routes by HTTP method, and the server's settings are environment variables.
// biome-ignore-all lint/nursery/noComponentHookFactories: Bun.serve's upper-case route methods are request handlers, not React components.

import { serveOnFreshDatabase } from '@davidvornholt/browser-testing/fresh-database';
import { createPool, pgClientLayer } from '@postlude/db/connections';
import { Effect, Layer, ManagedRuntime } from 'effect';
import { exportDownloadResponse } from '../src/features/journal/services/download-response.ts';
import { EntryRepository } from '../src/features/journal/services/entry-repository.ts';
import { migrateJournalDatabase } from '../src/features/journal/services/journal-migration.ts';
import type { ApplicationStyleSheetHrefs } from '../src/shared/ui/application-style-sheets.ts';
import {
  appOrigin,
  appPort,
  authSecret,
  controlPort,
  journalTimeZone,
} from './addresses.ts';
import {
  allowedAccountId,
  endSession,
  type SeedDay,
  seedAgentArea,
  seedDays,
  seedOwner,
  startSession,
} from './seed.ts';

// The production build on a fresh database, beside the suite's control
// server, which starts sessions and seeds days for each journey. Every value
// below is public and works only on this machine.

const startControlServer = (databaseUrl: string) => {
  const runtime = ManagedRuntime.make(
    Layer.provideMerge(EntryRepository.layer, pgClientLayer(databaseUrl)),
  );
  Bun.serve({
    hostname: '127.0.0.1',
    port: controlPort,
    routes: {
      '/sessions': {
        POST: async () => Response.json(await runtime.runPromise(startSession)),
      },
      '/sessions/:token': {
        DELETE: async (request) => {
          await runtime.runPromise(endSession(request.params.token));
          return Response.json({});
        },
      },
      '/agent-area': {
        POST: async (request) => {
          await runtime.runPromise(
            seedAgentArea((await request.json()) as SeedDay),
          );
          return Response.json({});
        },
      },
      '/days': {
        POST: async (request) => {
          const days = (await request.json()) as ReadonlyArray<SeedDay>;
          await runtime.runPromise(seedDays(days));
          return Response.json({});
        },
      },
      // The page an export answers with when the journal cannot be read,
      // built by the app's own code from a journal stream that fails at once,
      // since the running app's database cannot be made to fail on demand.
      '/export-unavailable': {
        POST: async (request) => {
          const { styleSheetHrefs } = (await request.json()) as {
            readonly styleSheetHrefs: ApplicationStyleSheetHrefs;
          };
          return exportDownloadResponse({
            body: new ReadableStream<Uint8Array>({
              start: (controller) =>
                controller.error(new Error('The journal could not be read.')),
            }),
            fileName: () => 'postlude-unavailable.zip',
            signal: new AbortController().signal,
            styleSheetHrefs,
          });
        },
      },
    },
    fetch: () => new Response('Not found.', { status: 404 }),
  });
};

await serveOnFreshDatabase({
  databasePrefix: 'postlude_browser',
  prepare: async (databaseUrl) => {
    const pool = createPool(databaseUrl);
    try {
      await Effect.runPromise(migrateJournalDatabase(pool));
    } finally {
      await pool.end();
    }
    await Effect.runPromise(
      seedOwner.pipe(Effect.provide(pgClientLayer(databaseUrl))),
    );
    startControlServer(databaseUrl);
  },
  command: ['bun', 'run', 'start'],
  environment: {
    PORT: String(appPort),
    BETTER_AUTH_URL: appOrigin,
    BETTER_AUTH_SECRET: authSecret,
    GITHUB_CLIENT_ID: 'browser-journeys-client-id',
    GITHUB_CLIENT_SECRET: 'browser-journeys-client-secret',
    GITHUB_ALLOWED_ACCOUNT_ID: allowedAccountId,
    JOURNAL_TIME_ZONE: journalTimeZone,
    // The journeys run without image storage and without a note generator, so
    // the server must not take either from the developer's .env.local or
    // shell: it would upload to the development bucket and send made-up days
    // to the Claude API, at a cost. The app reads an empty value as unset.
    R2_ENDPOINT: '',
    R2_BUCKET: '',
    R2_ACCESS_KEY_ID: '',
    R2_SECRET_ACCESS_KEY: '',
    ANTHROPIC_API_KEY: '',
  },
});
