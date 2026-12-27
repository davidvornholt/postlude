import { expect, it } from 'bun:test';
import { Arbitrary, Effect, Schema } from 'effect';

import {
  observe,
  openDay,
  original,
  reloadRoute,
  saveFromAnotherTab,
  settleEffects,
} from './autosave-lost-response.test-support.ts';

// Each time the page lost words or called them saved too early, it took an
// order of edits, lost answers and fresh reads that no written example held.
// This tries many orders against a server that commits like the repository.

const StepSchema = Schema.Literals([
  'type A',
  'type B',
  'undo',
  'flush',
  'lose the next answer',
  'hold the next answer',
  'let answers arrive',
  'report lost answers',
  'load the day again',
  'save in another tab',
]);
type Step = typeof StepSchema.Type;
// Orders shorter than this repeat each other and rarely lose an answer in time.
const StepsSchema = Schema.Array(StepSchema).check(
  Schema.isMinLength(6),
  Schema.isMaxLength(12),
);
type Day = ReturnType<typeof openDay>;

const otherWords = 'Words from another tab';
const typedWords = new Map<Step, string>([
  ['type A', 'A'],
  ['type B', 'B'],
  ['undo', original.journalMarkdown],
]);

const typing =
  (step: Step) =>
  ({ coordinator }: Day): void =>
    coordinator.edit({ journalMarkdown: typedWords.get(step) });

const take: Record<Step, (day: Day) => void> = {
  'type A': typing('type A'),
  'type B': typing('type B'),
  undo: typing('undo'),
  flush: ({ coordinator }) => coordinator.flush(),
  'lose the next answer': ({ server }) => server.loseNextResponse(),
  'hold the next answer': ({ server }) => server.holdNextResponse(),
  'let answers arrive': ({ server }) => server.releaseResponses(),
  'report lost answers': ({ server }) => server.dropResponses(),
  'load the day again': reloadRoute,
  'save in another tab': ({ server }) => {
    // Its own answer can be lost or refused too, which this tab never sees.
    saveFromAnotherTab(server, otherWords).catch(() => undefined);
  },
};

const recovering = Array.from({ length: 3 }).flatMap(
  (): ReadonlyArray<Step> => [
    'let answers arrive',
    'report lost answers',
    'load the day again',
  ],
);

/** What the writer did and saw so far. */
type Story = {
  /** The text they last typed, and whether the page has called it saved. */
  readonly meant: string;
  readonly confirmed: boolean;
  readonly otherTabWrote: boolean;
  readonly otherWordsShown: boolean;
};

/** What is wrong on the page now, if anything. */
const problemNow = (
  { meant, confirmed, otherTabWrote, otherWordsShown }: Story,
  { displayed, recovery, status }: ReturnType<typeof observe>,
  held: string,
): string | undefined => {
  if (!confirmed && displayed !== meant) {
    return `the unsaved "${meant}" gave way to "${displayed}".`;
  }
  if (status !== 'saved' && recovery !== displayed) {
    return `the tab keeps "${recovery}" of the unsaved "${displayed}".`;
  }
  if (status === 'saved' && held !== displayed && !otherTabWrote) {
    return `"${displayed}" counts as saved but the server holds "${held}".`;
  }
  return otherTabWrote && held !== otherWords && !otherWordsShown
    ? "another tab's words were replaced before the writer saw them."
    : undefined;
};

/** What went wrong for the writer along `steps`, if anything did. */
const problemIn = async (
  steps: ReadonlyArray<Step>,
): Promise<string | undefined> => {
  const day = openDay();
  let story: Story = {
    meant: original.journalMarkdown,
    confirmed: true,
    otherTabWrote: false,
    otherWordsShown: false,
  };
  for (const step of [...steps, ...recovering]) {
    take[step](day);
    // biome-ignore lint/performance/noAwaitInLoops: Each step acts on what the one before it left.
    await settleEffects();
    const page = observe(day);
    const held = day.server.held().draft.journalMarkdown;
    const typed = typedWords.get(step);
    story = {
      meant: typed ?? story.meant,
      confirmed: typed === undefined && story.confirmed,
      otherTabWrote: story.otherTabWrote || held === otherWords,
      otherWordsShown: story.otherWordsShown || page.displayed === otherWords,
    };
    const problem = problemNow(story, page, held);
    if (problem !== undefined) {
      return `After "${step}", ${problem}`;
    }
    story = { ...story, confirmed: story.confirmed || page.status === 'saved' };
  }
  const { status } = observe(day);
  return story.otherTabWrote || status === 'saved'
    ? undefined
    : `The page ends on "${story.meant}", ${status}.`;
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
      { runs: 5000, seed: 'journal' },
    ),
  );

  expect(Arbitrary.formatCheckFailure(result)).toBeUndefined();
});
