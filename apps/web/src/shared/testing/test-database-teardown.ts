/**
 * Preloaded into every `bun test` run of this app by `bunfig.toml`, because only
 * a preload's hooks run once after every test file rather than after one.
 */

// biome-ignore lint/nursery/noBunModules: This preload registers a hook with Bun's test runner.
import { afterAll } from 'bun:test';
import { Effect } from 'effect';
import { dropThisRunDatabase } from './test-database.ts';

afterAll(() => Effect.runPromise(dropThisRunDatabase));
