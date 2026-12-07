import { expect, it } from 'bun:test';
import { migrateGeneratedThrough } from '@postlude/db/migrate';
import { Effect } from 'effect';
import { reportTextVersion } from '../day-report-reader.ts';
import { withTemporaryDatabase } from '../testing/temporary-database.ts';
import { migrateJournalDatabase } from './journal-migration.ts';
import { reportTextBatchSize } from './report-text-migration.ts';

const databaseUpgradeTimeout = 30_000;
const beforeVersions = '0016_day_brief';
const at = (clock: string) => `2026-10-29T${clock}:00+01:00`;
const reportOf = (label: string) => ({
  version: 1,
  blocks: [
    { kind: 'paragraph', text: ['A day of work.'] },
    {
      kind: 'timeline',
      heading: 'Timeline',
      groups: [
        {
          title: 'Day',
          rows: [
            {
              label: 'Moments',
              marks: [{ kind: 'moment', at: at('09:30'), label }],
            },
          ],
        },
      ],
    },
  ],
});

// Reports stored before the text took the timeline's names. More of them than
// one batch holds, so the migration has to come back for the rest.
const days = Array.from({ length: reportTextBatchSize + 2 }, (_, index) =>
  new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10),
);

it(
  "writes every stored report's text again with what its timeline names, once",
  async () => {
    await withTemporaryDatabase(async (upgrade) => {
      await Effect.runPromise(migrateGeneratedThrough(upgrade, beforeVersions));
      await upgrade.query(
        `insert into agent_area (
          entry_date, day_metrics, metrics_version, report_document,
          report_text, report_model, report_generated_at
        )
        select day::date, '{}'::jsonb, 9,
          jsonb_build_object('version', 1, 'blocks', $1::jsonb -> 'blocks'),
          'A day of work. Timeline', 'wrap-model', now()
        from unnest($2::text[]) as day`,
        [JSON.stringify(reportOf('Decided on Opus')), days],
      );
      await Effect.runPromise(migrateJournalDatabase(upgrade));

      const rows = await upgrade.query<{
        readonly text: string;
        readonly version: number;
        readonly found: boolean;
      }>(`
        select distinct report_text as text, report_text_version as version,
          report_search_vector @@ to_tsquery('simple', 'opus') as found
        from agent_area
      `);
      expect(rows.rows).toEqual([
        {
          text: 'A day of work. Timeline Moments Decided on Opus',
          version: reportTextVersion,
          found: true,
        },
      ]);

      // A text already at this version is not written again.
      await upgrade.query(
        `update agent_area set report_text = 'Kept as it is'`,
      );
      await Effect.runPromise(migrateJournalDatabase(upgrade));
      const kept = await upgrade.query<{ readonly text: string }>(
        'select distinct report_text as text from agent_area',
      );
      expect(kept.rows).toEqual([{ text: 'Kept as it is' }]);
    });
  },
  databaseUpgradeTimeout,
);
