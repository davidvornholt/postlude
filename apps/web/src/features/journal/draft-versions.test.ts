import { expect, it } from 'bun:test';

import { differingParts, keepVersions } from './draft-versions.ts';
import type { EntryDraft } from './schemas/entry.ts';

const pageRevision = 1;
const newerRevision = 2;

const page = (fields: Partial<EntryDraft>): EntryDraft => ({
  date: '2026-12-31',
  journalMarkdown: '',
  scriptureMarkdown: '',
  scriptureReference: '',
  baseRevision: pageRevision,
  ...fields,
});
const newer = (fields: Partial<EntryDraft>): EntryDraft =>
  page({ baseRevision: newerRevision, ...fields });

const bothEvenings = (mine: string, theirs: string): string =>
  keepVersions(
    page({ journalMarkdown: mine }),
    newer({ journalMarkdown: theirs }),
    {},
  ).journalMarkdown;

it('keeps every word of both versions unless the writer chooses otherwise', () => {
  expect(
    bothEvenings(
      'Shared.\n\nFrom the desktop.',
      'Shared.\n\nFrom the phone.\n\nAnd more.',
    ),
  ).toBe('Shared.\n\nFrom the phone.\n\nAnd more.\n\nFrom the desktop.');
  // Said twice here and once there, so one of them is only here.
  expect(bothEvenings('Again.\n\nAgain.\n\nEnd.', 'Again.\n\nStop.')).toBe(
    'Again.\n\nStop.\n\nAgain.\n\nEnd.',
  );
});

it('takes the longer text when one version only goes on from the other', () => {
  expect(bothEvenings('Shared', 'Shared, and more')).toBe('Shared, and more');
  expect(bothEvenings('Shared, and more', 'Shared')).toBe('Shared, and more');
  expect(bothEvenings('Only here', '')).toBe('Only here');
  expect(bothEvenings('', 'Only there')).toBe('Only there');
});

it('does not repeat a paragraph the newer version wrote on in', () => {
  expect(bothEvenings('Shared.\n\nDesk.', 'Shared. Phone.')).toBe(
    'Shared. Phone.\n\nDesk.',
  );
  // A word that only begins like another one is a word of its own.
  expect(bothEvenings('Ja', 'Jakob kam.')).toBe('Jakob kam.\n\nJa');
});

it('never takes a code block apart', () => {
  const code = '```\na\n\nb\n```';
  expect(bothEvenings(code, 'a\n\nb\n```')).toBe(`a\n\nb\n\`\`\`\n\n${code}`);
});

it('keeps two passages as one line, and one written two ways as no difference', () => {
  const kept = keepVersions(
    page({ scriptureReference: 'Forgiveness' }),
    newer({ scriptureReference: 'Patience' }),
    {},
  );
  expect(kept.scriptureReference).toBe('Patience; Forgiveness');
  expect(
    differingParts(
      page({ scriptureReference: 'spr 12,5' }),
      newer({ scriptureReference: 'Sprüche 12,5' }),
    ),
  ).toEqual([]);
});

it('applies each part’s choice on the newer revision', () => {
  const kept = keepVersions(
    page({ journalMarkdown: 'Page', scriptureMarkdown: 'Page notes' }),
    newer({ journalMarkdown: 'Newer', scriptureMarkdown: 'Newer notes' }),
    { journalMarkdown: 'page', scriptureMarkdown: 'newer' },
  );
  expect(kept).toEqual(
    newer({ journalMarkdown: 'Page', scriptureMarkdown: 'Newer notes' }),
  );
});
