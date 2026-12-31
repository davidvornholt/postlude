/**
 * What stands under the writing while the page's text and the server's may
 * differ. It never moves what is being typed there, and a folded evening
 * doesn't hide it.
 */

import { useId, useState } from 'react';

import { ActionAnchor, Button } from '#/shared/ui/action.tsx';
import { focusRingClass } from '#/shared/ui/design-classes.ts';
import {
  SegmentedTrack,
  SegmentRadio,
} from '#/shared/ui/segmented-control.tsx';
import {
  type DraftPart,
  differingParts,
  type KeptVersion,
  keepVersions,
} from '../draft-versions.ts';
import { journalLanguage } from '../journal-language.ts';
import type { EntryDraft } from '../schemas/entry.ts';
import { DayRow } from './day-row.tsx';
import { ReadOnlyMarkdown } from './read-only-markdown.tsx';
import { useSlow } from './use-slow.ts';

const partNames: Readonly<Record<DraftPart, string>> = {
  journalMarkdown: 'Evening',
  scriptureMarkdown: 'Morning scripture notes',
  scriptureReference: 'Passage or topic',
};

const choices: ReadonlyArray<{
  readonly kept: KeptVersion;
  readonly label: string;
}> = [
  { kept: 'both', label: 'Keep both' },
  { kept: 'newer', label: 'Newer' },
  { kept: 'page', label: 'This page' },
];

const NewerText = ({
  part,
  text,
}: {
  readonly part: DraftPart;
  readonly text: string;
}) => {
  if (text.trim() === '') {
    return <p className="mt-2 text-ink-muted">Empty in the newer version.</p>;
  }
  return (
    // Focusable, so that a long text can be scrolled with the keyboard.
    <section
      aria-label={`${partNames[part]}, newer version`}
      className={`mt-2 max-h-96 overflow-y-auto border border-border-strong p-4 ${focusRingClass}`}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: A scrolling region has to be reachable by keyboard.
      tabIndex={0}
    >
      {part === 'scriptureReference' ? (
        <p lang={journalLanguage}>{text}</p>
      ) : (
        <ReadOnlyMarkdown
          className="journal-prose break-words text-lg leading-7"
          markdown={text}
        />
      )}
    </section>
  );
};

const PartChoice = ({
  part,
  text,
  kept,
  onChoose,
}: {
  readonly part: DraftPart;
  readonly text: string;
  readonly kept: KeptVersion;
  readonly onChoose: (kept: KeptVersion) => void;
}) => {
  const nameId = useId();
  return (
    <fieldset className="mt-6">
      <legend className="font-medium text-ink">{partNames[part]}</legend>
      <NewerText part={part} text={text} />
      <SegmentedTrack className="mt-2" count={3}>
        {choices.map((choice) => (
          <SegmentRadio
            checked={kept === choice.kept}
            key={choice.kept}
            name={nameId}
            onChange={() => onChoose(choice.kept)}
            value={choice.kept}
          >
            {choice.label}
          </SegmentRadio>
        ))}
      </SegmentedTrack>
    </fieldset>
  );
};

type Choice = {
  readonly kept: KeptVersion;
  /** The page's text when the writer chose. */
  readonly pageText: string;
};

/** Taking the newer text gives up only the words the writer had then, not any written since. */
const standingChoice = (
  chosen: Readonly<Partial<Record<DraftPart, Choice>>>,
  page: EntryDraft,
  part: DraftPart,
): KeptVersion => {
  const choice = chosen[part];
  return choice === undefined ||
    (choice.kept === 'newer' && choice.pageText !== page[part])
    ? 'both'
    : choice.kept;
};

/** Stands in for the choice while the newer text could not be read. */
export const NewerVersionUnavailable = ({
  onLoad,
  signedOut,
}: {
  readonly onLoad: () => void;
  readonly signedOut: boolean;
}) => (
  <DayRow title="Newer version">
    <p className="mb-4 text-pretty text-ink-muted">
      {signedOut
        ? 'Your sign-in ended before the newer text could be loaded. Your words are kept in this tab.'
        : 'This day was changed somewhere else, but the newer text could not be loaded.'}
    </p>
    {signedOut ? (
      <ActionAnchor href="/login" variant="quiet">
        Sign in again
      </ActionAnchor>
    ) : (
      <Button onClick={onLoad} variant="quiet">
        Load the newer version
      </Button>
    )}
  </DayRow>
);

/** A usual check is over long before this. */
const longCheckMs = 3000;

/** The way out of a check that holds typing back for long. */
export const LongCheck = ({
  checking,
  onStop,
}: {
  readonly checking: boolean;
  readonly onStop: () => void;
}) =>
  useSlow(checking, longCheckMs) ? (
    <DayRow title="Newer version">
      <p className="mb-4 text-pretty text-ink-muted">
        The page is still checking whether this day was changed somewhere else.
        You can write once it knows.
      </p>
      <Button onClick={onStop} variant="quiet">
        Write without waiting
      </Button>
    </DayRow>
  ) : null;

export const NewerVersion = ({
  page,
  newer,
  onKeep,
}: {
  /** The page's unsaved text. */
  readonly page: EntryDraft;
  /** The text the server holds, on the revision it holds it at. */
  readonly newer: EntryDraft;
  readonly onKeep: (draft: EntryDraft) => void;
}) => {
  const [chosen, setChosen] = useState<Partial<Record<DraftPart, Choice>>>({});
  const kept: Partial<Record<DraftPart, KeptVersion>> = {
    journalMarkdown: standingChoice(chosen, page, 'journalMarkdown'),
    scriptureMarkdown: standingChoice(chosen, page, 'scriptureMarkdown'),
    scriptureReference: standingChoice(chosen, page, 'scriptureReference'),
  };
  return (
    <DayRow title="Newer version">
      <p className="text-pretty text-ink-muted">
        Below is the newer text of each part that differs from this page. Choose
        what to keep, and the page saves again. Keeping both leaves out nothing,
        and puts the newer text first where the two differ.
      </p>
      {differingParts(page, newer).map((part) => (
        <PartChoice
          kept={kept[part] ?? 'both'}
          key={part}
          onChoose={(choice) =>
            setChosen((current) => ({
              ...current,
              [part]: { kept: choice, pageText: page[part] },
            }))
          }
          part={part}
          text={newer[part]}
        />
      ))}
      <Button
        className="mt-6"
        onClick={() => onKeep(keepVersions(page, newer, kept))}
      >
        Save and go on writing
      </Button>
    </DayRow>
  );
};
