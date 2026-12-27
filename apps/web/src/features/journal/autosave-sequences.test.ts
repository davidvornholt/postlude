import { expect, it } from 'bun:test';
import { Arbitrary, Effect, Schema } from 'effect';

import {
  observe,
  openDay,
  original,
  reloadRoute,
  reopenDay,
  saveFromAnotherTab,
  settleEffects,
} from './autosave-lost-response.test-support.ts';

// Tries many orders of edits, answers, reads and reloads on the journal text.
// It leaves out the two Scripture fields.

const StepSchema = Schema.Literals([
  'type A',
  'type B',
  'undo',
  'type the text last read',
  'flush',
  'lose the next answer',
  'delay the next answer',
  'hold the next save',
  'let answers arrive',
  'report lost answers',
  'load the day again',
  'reload the tab',
  'let the sign-in expire',
  'sign in again',
  'save in another tab',
]);
type Step = typeof StepSchema.Type;
const StepsSchema = Schema.Array(StepSchema).check(
  Schema.isMinLength(6),
  Schema.isMaxLength(12),
);
type Day = ReturnType<typeof openDay>;

const typedText = (step: Step, { coordinator }: Day): string | undefined => {
  switch (step) {
    case 'type A':
      return 'A';
    case 'type B':
      return 'B';
    case 'undo':
      return original.journalMarkdown;
    case 'type the text last read':
      return coordinator.snapshot().stored.draft.journalMarkdown;
    default:
      return;
  }
};
const fromOtherTab = 'Other tab';
const signInExpired = 401;

const inPage =
  (act: (day: Day) => void) =>
  (day: Day): Day => {
    act(day);
    return day;
  };
const typing = (step: Step) =>
  inPage((day) =>
    day.coordinator.edit({ journalMarkdown: typedText(step, day) }),
  );

const take: Record<Step, (day: Day) => Day> = {
  'type A': typing('type A'),
  'type B': typing('type B'),
  undo: typing('undo'),
  'type the text last read': typing('type the text last read'),
  flush: inPage(({ coordinator }) => coordinator.flush()),
  'lose the next answer': inPage(({ server }) => server.loseNextResponse()),
  'delay the next answer': inPage(({ server }) => server.delayNextResponse()),
  'hold the next save': inPage(({ server }) => server.holdNextResponse()),
  'let answers arrive': inPage(({ server }) => server.releaseResponses()),
  'report lost answers': inPage(({ server }) => server.dropResponses()),
  'load the day again': inPage(reloadRoute),
  'reload the tab': reopenDay,
  'let the sign-in expire': inPage(({ server }) =>
    server.expireSession(signInExpired),
  ),
  'sign in again': inPage(({ server }) => server.signIn()),
  'save in another tab': inPage(({ server }) => {
    // Its own answer can be lost or refused too, which this tab never sees.
    saveFromAnotherTab(
      server,
      `${fromOtherTab}, revision ${server.held().revision + 1}`,
    ).catch(() => undefined);
  }),
};

const recovering = Array.from({ length: 3 }).flatMap(
  (): ReadonlyArray<Step> => [
    'sign in again',
    'let answers arrive',
    'report lost answers',
    'load the day again',
  ],
);

const isFromOtherTab = (text = ''): boolean => text.startsWith(fromOtherTab);

type Moment = {
  readonly day: Day;
  readonly step: Step;
  /** The text the writer last typed. */
  readonly meant: string;
  /** Every text the page has shown, the current one last. */
  readonly shown: ReadonlyArray<string>;
};

const problemAt = ({ day, step, meant, shown }: Moment): string | undefined => {
  const { displayed, recovery, status } = observe(day);
  const history = day.server.history();
  const held = history.at(-1);
  const lastStored = history
    .filter((text) => text === meant || !isFromOtherTab(text))
    .at(-1);
  // Another tab's text may replace what the writer means only if that was
  // stored, and not something else from here after it.
  if (
    displayed !== meant &&
    !(isFromOtherTab(displayed) && lastStored === meant)
  ) {
    return `"${meant}" gave way to "${displayed}".`;
  }
  if (status !== 'saved' && recovery !== displayed) {
    return `the tab keeps "${recovery}" of the unsaved "${displayed}".`;
  }
  // Only a read can tell this tab what another one wrote.
  if (
    status === 'saved' &&
    held !== displayed &&
    (step === 'load the day again' || !isFromOtherTab(held))
  ) {
    return `"${displayed}" counts as saved but the server holds "${held}".`;
  }
  const unseen = history.find(
    (text, index) =>
      isFromOtherTab(text) &&
      index + 1 < history.length &&
      !isFromOtherTab(history[index + 1]) &&
      !shown.includes(text),
  );
  return unseen === undefined
    ? undefined
    : `"${unseen}" was replaced before the writer saw it.`;
};

/** After every answer and read, only a real conflict may be left unsaved. */
const problemAtEnd = (day: Day, reloaded: boolean): string | undefined => {
  const { displayed, status } = observe(day);
  const history = day.server.history();
  const conflictPossible = reloaded || history.some(isFromOtherTab);
  return status === 'saved' ||
    (status === 'failed' && conflictPossible && displayed !== history.at(-1))
    ? undefined
    : `the page ends on "${displayed}", ${status}.`;
};

/** What went wrong for the writer along `steps`, if anything did. */
const problemIn = async (
  steps: ReadonlyArray<Step>,
): Promise<string | undefined> => {
  let day = openDay();
  let meant = original.journalMarkdown;
  const shown = [meant];
  for (const step of [...steps, ...recovering]) {
    meant = typedText(step, day) ?? meant;
    day = take[step](day);
    // biome-ignore lint/performance/noAwaitInLoops: Each step acts on what the one before it left.
    await settleEffects();
    shown.push(observe(day).displayed);
    const problem = problemAt({ day, step, meant, shown });
    if (problem !== undefined) {
      return `After "${step}", ${problem}`;
    }
  }
  return problemAtEnd(day, steps.includes('reload the tab'));
};

it('never loses words or calls them saved too early, in any order', async () => {
  const result = await Effect.runPromise(
    Arbitrary.checkEffect(
      Arbitrary.schema(StepsSchema),
      (steps) =>
        Effect.promise(() => problemIn(steps)).pipe(
          Effect.flatMap((problem) =>
            problem === undefined ? Effect.succeed(true) : Effect.fail(problem),
          ),
        ),
      // Side by side, because each step waits for timers that can take 1 ms.
      { runs: 1000, seed: 'journal', concurrency: 500 },
    ),
  );

  expect(Arbitrary.formatCheckFailure(result)).toBeUndefined();
});
