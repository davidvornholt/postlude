/**
 * Everything, by question: one row for each question the range can be asked,
 * with its answer and what the answer rests on, opening in place to the
 * pictures behind it.
 *
 * A row is a heading with a button, the disclosure pattern, and the press
 * reaches across the whole row. The pictures are only on the page while their
 * question is open, so a year of questions costs little until one is asked,
 * and each opening lights its windows anew. A question the range holds too
 * few days for says so in its row and opens to nothing.
 */

import { ChevronDown } from 'lucide-react';
import { type ReactNode, useId } from 'react';

import { Collapsible } from '#/shared/ui/collapsible.tsx';
import {
  focusRingClass,
  readingMeasureClass,
} from '#/shared/ui/design-classes.ts';
import type { Finding, FindingId, Picture } from '../findings/finding.ts';
import type { JournalDate } from '../journal-day.ts';
import { FindingPartView } from './finding-picture.tsx';

/** Whether the picture needs the full width, where two others would share it. */
const isWidePicture = (picture: Picture): boolean =>
  picture.kind === 'night' || picture.kind === 'words';

const escaped = /[.*+?^${}()|[\]\\]/gu;

/**
 * The answer with the journal's own words set in the face they were written
 * in. Only the question about words names any.
 */
const AnswerText = ({ finding }: { readonly finding: Finding }) => {
  const named =
    finding.id === 'words'
      ? finding.parts.flatMap(({ picture }) =>
          picture.kind === 'words'
            ? picture.lists.flatMap((list) =>
                list.words.map(({ word }) => word),
              )
            : [],
        )
      : [];
  if (named.length === 0) {
    return finding.answer;
  }
  const pattern = new RegExp(
    `(${[...new Set(named)]
      .sort((first, second) => second.length - first.length)
      .map((word) => word.replace(escaped, '\\$&'))
      .join('|')})`,
    'u',
  );
  let offset = 0;
  return finding.answer.split(pattern).map((piece) => {
    const key = `${offset}`;
    offset += piece.length;
    return named.includes(piece) ? (
      <span className="font-serif text-[1.0625em]" key={key} lang="de">
        {piece}
      </span>
    ) : (
      piece
    );
  });
};

const rowClass =
  'relative grid gap-x-8 gap-y-2 py-5 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)_auto]';

const Basis = ({ children }: { readonly children: ReactNode }) => (
  <span className="text-ink-muted text-xs tabular-nums">{children}</span>
);

/** A question the range cannot open: it says its answer and has no pictures. */
const PlainRow = ({ finding }: { readonly finding: Finding }) => (
  <li className={`border-border border-t ${rowClass}`}>
    <h3 className="font-medium text-ink text-sm leading-6">
      {finding.question}
    </h3>
    <p className={finding.thin ? 'text-ink-muted' : 'text-ink'}>
      <AnswerText finding={finding} />
      {finding.detail === '' ? null : ` ${finding.detail}`}
    </p>
    <p className="leading-6 lg:pr-9 lg:text-right">
      <Basis>{finding.basis}</Basis>
    </p>
  </li>
);

const OpenRow = ({
  finding,
  open,
  onToggle,
  today,
}: {
  readonly finding: Finding;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly today: JournalDate;
}) => {
  const headingId = `question-${finding.id}`;
  const bodyId = `answer-${finding.id}`;
  return (
    <li className="border-border border-t">
      <div className={`group ${rowClass}`}>
        <h3 className="font-medium text-sm leading-6">
          {/* The button's own box is the question, and its press reaches
              across the row, so the answer is read as text and not as a
              button's name. */}
          <button
            aria-controls={bodyId}
            aria-expanded={open}
            className={`text-left text-ink after:absolute after:inset-0 ${focusRingClass}`}
            id={headingId}
            onClick={onToggle}
            type="button"
          >
            {finding.question}
          </button>
        </h3>
        <p className="text-ink">
          <AnswerText finding={finding} />
        </p>
        <p className="flex items-center gap-3 leading-6 lg:justify-end">
          <Basis>{finding.basis}</Basis>
          <ChevronDown
            aria-hidden="true"
            className={`size-5 shrink-0 text-ink-muted transition-transform duration-300 ease-standard group-hover:text-ink motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          />
        </p>
      </div>
      <Collapsible id={bodyId} open={open} unmountWhenClosed={true}>
        {/* biome-ignore lint/a11y/useSemanticElements: A region named by its question is the disclosure pattern's panel; a section would add a second, unnamed landmark role. */}
        <div
          aria-labelledby={headingId}
          className="pb-12 lg:pl-[calc(19rem+2rem)]"
          role="region"
        >
          {finding.detail === '' ? null : (
            <p
              className={`text-ink-muted text-sm leading-relaxed ${readingMeasureClass}`}
            >
              {finding.detail}
            </p>
          )}
          <div className="mt-8 grid gap-x-14 gap-y-12 sm:grid-cols-2">
            {finding.parts.map((part) => (
              <div
                className={
                  isWidePicture(part.picture) || finding.parts.length === 1
                    ? 'sm:col-span-2'
                    : ''
                }
                key={part.heading}
              >
                <FindingPartView part={part} today={today} />
              </div>
            ))}
          </div>
        </div>
      </Collapsible>
    </li>
  );
};

export const InsightsQuestions = ({
  findings,
  today,
  open,
  onToggle,
}: {
  readonly findings: ReadonlyArray<Finding>;
  readonly today: JournalDate;
  /** The questions that stay open as the reader steps from range to range. */
  readonly open: ReadonlySet<FindingId>;
  readonly onToggle: (id: FindingId) => void;
}) => {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <h2 className="text-ink-muted text-sm" id={headingId}>
        Everything, by question
      </h2>
      <ul className="mt-5 border-border border-b">
        {findings.map((finding) =>
          finding.parts.length === 0 ? (
            <PlainRow finding={finding} key={finding.id} />
          ) : (
            <OpenRow
              finding={finding}
              key={finding.id}
              onToggle={() => onToggle(finding.id)}
              open={open.has(finding.id)}
              today={today}
            />
          ),
        )}
      </ul>
    </section>
  );
};
