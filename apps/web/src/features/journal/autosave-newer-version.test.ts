/** The way on after a save was refused because another device saved first. */

import { expect, it } from 'bun:test';

import { newerVersionOf } from './autosave.ts';
import { createAutosaveCoordinator } from './autosave-coordinator.ts';
import {
  conflictKeeping,
  observe,
  openDay,
  original,
  reopenDay,
  savedAs,
  saveFromAnotherTab,
  settleEffects,
} from './autosave-lost-response.test-support.ts';
import { keepVersions } from './draft-versions.ts';

const phoneText = 'Original words, and the phone’s';
const deskText = 'Original words, and the desk’s';

type Day = ReturnType<typeof openDay>;

const newerIn = ({ coordinator }: Day) =>
  newerVersionOf(coordinator.snapshot())?.journalMarkdown;

/** The tab's save is refused, as it was opened before the phone's save. */
const refusedDay = async (): Promise<Day> => {
  const day = openDay();
  await saveFromAnotherTab(day.server, phoneText);
  day.coordinator.edit({ journalMarkdown: deskText });
  await settleEffects();
  return day;
};

const readAgain = async ({ coordinator, server }: Day): Promise<void> => {
  coordinator.receive(server.held());
  await settleEffects();
};

const keepBoth = async ({ coordinator }: Day): Promise<void> => {
  const state = coordinator.snapshot();
  const newer = newerVersionOf(state);
  if (newer === undefined) {
    throw new Error('There is no newer version to choose from.');
  }
  coordinator.resolve(keepVersions(state.draft, newer, {}));
  await settleEffects();
};

const both = `${phoneText}\n\n${deskText}`;

it('shows the newer text once it is read, and saves what the writer keeps', async () => {
  const day = await refusedDay();
  expect(observe(day)).toEqual(conflictKeeping(deskText));
  expect(newerIn(day)).toBeUndefined();

  await readAgain(day);
  expect(newerIn(day)).toBe(phoneText);
  expect(observe(day)).toEqual(conflictKeeping(deskText));

  await keepBoth(day);
  expect(observe(day)).toEqual(savedAs(both));
  expect(day.server.held().draft.journalMarkdown).toBe(both);

  day.coordinator.edit({ journalMarkdown: `${both}, and on` });
  await settleEffects();
  expect(observe(day)).toEqual(savedAs(`${both}, and on`));
});

it('opens a reloaded refusal with both versions and sends nothing', async () => {
  const day = await refusedDay();
  const attempts = day.server.attempts();
  const reopened = reopenDay(day);
  expect(newerIn(reopened)).toBe(phoneText);
  await settleEffects();
  expect(reopened.server.attempts()).toBe(attempts);
  expect(observe(reopened)).toEqual(conflictKeeping(deskText));

  await keepBoth(reopened);
  expect(observe(reopened)).toEqual(savedAs(both));
});

it('settles without a save when the writer takes the newer text', async () => {
  const day = await refusedDay();
  await readAgain(day);
  day.coordinator.resolve(day.server.held().draft);
  expect(observe(day)).toEqual(savedAs(phoneText));
  await settleEffects();
  expect(day.server.history()).toEqual([original.journalMarkdown, phoneText]);
});

it('weighs a choice again when a still newer text arrived before it', async () => {
  const day = await refusedDay();
  await readAgain(day);
  const seen = day.server.held().draft;
  await saveFromAnotherTab(day.server, 'Newer still');
  await readAgain(day);
  const chosen = { ...seen, journalMarkdown: 'Chosen from the older text' };
  day.coordinator.resolve(chosen);
  await settleEffects();

  expect(observe(day)).toEqual(conflictKeeping(chosen.journalMarkdown));
  expect(newerIn(day)).toBe('Newer still');
  expect(day.server.held().draft.journalMarkdown).toBe('Newer still');
});

it('ignores a read that answers after the day was opened again', async () => {
  const day = openDay();
  day.coordinator.subscribe(() => undefined)();
  await saveFromAnotherTab(day.server, phoneText);
  const next = createAutosaveCoordinator({
    stored: { draft: original, revision: 1 },
    save: day.server.save,
    recovery: day.tab.recovery,
    quietPeriodMs: 1000,
  });
  next.edit({ journalMarkdown: deskText });
  day.coordinator.receive(day.server.held());
  expect(day.tab.retained()?.journalMarkdown).toBe(deskText);
  expect(day.tab.closingIsQuestioned()).toBe(true);
});

it('replaces the text of a page with nothing unsaved', async () => {
  const day = openDay();
  await saveFromAnotherTab(day.server, phoneText);
  await readAgain(day);
  expect(observe(day)).toEqual(savedAs(phoneText));
});

it('shows a newer text read while words are unsaved, before a save is refused', async () => {
  const day = openDay();
  await saveFromAnotherTab(day.server, phoneText);
  day.coordinator.edit({ journalMarkdown: deskText });
  day.coordinator.receive(day.server.held());
  await settleEffects();
  expect(newerIn(day)).toBe(phoneText);
  expect(observe(day)).toEqual(conflictKeeping(deskText));
});

it('takes the stored form of a passage for the one that was typed', async () => {
  const day = openDay();
  day.coordinator.edit({ scriptureReference: 'spr 12,5' });
  await settleEffects();
  const { draft, revision } = day.server.held();
  await day.server.save({
    ...draft,
    journalMarkdown: phoneText,
    baseRevision: revision,
  });
  day.coordinator.edit({ journalMarkdown: deskText });
  await settleEffects();
  await readAgain(day);
  expect(day.coordinator.snapshot().draft.scriptureReference).toBe(
    day.server.held().draft.scriptureReference,
  );
  await keepBoth(day);
  expect(observe(day)).toEqual(savedAs(both));
});
