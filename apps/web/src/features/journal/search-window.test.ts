import { expect, it } from 'bun:test';

import { foundWindowLook } from './search-window.ts';

it('shows a written day in its own light', () => {
  expect(
    foundWindowLook({ journalWords: 160, scriptureWords: 0, energy: 'fresh' }),
  ).toEqual({ state: 'lit', light: 'high', slats: 3 });
});

/* A day can be found through its report with nothing written on it. */
it('lights a found day that has nothing written and nothing rated', () => {
  const dim = { state: 'lit', light: 'none', slats: 1 } as const;
  expect(
    foundWindowLook({ journalWords: 0, scriptureWords: 0, energy: null }),
  ).toEqual(dim);
  expect(foundWindowLook(undefined)).toEqual(dim);
});
