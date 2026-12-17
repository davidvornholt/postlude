import { Effect } from 'effect';
import type { SqlClient } from 'effect/sql';
import type { StoredSearchEvidence } from '../search-stored-evidence.ts';

/** Runs inside the same transaction as its entry update. */
export const replaceSearchEvidence = (
  sql: SqlClient.SqlClient,
  date: string,
  evidence: ReadonlyArray<StoredSearchEvidence>,
) =>
  Effect.gen(function* () {
    yield* sql`delete from entry_search_evidence where entry_date = ${date}::date`;
    yield* sql`
    insert into entry_search_evidence (entry_date, kind, token, position, excerpt, match_start, match_length, anchor_length)
    select ${date}::date, kind, token, position, excerpt, "matchStart", "matchLength", "anchorLength"
    from jsonb_to_recordset(${JSON.stringify(evidence)}::jsonb)
      as evidence(kind text, token text, position integer, excerpt text, "matchStart" integer, "matchLength" integer, "anchorLength" integer)
  `;
  });
