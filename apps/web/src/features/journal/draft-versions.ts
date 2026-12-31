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

/**
 * The newer text, followed by the page's blocks that it doesn't hold, each
 * repeat counted. Of a block that only one version wrote on in, the longer
 * form is kept in the newer text's place.
 */
const joinedBlocks = (page: string, newer: string): string => {
  const joined = newer.split(blockGap);
  const unmatched = new Set(joined.keys());
  const match = (fits: (block: string) => boolean): number | undefined => {
    const position = [...unmatched].find((index) => fits(joined[index]));
    if (position !== undefined) {
      unmatched.delete(position);
    }
    return position;
  };
  const added = page
    .split(blockGap)
    .filter((block) => match((other) => other === block) === undefined)
    .filter((block) => {
      const position = match(
        (other) => goesOnFrom(other, block) || goesOnFrom(block, other),
      );
      if (position === undefined) {
        return true;
      }
      if (block.length > joined[position].length) {
        joined[position] = block;
      }
      return false;
    });
  return [...joined, ...added].filter((block) => block !== '').join('\n\n');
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
    : joinedBlocks(page, newer);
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
