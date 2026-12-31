/**
 * One journal day, as a page: the week it belongs to on the wall, and under
 * it the day's room.
 *
 * The room runs edge to edge and to the foot of the page. Its parts are rows
 * (`day-row.tsx`): under the date comes the morning scripture, then the
 * evening around the writing (`evening-flow.tsx` says why it runs in that
 * order), and the room ends on the same date in earlier years.
 *
 * There is no save button and no edit mode: the page opens on the words and
 * the words are already editable, because a journal that asks to be unlocked
 * before it can be written in is one more thing to do before writing.
 *
 * Closing the day folds every row to one line, behind the blind that comes
 * down for it (`use-close-hold.ts`). A day that is already closed when it is
 * opened shows its evening unfolded, because reading it is why one comes.
 *
 * A day is written on the page it is read on, so this same component serves
 * today, a planned future day, and any day in the archive. Only the route
 * differs. The week above the room and the month under the date are the ways
 * to another day (`week-floor.tsx`, `day-header.tsx`).
 */

import { type RefObject, useCallback, useMemo, useRef, useState } from 'react';
import type { Anniversary } from '../anniversary.ts';
import type { ConfirmedDraft } from '../autosave.ts';
import type { JournalDate } from '../journal-day.ts';
import { journalCountLabel } from '../journal-labels.ts';
import { journalLanguage } from '../journal-language.ts';
import type { EntryDraft, JournalEntry } from '../schemas/entry.ts';
import { scriptureLineOf } from '../scripture-reference.ts';
import type { EveningActions, EveningView } from '../services/evening-fns.ts';
import type { WeekView } from '../services/week-fns.ts';
import { journalSnippet } from '../snippet.ts';
import { type WindowLight, windowLightOf } from '../window-light.ts';
import { countJournalWords } from '../word-count.ts';
import { CloseBlind } from './close-blind.tsx';
import { DayBriefLead } from './day-brief.tsx';
import { DayHeader } from './day-header.tsx';
import { dayInkClass } from './day-ink.ts';
import { FoldedWords } from './day-row.tsx';
import { EntryCounts } from './entry-counts.tsx';
import { EveningClosing, EveningRatings } from './evening-flow.tsx';
import { type EditorFocus, MarkdownEditor } from './markdown-editor.tsx';
import {
  LongCheck,
  NewerVersion,
  NewerVersionUnavailable,
} from './newer-version.tsx';
import { OnThisDay } from './on-this-day.tsx';
import { SaveStatusLine } from './save-status.tsx';
import { ScriptureRegister } from './scripture-register.tsx';
import { type Autosave, type SaveDraft, useAutosave } from './use-autosave.ts';
import { useCloseHold } from './use-close-hold.ts';
import { useDaySteps } from './use-day-steps.ts';
import { useEvening } from './use-evening.ts';
import { WeekFloor } from './week-floor.tsx';
import { WritingSection } from './writing-section.tsx';
import { roomTransitionClass } from './zoom.ts';

type DayPageProps = {
  readonly entry: JournalEntry;
  /** The server's own journal day, which is what "today" means everywhere. */
  readonly today: JournalDate;
  /**
   * Where the writing goes. Passed in rather than imported so that rendering a
   * day needs nothing the database needs; the routes hand over the real one.
   */
  readonly save: SaveDraft;
  /** Reads the day's entry again while the page is open on it. */
  readonly readEntry: (date: JournalDate) => Promise<JournalEntry>;
  /**
   * The day's ratings, report and agent note, as the server has them, or
   * undefined when they couldn't be read, so the writing still shows.
   */
  readonly evening: EveningView | undefined;
  /** Where the ratings and the closing go, passed in for the same reason. */
  readonly eveningActions: EveningActions;
  /** The same date in earlier years, read with the day. */
  readonly anniversaries: ReadonlyArray<Anniversary>;
  /**
   * The week that holds the day, for the windows above the room, or undefined
   * when it couldn't be read, so the day still opens.
   */
  readonly week: WeekView | undefined;
};

/**
 * The entry as the editors and the autosave rule take it: markdown and the
 * line of what was studied, with counts and database metadata left behind. A
 * stored passage is re-rendered in the one house style rather than kept as
 * whatever was typed, so a day reopened weeks later reads the way the archive
 * does. A topic is kept as it was written.
 */
const draftOf = (entry: JournalEntry): EntryDraft => ({
  date: entry.date,
  journalMarkdown: entry.journalMarkdown,
  scriptureMarkdown: entry.scriptureMarkdown,
  scriptureReference: scriptureLineOf(entry),
  baseRevision: entry.revision,
});

const storedOf = (entry: JournalEntry): ConfirmedDraft => ({
  draft: draftOf(entry),
  revision: entry.revision,
});

/** The evening's line: its opening words in the day's ink while it is folded, and how much was written. */
const EveningSummary = ({
  markdown,
  words,
  light,
  open,
}: {
  readonly markdown: string;
  readonly words: number;
  readonly light: WindowLight;
  readonly open: boolean;
}) => {
  const opening = useMemo(() => journalSnippet(markdown), [markdown]);
  if (opening === '') {
    return (
      <FoldedWords className="text-ink-muted" open={open}>
        Nothing written.
      </FoldedWords>
    );
  }
  return (
    <>
      <FoldedWords
        className={`font-serif text-xl ${dayInkClass[light]}`}
        lang={journalLanguage}
        open={open}
      >
        {opening}
      </FoldedWords>
      <p className="shrink-0 text-ink-muted text-sm">
        {journalCountLabel(words, 'word')}
      </p>
    </>
  );
};

type RowFoldState =
  | { readonly open: boolean; readonly onToggle: () => void }
  | undefined;

/**
 * Which rows of a closed day are open, and how each is folded; an open day
 * folds none. A day that closes during the visit folds every row. One that is
 * closed already when it is opened shows its evening, and so the state is
 * held with the `closed` it was made for.
 */
const useFolds = (closed: boolean) => {
  const [folds, setFolds] = useState({
    closed,
    evening: closed,
    scripture: false,
  });
  if (folds.closed !== closed) {
    setFolds({ closed, evening: false, scripture: false });
  }
  const foldOf = (row: 'evening' | 'scripture'): RowFoldState =>
    closed
      ? {
          onToggle: () =>
            setFolds((current) => ({ ...current, [row]: !current[row] })),
          open: folds[row],
        }
      : undefined;
  const open = (row: 'evening' | 'scripture') =>
    setFolds((current) => ({ ...current, [row]: true }));
  return { foldOf, open };
};

/**
 * The evening's row: the writing in the ink of the day's light, and under it
 * how much was written and whether it is saved. A closed day folds the row to
 * its opening words, and the save line stands under them while a save has
 * failed, because the words that failed can be the morning's.
 */
const EveningWriting = ({
  autosave,
  editorRef,
  fold,
  light,
  words,
}: {
  readonly autosave: Autosave;
  readonly editorRef: RefObject<EditorFocus | null>;
  /** How a closed day's row is folded; undefined on a day that is open. */
  readonly fold: RowFoldState;
  readonly light: WindowLight;
  readonly words: number;
}) => {
  const { journalMarkdown } = autosave.draft;
  const saving = {
    checking: autosave.server.checking,
    date: autosave.draft.date,
    failure: autosave.failure,
    onRetry: autosave.flush,
    status: autosave.status,
  };
  // The failure stays while a retry is on its way, so the line does too.
  const failedWhileFolded =
    fold?.open === false && autosave.failure !== undefined;
  return (
    <WritingSection
      fold={
        fold === undefined
          ? undefined
          : {
              ...fold,
              hide: 'Hide the evening',
              notice: failedWhileFolded ? (
                <SaveStatusLine {...saving} />
              ) : undefined,
              show: 'Show the evening',
              summary: (
                <EveningSummary
                  light={light}
                  markdown={journalMarkdown}
                  open={fold.open}
                  words={words}
                />
              ),
            }
      }
      title="Evening"
    >
      {/* The evening is written in the ink of the day's light, which the
          editor and what stands in for it before it loads both inherit. */}
      <div className={dayInkClass[light]}>
        <MarkdownEditor
          checking={autosave.server.checking}
          focusHandle={editorRef}
          initialMarkdown={journalMarkdown}
          isChecking={autosave.server.isChecking}
          label="Evening journal"
          onChange={(markdown) => autosave.edit({ journalMarkdown: markdown })}
          onLeave={autosave.flush}
          placeholder="Why you did what you did, what you thought and felt, and what happened away from the screen."
          proseClass="journal-prose"
          size="entry"
        />
      </div>
      {/* The count and the save state sit below the writing rather than
          beside it, so nothing hovers next to the words while they are being
          typed, and they recede with the page while the words are typed. */}
      <div
        className="mt-4 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3"
        data-recedes=""
      >
        <EntryCounts markdown={journalMarkdown} />
        {failedWhileFolded ? null : <SaveStatusLine {...saving} />}
      </div>
    </WritingSection>
  );
};

const NewerVersionRow = ({
  autosave: { draft, newer, resolve, server },
  onGoOn,
}: {
  readonly autosave: Autosave;
  /** Takes the writer back to the writing. */
  readonly onGoOn: () => void;
}) => {
  if (newer === undefined) {
    return server.unavailable === undefined ? (
      <LongCheck
        checking={server.checking}
        onStop={() => {
          server.stopChecking();
          onGoOn();
        }}
      />
    ) : (
      <NewerVersionUnavailable
        date={draft.date}
        onLoad={server.retry}
        signedOut={server.unavailable === 'authentication'}
      />
    );
  }
  return (
    <NewerVersion
      key={newer.baseRevision}
      newer={newer}
      onKeep={(kept) => {
        resolve(kept);
        onGoOn();
      }}
      page={draft}
    />
  );
};

const useEntryAutosave = (
  entry: JournalEntry,
  save: SaveDraft,
  readEntry: DayPageProps['readEntry'],
): Autosave => {
  const { date } = entry;
  const readStored = useCallback(
    () => readEntry(date).then(storedOf),
    [date, readEntry],
  );
  return useAutosave(storedOf(entry), save, readStored);
};

const DayBody = ({
  entry,
  today,
  save,
  readEntry,
  evening: eveningView,
  eveningActions,
  anniversaries,
  week,
}: DayPageProps) => {
  const autosave = useEntryAutosave(entry, save, readEntry);
  const eveningEditorRef = useRef<EditorFocus>(null);
  const { openDay } = useDaySteps(entry.date, today);
  const begun = entry.date <= today;
  const evening = useEvening(
    entry.date,
    begun ? eveningView : undefined,
    eveningActions,
    autosave.draft.baseRevision,
  );
  const { journalMarkdown, scriptureMarkdown } = autosave.draft;
  const journalIsEmpty = journalMarkdown.trim() === '';
  const closed = evening !== undefined && evening.rating.closedAt !== null;
  const energy = evening?.rating.energy ?? null;
  const light = windowLightOf(energy);
  const journalWords = useMemo(
    () => countJournalWords(journalMarkdown),
    [journalMarkdown],
  );
  const scriptureWords = useMemo(
    () => countJournalWords(scriptureMarkdown),
    [scriptureMarkdown],
  );
  const folds = useFolds(closed);
  const hold = useCloseHold({
    closing: evening?.busy === 'closing',
    onClose: () => evening?.close(),
  });
  const toWriting = () => {
    // A folded evening opens first, and takes the caret once it has.
    folds.open('evening');
    requestAnimationFrame(() => eveningEditorRef.current?.focusEnd());
  };

  return (
    <article className="flex flex-1 flex-col">
      <WeekFloor
        date={entry.date}
        days={week?.days}
        onOpenDay={openDay}
        open={{ closed, energy, journalWords, scriptureWords }}
        today={today}
      />
      <div aria-hidden="true" className="h-[3px] bg-sill" />
      <div
        className={`relative flex-1 bg-room pb-24 ${roomTransitionClass}`}
        // Lets a page turn take the room's name away (`styles/day.css`).
        data-day-room=""
      >
        {evening === undefined ? null : (
          <CloseBlind
            active={hold.phase !== 'idle'}
            cord={!closed}
            light={light}
            ref={hold.blindRef}
          />
        )}
        <DayHeader
          copyDay={autosave.draft}
          date={entry.date}
          light={light}
          today={today}
        >
          {evening === undefined ? null : (
            <DayBriefLead
              journalIsEmpty={journalIsEmpty}
              note={evening.agentNote}
            />
          )}
        </DayHeader>

        <ScriptureRegister
          checking={autosave.server.checking}
          fold={folds.foldOf('scripture')}
          initialMarkdown={scriptureMarkdown}
          isChecking={autosave.server.isChecking}
          onLeave={autosave.flush}
          onMarkdownChange={(markdown) =>
            autosave.edit({ scriptureMarkdown: markdown })
          }
          onReferenceChange={(scriptureReference) =>
            autosave.edit({ scriptureReference })
          }
          reference={autosave.draft.scriptureReference}
        />

        <EveningRatings
          begun={begun}
          evening={evening}
          onToWriting={toWriting}
          timeZone={week?.timeZone}
        />

        <EveningWriting
          autosave={autosave}
          editorRef={eveningEditorRef}
          fold={folds.foldOf('evening')}
          light={light}
          words={journalWords}
        />

        <NewerVersionRow autosave={autosave} onGoOn={toWriting} />

        {evening === undefined ? null : (
          <EveningClosing
            date={entry.date}
            evening={evening}
            hold={hold}
            journalIsEmpty={journalIsEmpty}
            timeZone={week?.timeZone}
          />
        )}

        <OnThisDay anniversaries={anniversaries} today={today} />
      </div>
    </article>
  );
};

/**
 * The autosave rule opens on the entry it is given and then owns the draft, so
 * a new day has to arrive as a new component rather than as a new prop —
 * otherwise moving from one day to the next would leave yesterday's words in
 * the editor and post them to today. The key is set here rather than at the
 * call sites, so no route can forget it.
 */
export const DayPage = (props: DayPageProps) => (
  <DayBody key={props.entry.date} {...props} />
);
