import { expect, it } from 'bun:test';

import { asParagraphLines } from './journal-paragraph.ts';

const longRun = 20_000;
const enoughMs = 1000;

it('reads a long line of underline characters quickly', () => {
  const line = `|${'-'.repeat(longRun)}${' '.repeat(longRun)}x`;
  const started = performance.now();
  expect(asParagraphLines(line)).toBe(line);
  expect(performance.now() - started).toBeLessThan(enoughMs);
});
