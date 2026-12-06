import type { SearchResults } from './search-contract.ts';

/**
 * The last answer the search page showed, kept for as long as the page's
 * script lives. A reader opens a found day and comes back, and the answer is
 * still there, although the words were never in the address or the browser's
 * history. A reload or a new tab starts without it.
 *
 * Only the browser writes here, from the search page's own handlers. The
 * server shares its modules between requests, so it must never hold an
 * answer, and it never does: nothing calls `rememberSearch` while rendering.
 */
const memory: { answer: SearchResults | undefined } = { answer: undefined };

export const rememberSearch = (answer: SearchResults): void => {
  memory.answer = answer;
};

/** Signing out, or an answer to no words, leaves nothing to come back to. */
export const forgetSearch = (): void => {
  memory.answer = undefined;
};

export const rememberedSearch = (): SearchResults | undefined => memory.answer;
