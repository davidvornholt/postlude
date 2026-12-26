import type { ExportEntry } from '../export-format.ts';

/** The records of an exported `entries.ndjson`, one JSON object per line. */
export const exportedEntriesOf = (ndjson: string): ReadonlyArray<ExportEntry> =>
  ndjson
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
