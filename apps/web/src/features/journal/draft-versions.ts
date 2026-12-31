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

const insideWord = /^[\p{L}\p{N}]/u;

/** Whether `longer` is `text`, or `text` with more written after it. */
const goesOnFrom = (longer: string, text: string): boolean =>
  longer.startsWith(text) &&
  (text === '' || !insideWord.test(longer.slice(text.length)));

/**
 * The page's blocks that the newer text doesn't hold, each repeat counted. A
 * block the newer text only wrote on in is held by it.
 */
const blocksOnlyIn = (page: string, newer: string): string => {
  // A blank line inside a code block separates nothing.
  if (codeFence.test(page) || codeFence.test(newer)) {
    return page;
  }
  const held = newer.split(blockGap);
  return page
    .split(blockGap)
    .filter((block) => {
      const position = held.findIndex((other) => goesOnFrom(other, block));
      if (position === -1) {
        return true;
      }
      held.splice(position, 1);
      return false;
    })
    .join('\n\n');
};

/**
 * The newer text, followed by what only the page has. When one of them just
 * goes on from the other, the longer one already is both.
 */
const bothProse = (page: string, newer: string): string => {
  if (goesOnFrom(page, newer)) {
    return page;
  }
  if (goesOnFrom(newer, page)) {
    return newer;
  }
  const added = blocksOnlyIn(page, newer);
  return added === '' ? newer : `${newer}\n\n${added}`;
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

/** The draft with the writer's choice for each differing part, on the newer revision. */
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
