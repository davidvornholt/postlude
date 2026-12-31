/**
 * Holds back changes to an editor's text for the moment in which a page the
 * writer came back to is still asking the server for a newer version.
 *
 * The editor stays focused and keeps its caret, which making it read-only
 * would not. What the page itself puts in, such as the newer text or an image
 * that has finished uploading, passes with `passesWritingLock` set on its
 * transaction.
 */

import { Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';

export const passesWritingLock = 'passesWritingLock';

export const writingLock = (locked: () => boolean) =>
  Extension.create({
    name: 'writingLock',
    addProseMirrorPlugins: () => [
      new Plugin({
        filterTransaction: (transaction) =>
          !(transaction.docChanged && locked()) ||
          transaction.getMeta(passesWritingLock) === true,
      }),
    ],
  });
