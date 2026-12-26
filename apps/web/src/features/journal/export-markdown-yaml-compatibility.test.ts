import { describe, expect, it } from 'bun:test';
import { YAML as BunYaml } from 'bun';
import { parse as parseYaml } from 'yaml';

import { periodHeaderChunks } from './export-markdown.ts';

const frontMatterMarkerLength = 4;

const frontMatterOf = (document: string): string => {
  const closing = document.indexOf('\n---', frontMatterMarkerLength);
  return document.slice(frontMatterMarkerLength, closing);
};

const parsers = [
  ['yaml', parseYaml],
  ['Bun.YAML', BunYaml.parse],
] as const;

describe.each(parsers)('%s front matter compatibility', (_name, parse) => {
  it('keeps aggregate period bounds as strings and its day count as a number', () => {
    const parsed = parse(
      frontMatterOf(
        periodHeaderChunks('week', {
          key: '2026-W01',
          from: '2025-12-31',
          to: '2026-01-01',
          days: 2,
        }).join(''),
      ),
    );

    expect(parsed).toEqual({
      period: '2026-W01',
      from: '2025-12-31',
      to: '2026-01-01',
      days: 2,
    });
  });
});
