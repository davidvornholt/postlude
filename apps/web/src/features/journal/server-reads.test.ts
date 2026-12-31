import { expect, it } from 'bun:test';

import { createServerReads } from './server-reads.ts';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const heldReads = () => {
  const answers: Array<{
    readonly resolve: () => void;
    readonly reject: (error: Error) => void;
  }> = [];
  let waiting = false;
  const reads = createServerReads({
    receive: () =>
      new Promise((resolve, reject) => {
        answers.push({ resolve, reject });
      }),
    begin: () => {
      waiting = true;
    },
    end: () => {
      waiting = false;
    },
  });
  return { answers, reads, waiting: () => waiting };
};

it('shares the read of a return with the refresh that comes with it', async () => {
  const { answers, reads, waiting } = heldReads();
  reads.returned();
  const refreshed = reads.refresh();
  expect(answers).toHaveLength(1);
  expect(waiting()).toBe(true);
  answers[0].reject(new Error('Offline'));
  await expect(refreshed).rejects.toThrow('Offline');
  await settle();
  expect(waiting()).toBe(false);
  const next = reads.refresh();
  expect(answers).toHaveLength(2);
  answers[1].resolve();
  await next;
});

it('waits for the read of the latest return', async () => {
  const { answers, reads, waiting } = heldReads();
  reads.returned();
  reads.returned();
  answers[0].resolve();
  await settle();
  expect(waiting()).toBe(true);
  answers[1].resolve();
  await settle();
  expect(waiting()).toBe(false);
});
