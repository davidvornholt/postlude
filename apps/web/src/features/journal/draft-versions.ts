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

type Blocks = ReadonlyArray<string>;

/**
 * Both runs of blocks, with what they begin with alike standing once. After
 * the first difference each version stays whole, the newer one first: a
 * paragraph that both hold further on may say something else in each.
 */
const joinedRuns = (page: Blocks, newer: Blocks): Blocks => {
  const begun: Array<string> = [];
  while (begun.length < page.length && begun.length < newer.length) {
    const mine = page[begun.length];
    const theirs = newer[begun.length];
    if (goesOnFrom(mine, theirs)) {
      begun.push(mine);
    } else if (goesOnFrom(theirs, mine)) {
      begun.push(theirs);
    } else {
      break;
    }
  }
  return [...begun, ...newer.slice(begun.length), ...page.slice(begun.length)];
};

const headingMark = /^#{1,6}(?=\s)/u;

const headingLevel = (block: string): number =>
  headingMark.exec(block)?.[0].length ?? Number.POSITIVE_INFINITY;

/** What stands before the first heading of a level, then each such heading with all under it. */
const sectionsAt = (level: number, blocks: Blocks): ReadonlyArray<Blocks> => {
  const starts = [...blocks.keys()].filter(
    (index) => headingLevel(blocks[index]) === level,
  );
  return [0, ...starts].map((start, index) =>
    blocks.slice(start, starts[index]),
  );
};

/** For sections i and j on, how many headings the page and the newer text can share in order. */
const sharedHeadings = (
  page: ReadonlyArray<Blocks>,
  newer: ReadonlyArray<Blocks>,
): ReadonlyArray<ReadonlyArray<number>> => {
  const most = Array.from({ length: page.length + 1 }, () =>
    new Array<number>(newer.length + 1).fill(0),
  );
  for (let i = page.length - 1; i >= 0; i -= 1) {
    for (let j = newer.length - 1; j >= 0; j -= 1) {
      most[i][j] =
        page[i][0] === newer[j][0]
          ? most[i + 1][j + 1] + 1
          : Math.max(most[i + 1][j], most[i][j + 1]);
    }
  }
  return most;
};

/**
 * Every block of both versions, each under the headings it was written
 * under. A section that both have is joined, any other is kept as it is.
 */
const joinedBlocks = (page: Blocks, newer: Blocks): Blocks => {
  const level = Math.min(...[...page, ...newer].map(headingLevel));
  if (level === Number.POSITIVE_INFINITY) {
    return joinedRuns(page, newer);
  }
  const [pageStart, ...pageSections] = sectionsAt(level, page);
  const [newerStart, ...newerSections] = sectionsAt(level, newer);
  const joined = [...joinedBlocks(pageStart, newerStart)];
  const most = sharedHeadings(pageSections, newerSections);
  let i = 0;
  let j = 0;
  while (i < pageSections.length && j < newerSections.length) {
    const [heading, ...mine] = pageSections[i];
    const [newerHeading, ...theirs] = newerSections[j];
    if (heading === newerHeading) {
      joined.push(heading, ...joinedBlocks(mine, theirs));
      i += 1;
      j += 1;
    } else if (most[i][j] === most[i][j + 1]) {
      joined.push(...newerSections[j]);
      j += 1;
    } else {
      joined.push(...pageSections[i]);
      i += 1;
    }
  }
  return [
    ...joined,
    ...newerSections.slice(j).flat(),
    ...pageSections.slice(i).flat(),
  ];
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
