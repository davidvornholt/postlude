/**
 * A part of the day that is written in: the morning's notes or the evening's
 * entry, as a row of the room with its writing tools.
 *
 * The tools stand in the gap above the row and stay out of sight until the
 * writer is in the writing, and then fade in where they were all along: their
 * place is kept either way, so the page never moves to make room. They pin to
 * the top of the window while their row is on screen and scroll away with it,
 * so they are only ever over the writing they act on, and pinned, their own
 * ground covers the writing that scrolls under them. They end a little above
 * the writing, so their ground leaves the outline of a focused editor whole.
 *
 * On a closed day the row can fold to one line (`fold`). The writing stays
 * where it is in the tree either way, folded or not, so closing or reopening
 * the day never builds the editor anew.
 */

import { type ReactNode, useId, useRef } from 'react';

import { Collapsible } from '#/shared/ui/collapsible.tsx';
import {
  RowColumns,
  RowFoldLine,
  RowFoldToggle,
  RowHeading,
} from './day-row.tsx';
import {
  FormattingToolbar,
  FormattingToolbarProvider,
} from './formatting-toolbar.tsx';
import { useRecedeWhileTyping } from './typing-recede.ts';

/** A row folded to one line, and the names of the presses that open and fold it. */
export type RowFold = {
  readonly open: boolean;
  readonly onToggle: () => void;
  /** What the line says of the part. Words the open part shows itself go in `FoldedWords`. */
  readonly summary: ReactNode;
  /** What has to be seen while the row is folded, under its line. */
  readonly notice?: ReactNode;
  /** Such as "Show the evening" and "Hide the evening". */
  readonly show: string;
  readonly hide: string;
};

/*
 * The tools show while focus is in the writing or in the tools themselves. A
 * press on the chevron that folds the row is neither, so it does not call
 * them up over a line that cannot be written in.
 */
const toolsClass = [
  'pointer-events-none sticky top-0 z-30 mb-3 bg-room opacity-0',
  'transition-opacity duration-200 ease-standard motion-reduce:transition-none',
  'focus-within:pointer-events-auto focus-within:opacity-100',
  'group-has-[[data-writing]:focus-within]/writing:pointer-events-auto group-has-[[data-writing]:focus-within]/writing:opacity-100',
].join(' ');

export const WritingSection = ({
  title,
  fold,
  children,
}: {
  readonly title: string;
  /** Given on a closed day, where the row folds to one line. */
  readonly fold?: RowFold;
  readonly children: ReactNode;
}) => {
  const headingId = useId();
  const bodyId = useId();
  const open = fold === undefined || fold.open;
  const writingRef = useRef<HTMLDivElement>(null);
  useRecedeWhileTyping(writingRef);
  return (
    <FormattingToolbarProvider>
      {/* The tools take the gap above the row, which is the room the row
          before it leaves below itself, so the section starts inside it. */}
      <section
        aria-labelledby={headingId}
        className={`group/writing -mt-5 ${fold === undefined ? 'pb-5' : 'pb-2.5'}`}
      >
        <div className={toolsClass} data-formatting-toolbar="" inert={!open}>
          <RowColumns label={null}>
            <FormattingToolbar />
          </RowColumns>
        </div>
        <RowColumns
          label={
            <RowHeading
              id={headingId}
              offset={fold === undefined ? 'text' : 'control'}
            >
              {title}
            </RowHeading>
          }
        >
          {fold === undefined ? null : (
            <RowFoldLine
              toggle={
                <RowFoldToggle
                  controls={bodyId}
                  hide={fold.hide}
                  onToggle={fold.onToggle}
                  open={fold.open}
                  show={fold.show}
                />
              }
            >
              {fold.summary}
            </RowFoldLine>
          )}
          <Collapsible id={bodyId} open={open}>
            {/* Positioned, so what the writing places out of the flow, such
                as text for screen readers only, is folded away with it and
                cannot hold the page open below a folded row. */}
            <div
              className={`relative ${fold === undefined ? '' : 'pt-2 pb-4'}`}
              data-writing=""
              ref={writingRef}
            >
              {children}
            </div>
          </Collapsible>
          {fold?.notice === undefined ? null : (
            <div className="pt-1 pb-4">{fold.notice}</div>
          )}
        </RowColumns>
      </section>
    </FormattingToolbarProvider>
  );
};
