import { expect, it } from 'bun:test';
import { getSchema, type JSONContent } from '@tiptap/core';
import { Arbitrary, Effect, Schema } from 'effect';

import {
  journalMarkdownExtensions,
  parseJournalMarkdown,
  serializeJournalMarkdown,
} from './journal-markdown.ts';

// Every save writes the editor's document as Markdown and the next visit reads
// it back, so a block that reads differently from how it was written loses its
// place, its formatting or its words for good. This builds nested documents
// from every block the editor has, because each past loss needed a combination
// that no hand-picked document held.

const alpha = { type: 'text', text: 'alpha' };
const paragraph = { type: 'paragraph', content: [alpha] };
const rowOf = (cell: string): JSONContent => ({
  type: 'tableRow',
  content: [{ type: cell, content: [paragraph] }],
});

const leaves = {
  paragraph,
  bold: {
    type: 'paragraph',
    content: [{ ...alpha, marks: [{ type: 'bold' }] }],
  },
  lineBreak: {
    type: 'paragraph',
    content: [alpha, { type: 'hardBreak' }, { type: 'text', text: 'omega' }],
  },
  heading: { type: 'heading', attrs: { level: 2 }, content: [alpha] },
  rule: { type: 'horizontalRule' },
  code: { type: 'codeBlock', content: [{ type: 'text', text: 'a\n\n  b' }] },
  image: { type: 'image', attrs: { src: '/api/images/alpha', alt: 'omega' } },
  table: {
    type: 'table',
    content: [rowOf('tableHeader'), rowOf('tableCell')],
  },
} satisfies Record<string, JSONContent>;

const Leaf = Schema.Literals([
  'paragraph',
  'bold',
  'lineBreak',
  'heading',
  'rule',
  'code',
  'image',
  'table',
]);
const Container = Schema.Literals([
  'blockquote',
  'bulletList',
  'orderedList',
  'openTaskList',
  'doneTaskList',
]);

type Outline =
  | typeof Leaf.Type
  | {
      readonly type: typeof Container.Type;
      readonly parts: ReadonlyArray<ReadonlyArray<Outline>>;
    };

const Outline: Schema.Codec<Outline> = Schema.Union([
  Leaf,
  Schema.Struct({
    type: Container,
    parts: Schema.Array(
      Schema.Array(Schema.suspend(() => Outline)).check(Schema.isMaxLength(3)),
    ).check(Schema.isMinLength(1), Schema.isMaxLength(3)),
  }),
]);

const listOf = (
  type: string,
  item: JSONContent,
  parts: ReadonlyArray<ReadonlyArray<Outline>>,
): JSONContent => ({
  type,
  content: parts.map((blocks) => ({
    ...item,
    content: [paragraph, ...blocksOf(blocks)],
  })),
});

const blockOf = (outline: Outline): JSONContent => {
  if (typeof outline === 'string') {
    return leaves[outline];
  }
  const { parts, type } = outline;
  switch (type) {
    case 'blockquote':
      return { type, content: [paragraph, ...blocksOf(parts.flat())] };
    case 'openTaskList':
    case 'doneTaskList':
      return listOf(
        'taskList',
        { type: 'taskItem', attrs: { checked: type === 'doneTaskList' } },
        parts,
      );
    default:
      return listOf(type, { type: 'listItem' }, parts);
  }
};

// Markdown reads two lists of one kind in a row as one list.
const blocksOf = (outlines: ReadonlyArray<Outline>): Array<JSONContent> =>
  outlines
    .map(blockOf)
    .filter(
      ({ type }, index, blocks) =>
        type?.endsWith('List') !== true || blocks[index - 1]?.type !== type,
    );

const schema = getSchema(journalMarkdownExtensions());

it('reads every document back as it was written', async () => {
  const result = await Effect.runPromise(
    Arbitrary.checkEffect(
      Arbitrary.schema(Schema.Array(Outline)),
      (outlines) => {
        const written = schema.nodeFromJSON({
          type: 'doc',
          content: [paragraph, ...blocksOf(outlines)],
        });
        const markdown = serializeJournalMarkdown(written.toJSON());
        const read = schema.nodeFromJSON(parseJournalMarkdown(markdown));
        return read.eq(written)
          ? Effect.succeed(true)
          : Effect.fail(`${written} became ${read} through:\n${markdown}`);
      },
      { runs: 1000, seed: 'journal' },
    ),
  );

  expect(Arbitrary.formatCheckFailure(result)).toBeUndefined();
});
