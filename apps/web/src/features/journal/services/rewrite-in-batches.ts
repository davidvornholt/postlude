import type { createPool } from '@postlude/db/connections';

type MigrationPool = ReturnType<typeof createPool>;
type MigrationClient = Pick<MigrationPool, 'query'>;

export const rewriteBatchSize = 50;

const rewriteBatch = async <Row>(
  pool: MigrationPool,
  readRows: (client: MigrationClient) => Promise<ReadonlyArray<Row>>,
  writeRow: (client: MigrationClient, row: Row) => Promise<unknown>,
): Promise<number> => {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const rows = await readRows(client);
    const writeRows = async (index: number): Promise<void> => {
      const row = rows[index];
      if (row === undefined) {
        return;
      }
      await writeRow(client, row);
      await writeRows(index + 1);
    };
    await writeRows(0);
    await client.query('commit');
    return rows.length;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Writes stored rows again a batch at a time, so the migration never locks a
 * whole table at once. `readRows` locks at most `rewriteBatchSize` rows that
 * still have to be written, and `writeRow` writes one so that it isn't read
 * again.
 */
export const rewriteInBatches = async <Row>(
  pool: MigrationPool,
  readRows: (client: MigrationClient) => Promise<ReadonlyArray<Row>>,
  writeRow: (client: MigrationClient, row: Row) => Promise<unknown>,
): Promise<void> => {
  const count = await rewriteBatch(pool, readRows, writeRow);
  if (count === rewriteBatchSize) {
    await rewriteInBatches(pool, readRows, writeRow);
  }
};
