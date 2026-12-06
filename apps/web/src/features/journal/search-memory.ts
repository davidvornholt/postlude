import type { SearchResults } from './search-contract.ts';

/**
 * The last answer the search page showed, kept for as long as the page's
 * script lives. A reader opens a found day and comes back, and the answer is
 * still there, although the words were never in the address or the browser's
 * history. A reload or a new tab starts without it.
 *
 * Only the browser writes here, from the search page's own handlers. The
 * server shares its modules between requests, so it must never hold an
 * answer, and it never does: nothing asks a search while rendering.
 */
const memory: { answer: SearchResults | undefined; signOuts: number } = {
  answer: undefined,
  signOuts: 0,
};

/**
 * Called when a search is asked. The function it returns remembers the
 * answer, unless the reader signed out while the answer was on its way: an
 * answer that arrives after that would put lines of the journal back.
 */
export const searchAsked = (): ((answer: SearchResults) => void) => {
  const signOutsWhenAsked = memory.signOuts;
  return (answer) => {
    if (memory.signOuts === signOutsWhenAsked) {
      memory.answer = answer;
    }
  };
};

/** An answer to no words, or none at all, leaves nothing to come back to. */
export const forgetSearch = (): void => {
  memory.answer = undefined;
};

/** Signing out forgets the answer and every answer still on its way. */
export const forgetSearchAtSignOut = (): void => {
  memory.signOuts += 1;
  forgetSearch();
};

export const rememberedSearch = (): SearchResults | undefined => memory.answer;
