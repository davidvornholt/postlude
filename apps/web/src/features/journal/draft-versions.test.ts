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
  expect(bothEvenings('Shared.', 'Shared. More.')).toBe('Shared. More.');
  expect(bothEvenings('Shared. More.', 'Shared.')).toBe('Shared. More.');
  expect(bothEvenings('- a', '- a\n- b')).toBe('- a\n- b');
  expect(bothEvenings('Only here', '')).toBe('Only here');
  expect(bothEvenings('', 'Only there')).toBe('Only there');
});

it('does not repeat a paragraph that only one version wrote on in', () => {
  expect(bothEvenings('Shared.\n\nDesk.', 'Shared. Phone.')).toBe(
    'Shared. Phone.\n\nDesk.',
  );
  expect(bothEvenings('Shared. Desk.\n\nEnd.', 'Shared.\n\nPhone.')).toBe(
    'Shared. Desk.\n\nPhone.\n\nEnd.',
  );
});

it('keeps each answer under its question', () => {
  const answers = (anna: string, ben: string) =>
    `### Did I call Anna?\n\n${anna}\n\n### Did I call Ben?\n\n${ben}`;
  expect(bothEvenings(answers('Yes.', 'No.'), answers('No.', 'Yes.'))).toBe(
    answers('No.\n\nYes.', 'Yes.\n\nNo.'),
  );
});

it('keeps the same sentence under each heading it was written under', () => {
  const spoke = 'We spoke for an hour.';
  expect(
    bothEvenings(`# Anna\n\n${spoke}\n\n# Ben`, `# Anna\n\n# Ben\n\n${spoke}`),
  ).toBe(`# Anna\n\n${spoke}\n\n# Ben\n\n${spoke}`);
  expect(
    bothEvenings(
      `# Anna\n\n## Call\n\n${spoke}`,
      `# Ben\n\n## Call\n\n${spoke}`,
    ),
  ).toBe(`# Ben\n\n## Call\n\n${spoke}\n\n# Anna\n\n## Call\n\n${spoke}`);
  // Without a heading the words before it can be what it belongs to.
  expect(bothEvenings(`Anna:\n\n${spoke}`, `Ben:\n\n${spoke}`)).toBe(
    `Ben:\n\n${spoke}\n\nAnna:\n\n${spoke}`,
  );
});

it('keeps a statement that only begins like another one', () => {
  for (const [mine, theirs] of [
    ['I can', 'I can’t'],
    ['I can', 'I can not'],
    ['I paid 10', 'I paid 10.50'],
    ['I paid 10.', 'I paid 10.50'],
    ['Ja', 'Jakob kam.'],
  ]) {
    expect(bothEvenings(mine, theirs)).toBe(`${theirs}\n\n${mine}`);
    expect(bothEvenings(theirs, mine)).toBe(`${mine}\n\n${theirs}`);
  }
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
