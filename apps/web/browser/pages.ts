import { scanWcag22AaViolations } from '@davidvornholt/browser-testing/axe';
import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

import {
  type JournalDate,
  journalDateAt,
} from '../src/features/journal/journal-day.ts';
import { journalTimeZone } from './addresses.ts';

/** Fails on any automated WCAG 2.2 AA violation, at the page's width and a phone's. */
export const scan = async (page: Page): Promise<void> => {
  expect(await scanWcag22AaViolations(page)).toEqual([]);
};

/** The journal day it is now, as the server reads it. */
export const journalToday = (): JournalDate =>
  journalDateAt(new Date(), journalTimeZone);
