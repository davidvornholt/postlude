import { describe, expect, it } from 'bun:test';
import type { JSONContent } from '@tiptap/core';

import {
  journalMarkdownText,
  parseJournalMarkdown,
  serializeJournalMarkdown,
} from './journal-markdown.ts';

const saveSixTimes = (document: JSONContent): Array<JSONContent> =>
  Array.from({ length: 6 }).reduce<Array<JSONContent>>(
    (saves) => [
      ...saves,
      parseJournalMarkdown(serializeJournalMarkdown(saves.at(-1) ?? document)),
    ],
    [],
  );

const paragraph = (text: string): JSONContent =>
  text === ''
    ? { type: 'paragraph' }
    : { type: 'paragraph', content: [{ type: 'text', text }] };

const item = (...content: Array<JSONContent>): JSONContent => ({
  type: 'listItem',
  content,
});

const doc = (...content: Array<JSONContent>): JSONContent => ({
  type: 'doc',
  content,
});

const threeParagraphs = item(
  paragraph('first'),
  paragraph('alpha'),
  paragraph('omega'),
);

const numbered = (
  attrs: Record<string, unknown> | undefined,
  ...content: Array<JSONContent>
): JSONContent =>
  attrs === undefined
    ? { type: 'orderedList', content }
    : { type: 'orderedList', attrs, content };

describe('journal numbered lists', () => {
  it('keeps every paragraph of a numbered item and its indentation through repeated saves', () => {
    const markdown = '1. first\n\n   alpha\n\n   omega';
    const document = parseJournalMarkdown(markdown);

    expect(document).toEqual(doc(numbered(undefined, threeParagraphs)));
    for (const save of saveSixTimes(document)) {
      expect(save).toEqual(document);
      expect(serializeJournalMarkdown(save)).toBe(markdown);
    }
  });

  it('keeps every paragraph through repeated saves however the item is numbered or nested', () => {
    for (const document of [
      doc(numbered({ start: 9 }, item(paragraph('nine')), threeParagraphs)),
      doc(numbered({ start: 99 }, threeParagraphs)),
      doc(numbered({ type: 'a' }, threeParagraphs)),
      doc(
        numbered(
          undefined,
          item(paragraph('parent'), numbered(undefined, threeParagraphs)),
        ),
      ),
      doc({
        type: 'bulletList',
        content: [
          item(paragraph('parent'), numbered(undefined, threeParagraphs)),
        ],
      }),
      doc({
        type: 'bulletList',
        content: [
          item(
            paragraph('parent'),
            numbered(
              undefined,
              item(paragraph(''), paragraph('alpha'), paragraph('omega')),
            ),
          ),
        ],
      }),
    ]) {
      const saves = saveSixTimes(document);

      expect(saves).toEqual(saves.map(() => saves[0] ?? {}));
      expect(
        journalMarkdownText(serializeJournalMarkdown(saves.at(-1) ?? {})),
      ).toContain('omega');
    }
  });

  it('keeps a rule in a numbered item a rule through repeated saves', () => {
    const rule = { type: 'horizontalRule' };
    for (const document of [
      doc(
        numbered(undefined, item(paragraph('hello'), rule, paragraph('after'))),
      ),
      doc(
        numbered(
          undefined,
          item(paragraph('hello'), {
            type: 'bulletList',
            content: [item(paragraph('alpha'), paragraph('after'), rule)],
          }),
        ),
      ),
    ]) {
      for (const save of saveSixTimes(document)) {
        expect(save).toEqual(document);
      }
    }
  });

  it('moves back a paragraph that earlier saves already indented', () => {
    const indented = '1. first\n\n   alpha\n\n     omega';
    const saves = saveSixTimes(parseJournalMarkdown(indented)).map(
      serializeJournalMarkdown,
    );

    expect(saves).toEqual(saves.map(() => '1. first\n\n   alpha\n\n   omega'));
  });

  it('keeps a numbered list inside a bullet of a numbered item', () => {
    const markdown = '1. day\n   - walk\n     1. lake\n   \n   2. home';

    expect(journalMarkdownText(markdown)).toBe('day\nwalk\nlake\nhome');
    expect(serializeJournalMarkdown(parseJournalMarkdown(markdown))).toBe(
      markdown,
    );
  });

  it('reads items pasted with a wider indent as neighbours', () => {
    const nested = numbered(
      undefined,
      item(paragraph('b')),
      item(paragraph('c')),
    );

    expect(parseJournalMarkdown('1. a\n    1. b\n    2. c')).toEqual(
      doc(numbered(undefined, item(paragraph('a'), nested))),
    );
  });

  it('gives an item with no text yet a paragraph to write in', () => {
    expect(parseJournalMarkdown('1. a\n2. ')).toEqual(
      doc(numbered(undefined, item(paragraph('a')), item(paragraph('')))),
    );
  });
});

it('keeps the text after an empty line and the blocks below it in the item', () => {
  const more = { type: 'bulletList', content: [item(paragraph('more'))] };
  const lineBreak = { type: 'hardBreak' };
  const withEmptyLine = item(
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'first' },
        lineBreak,
        lineBreak,
        { type: 'text', text: 'second' },
      ],
    },
    more,
  );
  // Markdown reads an empty line as the end of a paragraph.
  const reopened = item(paragraph('first'), paragraph('second'), more);
  for (const attrs of [undefined, { start: 99 }, { start: 8, type: 'i' }]) {
    const documentOf = (first: JSONContent): JSONContent =>
      doc(numbered(attrs, first, item(paragraph('next'))));
    for (const save of saveSixTimes(documentOf(withEmptyLine))) {
      expect(save).toEqual(documentOf(reopened));
    }
  }
});

describe('numbered lists that were pasted or saved before', () => {
  it('keeps a list saved without a blank line above it out of the block above', () => {
    const blocksAbove: ReadonlyArray<[string, JSONContent]> = [
      ['> walk', { type: 'blockquote', content: [paragraph('walk')] }],
      ['- walk', { type: 'bulletList', content: [item(paragraph('walk'))] }],
    ];
    for (const [above, block] of blocksAbove) {
      expect(
        parseJournalMarkdown(`1. day\n   ${above}\n   1. home\n   2. sleep`),
      ).toEqual(
        doc(
          numbered(
            undefined,
            item(
              paragraph('day'),
              block,
              numbered(
                undefined,
                item(paragraph('home')),
                item(paragraph('sleep')),
              ),
            ),
          ),
        ),
      );
    }
  });

  it('keeps numbered lines and their indentation in a code block of an item', () => {
    const code = '  1. alpha\n2. omega';
    const document = doc(
      numbered(
        undefined,
        item(paragraph('day'), {
          type: 'codeBlock',
          attrs: { language: null },
          content: [{ type: 'text', text: code }],
        }),
      ),
    );

    expect(
      parseJournalMarkdown(
        '1. day\n   ```\n     1. alpha\n   2. omega\n   ```',
      ),
    ).toEqual(document);
    expect(saveSixTimes(document).at(-1)).toEqual(document);
  });

  it('keeps the indentation of code below a more deeply indented list', () => {
    expect(
      journalMarkdownText('1. day\n     - walk\n\n   ```\n     alpha\n   ```'),
    ).toBe('day\nwalk\n  alpha');
  });

  it('keeps an empty last item of a nested list', () => {
    expect(parseJournalMarkdown('1. day\n   1. lake\n   2. ')).toEqual(
      doc(
        numbered(
          undefined,
          item(
            paragraph('day'),
            numbered(undefined, item(paragraph('lake')), item(paragraph(''))),
          ),
        ),
      ),
    );
  });

  it('keeps every item of a list pasted with uneven indentation', () => {
    for (const markdown of [
      '1. day\n    1. lake\n   2. home\n   3. sleep',
      '1. day\n  1. lake\n 2. home\n3. sleep',
      ' 1. day\n1. lake\n   2. home\n  3. sleep',
    ]) {
      expect(journalMarkdownText(markdown)).toBe('day\nlake\nhome\nsleep');
    }
  });
});
