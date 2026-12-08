import type * as playwright from '@playwright/test';
import { expect } from '@playwright/test';

import { appOrigin, controlOrigin } from './addresses.ts';
import type { SeedDay } from './seed.ts';

export type Session = {
  readonly token: string;
  /** Ends the session on the server, as an expiry would. */
  readonly end: () => Promise<void>;
};

/** Signs the browser in to the journal with a session of its own. */
export const signIn = async (page: playwright.Page): Promise<Session> => {
  const started = await page.request.post(`${controlOrigin}/sessions`);
  expect(started.ok()).toBe(true);
  const { token, cookie } = (await started.json()) as {
    readonly token: string;
    readonly cookie: string;
  };
  await page.context().addCookies([
    {
      name: 'better-auth.session_token',
      value: cookie,
      url: appOrigin,
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  return {
    token,
    end: async () => {
      const ended = await page.request.delete(
        `${controlOrigin}/sessions/${token}`,
      );
      expect(ended.ok()).toBe(true);
    },
  };
};

/** Writes made-up days to the journal. Each journey keeps to days of its own. */
export const seedDays = async (
  page: playwright.Page,
  days: ReadonlyArray<SeedDay>,
): Promise<void> => {
  const seeded = await page.request.post(`${controlOrigin}/days`, {
    data: days,
  });
  expect(seeded.ok(), await seeded.text()).toBe(true);
};
