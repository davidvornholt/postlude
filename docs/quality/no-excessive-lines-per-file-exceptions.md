# Files exempt from the 400-line limit

Each file here has an `overrides` entry in the root `biome.jsonc`. Remove the entry when its reason stops holding.

## `apps/web/src/features/journal/services/entry-repository.test.ts`

The repository's tests run against a real Postgres. `entry-repository-test-support.ts` owns the migrated pool, Effect layer, transaction isolation, and rollback. The test file holds the repository's read, save, archive, and snapshot contracts in the order the service declares them.

Splitting the file by query would make the service's database contract harder to audit without removing setup or production complexity. The concurrency cases already live separately because they need simultaneous writes rather than the ordinary rolled-back harness. This file stays as the broad test boundary for the remaining methods.
