import { describe, expect, it } from 'bun:test';

import {
  type JournalDate,
  journalDateWeekday,
  parseJournalDate,
  shiftJournalDate,
} from '../journal-day.ts';
import { type SampleMood, sampleMoods } from './sample-mood.ts';

const today = '2026-12-06';
const dayCount = 1130;
const input = {
  today,
  dayCount,
  seed: 1957,
  hasMorning: (date: JournalDate) => parseJournalDate(date).day % 2 === 0,
};
const moods = sampleMoods(input);
const days = [...moods].map(([date, mood]) => ({ date, mood }));

type Day = (typeof days)[number];

const shareOf = (
  among: ReadonlyArray<Day>,
  hit: (mood: SampleMood) => boolean,
): number => among.filter(({ mood }) => hit(mood)).length / among.length;

const fresh = (mood: SampleMood) => mood.energy === 'fresh';
const drained = (mood: SampleMood) => mood.energy === 'drained';
const wednesday = 3;
const saturday = 6;

describe('sampleMoods', () => {
  it('gives every day up to today one mood, the same on every run', () => {
    expect(days).toHaveLength(dayCount);
    expect(days[0]?.date).toBe(shiftJournalDate(today, 1 - dayCount));
    expect(days.at(-1)?.date).toBe(today);
    expect([...sampleMoods(input)]).toEqual([...moods]);
    expect([...sampleMoods({ ...input, seed: 1958 })]).not.toEqual([...moods]);
  });

  it('holds all three answers of each rating', () => {
    expect(new Set(days.map(({ mood }) => mood.energy)).size).toBe(3);
    expect(new Set(days.map(({ mood }) => mood.progress)).size).toBe(3);
    expect(new Set(days.map(({ mood }) => mood.repeatDay)).size).toBe(3);
  });

  it('makes midweek heavier than the weekend', () => {
    const on = (weekday: number) =>
      days.filter(({ date }) => journalDateWeekday(date) === weekday);
    expect(shareOf(on(saturday), fresh)).toBeGreaterThan(
      shareOf(on(wednesday), fresh) + 0.15,
    );
  });

  it('carries a drained day into the next one', () => {
    const following = (hit: (mood: SampleMood) => boolean) =>
      days.filter((_, index) => {
        const before = days[index - 1];
        return before !== undefined && hit(before.mood);
      });
    expect(shareOf(following(drained), fresh)).toBeLessThan(
      shareOf(
        following((mood) => !drained(mood)),
        fresh,
      ) - 0.05,
    );
  });

  it('lets progress and a day worth repeating go with energy', () => {
    const freshDays = days.filter(({ mood }) => fresh(mood));
    const drainedDays = days.filter(({ mood }) => drained(mood));
    expect(
      shareOf(freshDays, (mood) => mood.progress === 'a_lot'),
    ).toBeGreaterThan(
      shareOf(drainedDays, (mood) => mood.progress === 'a_lot') + 0.15,
    );
    expect(
      shareOf(freshDays, (mood) => mood.repeatDay === 'yes'),
    ).toBeGreaterThan(
      shareOf(drainedDays, (mood) => mood.repeatDay === 'yes') + 0.15,
    );
  });

  it('leaves plenty of days that go against every pattern', () => {
    const drainedDays = days.filter(({ mood }) => drained(mood));
    expect(
      shareOf(drainedDays, (mood) => mood.repeatDay !== 'no'),
    ).toBeGreaterThan(0.1);
    expect(shareOf(days, (mood) => mood.lateNight)).toBeGreaterThan(0.02);
    expect(shareOf(days, (mood) => mood.lateNight)).toBeLessThan(0.3);
  });
});
