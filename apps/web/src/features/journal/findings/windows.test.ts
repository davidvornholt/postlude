import { expect, it } from 'bun:test';

import { heightBy } from './windows.ts';

const quietDays = 20;

it('lights a day with a value when nearly every day measures zero', () => {
  const values = [...Array.from({ length: quietDays }, () => 0), 100];
  const height = heightBy(values, (value: number) => value);
  expect(height(100)).toBe(1);
  expect(height(0)).toBe(0);
});
