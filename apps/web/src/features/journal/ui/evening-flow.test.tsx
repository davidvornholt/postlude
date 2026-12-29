/**
 * What the day page renders around the evening's writing, before any script
 * runs: the ratings and the folded report above it, the closing and the agent
 * agents' texts below it, in each state the server can hand over.
 */

import { expect, it } from 'bun:test';

import {
  attributeValue,
  elementAttributes,
  plainText,
} from '#/shared/testing/rendered-html.ts';
import { notConfiguredMessage } from '../evening-messages.ts';
import { entryOn, renderDay } from './day-page-test-support.tsx';
import {
  closeControl,
  closedAt,
  eveningWith,
  renderEvening,
  reportMarker,
  sunday,
} from './evening-test-support.tsx';

const buttonAttributes = (html: string, label: string): string =>
  elementAttributes(html, 'button', label);

const disabledAttribute = /\sdisabled=""/u;
const germanNote = /<p[^>]*lang="de"[^>]*>Ein &lt;b&gt;/u;
const weekNoteText = /<p[^>]*lang="de"[^>]*>Eine &lt;b&gt;/u;
const germanBrief = /<p[^>]*lang="de"[^>]*>Ein Tag im Garten\./u;

const isDisabled = (attributes: string): boolean =>
  disabledAttribute.test(attributes);

// What the close control is described by: what is still to rate, or how to
// press it. A hidden copy of the longest hint only holds its space, so the
// page text always contains that one.
const closeHintOf = (html: string): string => {
  const id = attributeValue(closeControl(html), 'aria-describedby');
  return id === ''
    ? ''
    : plainText(html.split(`id="${id}">`)[1]?.split('<')[0] ?? '');
};

const howToClose = 'Press and hold to close the day, or press Enter.';

const closeHint = 'Answer all three ratings above to close the day.';

const writingPlaceholder = 'Why you did what you did';

it('asks for the ratings above the writing and keeps the closing below it shut until all three are in', async () => {
  const html = await renderEvening(eveningWith({ report: true }));
  const text = plainText(html);
  const inOrder = [
    'Rate the day',
    'Energy',
    'Progress',
    'Would you repeat this day?',
    'Day report',
    writingPlaceholder,
    'End of the day',
  ].map((part) => text.indexOf(part));

  expect(inOrder).not.toContain(-1);
  expect(inOrder).toEqual([...inOrder].sort((a, b) => a - b));
  expect(text).toContain('Would you repeat this day?NoPartlyYes');
  expect(html.match(/type="radio"/gu)?.length).toBe(9);
  expect(html).not.toContain('checked=""');
  const close = closeControl(html);
  expect(close).not.toBe('');
  expect(isDisabled(close)).toBe(true);
  expect(closeHintOf(html)).toBe(closeHint);
});

it('says plainly when /wrap has written no report for the day', async () => {
  const html = await renderEvening(eveningWith());

  expect(plainText(html)).toContain(
    'There is no report for this day. /wrap writes one when it runs.',
  );
  expect(buttonAttributes(html, 'Show the report')).toBe('');
});

const lockReason = 'Rate the day first.';

it.each([
  ['no rating', {}],
  ['only energy', { energy: 'okay' }],
  ['energy and progress', { energy: 'okay', progress: 'solid' }],
  ['only whether to repeat it', { repeatDay: 'yes' }],
] as const)(
  'keeps the report locked with %s given, with the reason beside it',
  async (_, rating) => {
    const html = await renderEvening(eveningWith({ rating, report: true }));
    const toggle = buttonAttributes(html, 'Show the report');

    expect(isDisabled(toggle)).toBe(true);
    expect(attributeValue(toggle, 'aria-expanded')).toBe('false');
    expect(plainText(html)).toContain(lockReason);
    expect(html).not.toContain(reportMarker);
    expect(closeHintOf(html)).toBe(closeHint);
  },
);

it('offers the report once all three ratings are in, still folded and with no numbers in the markup', async () => {
  const html = await renderEvening(
    eveningWith({
      rating: { energy: 'okay', progress: 'solid', repeatDay: 'partly' },
      report: true,
    }),
  );
  const toggle = buttonAttributes(html, 'Show the report');

  expect(isDisabled(toggle)).toBe(false);
  expect(plainText(html)).not.toContain(lockReason);
  expect(plainText(html)).toContain('By Synthetic Model 1');
  expect(html).not.toContain(reportMarker);
  expect(html).not.toContain('412');
});

it('opens the closing once all three ratings are in', async () => {
  const html = await renderEvening(
    eveningWith({
      rating: { energy: 'fresh', progress: 'solid', repeatDay: 'yes' },
    }),
  );

  const close = closeControl(html);
  expect(close).not.toBe('');
  expect(isDisabled(close)).toBe(false);
  expect(html.match(/checked=""/gu)?.length).toBe(3);
  // With nothing left to rate, the control says how it is pressed.
  expect(closeHintOf(html)).toBe(howToClose);
});

it('shows a closed day with its ratings as answers and a way to reopen it', async () => {
  const html = await renderEvening(
    eveningWith({
      rating: { energy: 'fresh', progress: 'solid', closedAt },
      agentNote: { status: 'pending', requestedAt: closedAt },
    }),
  );
  const text = plainText(html);

  // The answers given are read, and nothing on a closed day can be chosen.
  expect(text).toContain('Rate the dayEnergyFreshProgressSolidDay report');
  expect(html).not.toContain('type="radio"');
  // The time is the journal's own, whatever zone the server runs in.
  expect(text).toContain('This day is closed.Since 23:00Reopen the day');
  expect(buttonAttributes(html, 'Reopen the day')).not.toBe('');
  expect(closeControl(html)).toBe('');
  expect(text).toContain('An agent is writing this day in brief.');
  expect(text).not.toContain('Week note');
});

const readyWeek = {
  status: 'ready',
  weekNote: 'Eine <b>ruhige</b> Woche.',
  brief: 'Ein ruhiger Tag.',
  model: 'Synthetic Model 2',
  basedOnRevision: 2,
  generatedAt: closedAt,
} as const;

const closedRating = { energy: 'okay', progress: 'little', closedAt } as const;

it('shows the week’s note on its Sunday as an agent’s, names the model and keeps it plain text', async () => {
  const html = await renderEvening(
    eveningWith({ rating: closedRating, agentNote: readyWeek }),
    '',
    sunday,
  );

  expect(plainText(html)).toContain(
    'Week noteWritten by an agent, Synthetic Model 2',
  );
  expect(html).not.toContain('<b>ruhige</b>');
  // The week's note is in the journal's language even when Sunday is empty.
  expect(html).toMatch(weekNoteText);
  expect(buttonAttributes(html, 'Ask for a new note')).toBe('');
});

it('says on an open Sunday what closing it asks for', async () => {
  const text = plainText(await renderEvening(eveningWith(), '', sunday));

  expect(text).toContain('When you close this Sunday, an agent writes a note');
  expect(text).not.toContain('An agent then writes the day in brief.');
});

it('offers a note for a closed Sunday that has only its brief', async () => {
  const html = await renderEvening(
    eveningWith({
      rating: closedRating,
      agentNote: { ...readyWeek, weekNote: null },
    }),
    '',
    sunday,
  );

  expect(plainText(html)).toContain('This week has no note yet.');
  expect(buttonAttributes(html, 'Ask for a note')).not.toBe('');
});

it.each([
  [
    'the writing',
    { basedOnRevision: 1 },
    'The writing changed after this note was written.',
  ],
  [
    'another day',
    { status: 'stale', weekMovedOn: true },
    'Another day of this week was closed after this note was written.',
  ],
] as const)(
  'says when %s moved past the week’s note and offers a new one',
  async (_, moved, line) => {
    const html = await renderEvening(
      eveningWith({
        rating: closedRating,
        agentNote: { ...readyWeek, ...moved },
      }),
      '',
      sunday,
    );

    expect(plainText(html)).toContain(line);
    expect(buttonAttributes(html, 'Ask for a new note')).not.toBe('');
  },
);

it('keeps a note an agent wrote on the day itself', async () => {
  const html = await renderEvening(
    eveningWith({
      rating: closedRating,
      agentNote: {
        ...readyWeek,
        weekNote: null,
        dayNote: 'Ein <b>ruhiger</b> Tag.',
      },
    }),
    'Ein ruhiger Tag.',
  );

  expect(plainText(html)).toContain('Agent noteWritten by an agentEin');
  expect(html).toMatch(germanNote);
});

it('opens the day with the brief, marked as an agent’s and in the entry’s language', async () => {
  const html = await renderEvening(
    eveningWith({
      rating: { energy: 'okay', progress: 'little', closedAt },
      agentNote: {
        status: 'ready',
        brief: 'Ein Tag im Garten.',
        model: 'Synthetic Model 2',
        basedOnRevision: 2,
      },
    }),
    'Im Garten gearbeitet.',
  );
  const text = plainText(html);

  expect(text).toContain(
    'In brief, written by an agent, Synthetic Model 2Ein Tag im Garten.',
  );
  expect(text.indexOf('Ein Tag im Garten.')).toBeLessThan(
    text.indexOf('Rate the day'),
  );
  expect(html).toMatch(germanBrief);
});

it('sets the brief back as an earlier one while a new one is written', async () => {
  const html = await renderEvening(
    eveningWith({
      rating: { energy: 'okay', progress: 'little', closedAt },
      agentNote: {
        status: 'pending',
        brief: 'An earlier brief.',
        model: 'Synthetic Model 2',
        basedOnRevision: 1,
        requestedAt: closedAt,
      },
    }),
  );

  expect(plainText(html)).toContain(
    'Earlier brief, written by an agent, Synthetic Model 2An earlier brief.',
  );
});

it.each([
  ['is as it was', 2],
  ['has changed since', 1],
] as const)(
  'offers a first brief where the note is from before briefs and the writing %s',
  async (_, basedOnRevision) => {
    const html = await renderEvening(
      eveningWith({
        rating: { energy: 'okay', progress: 'little', closedAt },
        agentNote: {
          status: 'ready',
          dayNote: 'A note from before briefs.',
          model: 'Synthetic Model 2',
          basedOnRevision,
        },
      }),
    );

    expect(plainText(html)).toContain('A note from before briefs.');
    expect(plainText(html)).not.toContain('In brief');
    expect(plainText(html)).toContain('This day has no brief yet.');
    expect(buttonAttributes(html, 'Ask for a brief')).not.toBe('');
  },
);

it('says when the writing moved past the brief and offers a new one', async () => {
  const html = await renderEvening(
    eveningWith({
      rating: { energy: 'okay', progress: 'little', closedAt },
      agentNote: {
        status: 'ready',
        brief: 'An earlier brief.',
        model: 'Synthetic Model 2',
        basedOnRevision: 1,
      },
    }),
  );

  expect(plainText(html)).toContain(
    'The writing changed after the day in brief was written.',
  );
  expect(buttonAttributes(html, 'Ask for a new brief')).not.toBe('');
});

it('words a note generator that is not set up calmly, as nothing wrong with the day', async () => {
  const html = await renderEvening(
    eveningWith({
      rating: { energy: 'okay', progress: 'little', closedAt },
      agentNote: { status: 'failed', error: notConfiguredMessage },
    }),
  );
  const text = plainText(html);

  expect(text).toContain('No agent is set up to write about your days yet.');
  expect(text).not.toContain(notConfiguredMessage);
  expect(buttonAttributes(html, 'Ask for a brief')).not.toBe('');
});

it('gives the stored reason when the brief could not be written', async () => {
  const html = await renderEvening(
    eveningWith({
      rating: { energy: 'okay', progress: 'little', closedAt },
      agentNote: { status: 'failed', error: 'The model took too long.' },
    }),
  );

  expect(plainText(html)).toContain('The model took too long.');
  expect(buttonAttributes(html, 'Ask for a new brief')).not.toBe('');
});

it('keeps the writing usable when the evening could not be read', async () => {
  const html = await renderEvening(undefined);

  expect(plainText(html)).toContain(
    'The ratings, the report and what agents wrote could not be loaded. Your writing is not affected.',
  );
  expect(html).not.toContain('type="radio"');
  expect(plainText(html)).not.toContain('End of the day');
  expect(closeControl(html)).toBe('');
});

it('waits for a day that has not begun', async () => {
  const html = await renderDay(entryOn({ date: '2026-08-27' }));

  expect(plainText(html)).toContain('This day has not begun yet.');
  expect(html).not.toContain('type="radio"');
  expect(plainText(html)).not.toContain('End of the day');
});
