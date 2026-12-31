/**
 * A day's text in two versions: what this page holds unsaved, and the newer
 * text the server holds. The writer chooses for each part that differs, and
 * keeping both is always possible, so nothing has to be given up to go on.
 */

import { sameScriptureLine } from './autosave.ts';
import type { EntryDraft } from './schemas/entry.ts';
import { storableText } from './storable-text.ts';

export type DraftPart =
  | 'journalMarkdown'
  | 'scriptureMarkdown'
  | 'scriptureReference';

export type KeptVersion = 'both' | 'newer' | 'page';

const draftParts: ReadonlyArray<DraftPart> = [
  'scriptureReference',
  'scriptureMarkdown',
  'journalMarkdown',
];

export const differingParts = (
  page: EntryDraft,
  newer: EntryDraft,
): ReadonlyArray<DraftPart> =>
  draftParts.filter((part) =>
    part === 'scriptureReference'
      ? !sameScriptureLine(page[part], newer[part])
      : storableText(page[part]) !== storableText(newer[part]),
  );

const blockGap = /\n{2,}/u;
const codeFence = /^\s*(?:```|~~~)/mu;

const sentenceEnd = /[.!?…]["'”’»“‘)\]*_]*$/u;

/**
 * Whether `longer` holds all of `text` and only goes on after it. Text that
 * breaks off mid-sentence may mean something else once more follows, as "I
 * can" does in "I can't", so it only counts when its line ends there.
 */
const goesOnFrom = (longer: string, text: string): boolean => {
  if (text === '' || !longer.startsWith(text)) {
    return false;
  }
  const rest = longer.slice(text.length);
  return (
    rest === '' ||
    rest.startsWith('\n') ||
    (sentenceEnd.test(text) && rest.startsWith(' '))
  );
};

/** How much text two blocks share when they are one block, written on in one version at most. */
const sharedLength = (a: string, b: string): number =>
  a === b || goesOnFrom(a, b) || goesOnFrom(b, a)
    ? Math.min(a.length, b.length)
    : 0;

/** At [i][j], the most text the page from block i on and the newer text from block j on can share. */
const mostShared = (
  page: ReadonlyArray<string>,
  newer: ReadonlyArray<string>,
): ReadonlyArray<ReadonlyArray<number>> => {
  const most = Array.from({ length: page.length + 1 }, () =>
    new Array<number>(newer.length + 1).fill(0),
  );
  for (let i = page.length - 1; i >= 0; i -= 1) {
    for (let j = newer.length - 1; j >= 0; j -= 1) {
      const shared = sharedLength(page[i], newer[j]);
      most[i][j] = Math.max(
        most[i + 1][j],
        most[i][j + 1],
        shared === 0 ? 0 : shared + most[i + 1][j + 1],
      );
    }
  }
  return most;
};

/**
 * Every block of both versions, each version in its own order, so an answer
 * stays under its question. What both share stands once. Between that comes
 * first what only the newer text has, then what only the page has. The blocks
 * to share are chosen so that the most text is shared.
 */
const joinedBlocks = (
  page: ReadonlyArray<string>,
  newer: ReadonlyArray<string>,
): ReadonlyArray<string> => {
  const most = mostShared(page, newer);
  const joined: Array<string> = [];
  let i = 0;
  let j = 0;
  while (i < page.length && j < newer.length) {
    const shared = sharedLength(page[i], newer[j]);
    if (shared > 0 && most[i][j] === shared + most[i + 1][j + 1]) {
      joined.push(page[i].length > newer[j].length ? page[i] : newer[j]);
      i += 1;
      j += 1;
    } else if (most[i][j] === most[i][j + 1]) {
      joined.push(newer[j]);
      j += 1;
    } else {
      joined.push(page[i]);
      i += 1;
    }
  }
  return [...joined, ...newer.slice(j), ...page.slice(i)];
};

const bothProse = (page: string, newer: string): string => {
  if (newer === '' || goesOnFrom(page, newer)) {
    return page;
  }
  if (page === '' || goesOnFrom(newer, page)) {
    return newer;
  }
  // A blank line inside a code block separates nothing.
  return codeFence.test(page) || codeFence.test(newer)
    ? `${newer}\n\n${page}`
    : joinedBlocks(page.split(blockGap), newer.split(blockGap)).join('\n\n');
};

/** The morning's line holds one passage or topic, so two are kept as a topic. */
const bothLines = (page: string, newer: string): string =>
  [newer, page].filter((line) => line.trim() !== '').join('; ');

const keptPart = (
  part: DraftPart,
  kept: KeptVersion,
  page: string,
  newer: string,
): string => {
  if (kept === 'page') {
    return page;
  }
  if (kept === 'newer') {
    return newer;
  }
  return part === 'scriptureReference'
    ? bothLines(page, newer)
    : bothProse(page, newer);
};

export const keepVersions = (
  page: EntryDraft,
  newer: EntryDraft,
  choices: Readonly<Partial<Record<DraftPart, KeptVersion>>>,
): EntryDraft => ({
  ...newer,
  ...Object.fromEntries(
    differingParts(page, newer).map((part) => [
      part,
      keptPart(part, choices[part] ?? 'both', page[part], newer[part]),
    ]),
  ),
});
