import type { createPool } from '@postlude/db/connections';
import { DatabaseMigrationError, migrateDatabase } from '@postlude/db/migrate';
import { Effect } from 'effect';

import { rewriteReportTexts } from './report-text-migration.ts';

/** Applies the generated migrations, then writes outdated report texts again. */
export const migrateJournalDatabase = (pool: ReturnType<typeof createPool>) =>
  migrateDatabase(pool).pipe(
    Effect.andThen(
      Effect.tryPromise({
        try: () => rewriteReportTexts(pool),
        catch: (cause) =>
          new DatabaseMigrationError({
            message: 'Writing the stored report texts again failed.',
            cause,
          }),
      }),
    ),
  );
