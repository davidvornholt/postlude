/** What the findings measure on a day, and how each is worded. */

import type { DayMeasures } from '../day-measures.ts';
import type { Energy } from '../schemas/day-rating.ts';
import type { Measure } from './compare.ts';
import {
  averageLabel,
  directionOf,
  minutesLabel,
  timeLabel,
  wordsLabel,
} from './phrases.ts';

const percent = 100;
const shareFloor = 0.1;
const quarterHour = 15;
const timeFloor = 10;
const wordFloor = 30;
const countFloor = 0.5;

const shareLabel = (value: number): string => `${Math.round(value * percent)}%`;

const minutesMeasure = (
  measure: Pick<Measure, 'name' | 'heading' | 'height'>,
  pick: (metrics: DayMeasures) => number | null,
  noun: string,
): Measure => ({
  ...measure,
  value: (day) => (day.metrics === null ? null : pick(day.metrics)),
  centre: 'mean',
  floor: quarterHour,
  label: (value) => minutesLabel(value),
  said: (difference) =>
    `had ${minutesLabel(difference)} ${directionOf(difference, 'more', 'less')} ${noun}`,
  measured: true,
});

export const screenTime = minutesMeasure(
  {
    name: 'screen time',
    heading: 'Screen time',
    height: "The light stands as high as the day's screen time.",
  },
  (metrics) => metrics.activeMinutes,
  'screen time',
);

export const timeAway = minutesMeasure(
  {
    name: 'time away from the computer',
    heading: 'Away from the computer',
    height:
      'The light stands as high as the time away from the computer between its first and last use.',
  },
  (metrics) => metrics.offComputerMinutes,
  'time away from the computer',
);

export const appointments = minutesMeasure(
  {
    name: 'time in appointments',
    heading: 'Appointments',
    height: "The light stands as high as the day's time in appointments.",
  },
  (metrics) => metrics.appointmentMinutes,
  'time in appointments',
);

const countMeasure = (
  measure: Pick<Measure, 'name' | 'heading' | 'height'>,
  pick: (metrics: DayMeasures) => number | null,
  noun: string,
): Measure => ({
  ...measure,
  value: (day) => (day.metrics === null ? null : pick(day.metrics)),
  centre: 'mean',
  floor: countFloor,
  label: (value) => averageLabel(value),
  said: (difference) =>
    `had ${averageLabel(Math.abs(difference))} ${directionOf(difference, 'more', 'fewer')} ${noun} a day`,
  measured: true,
});

export const landedPrs = countMeasure(
  {
    name: 'pull requests landed',
    heading: 'Pull requests landed',
    height: 'The light stands as high as the number that landed that day.',
  },
  (metrics) => metrics.landedPrs,
  'pull requests landed',
);

export const sentMails = countMeasure(
  {
    name: 'mails sent',
    heading: 'Mails sent',
    height: 'The light stands as high as the number sent that day.',
  },
  (metrics) => metrics.sentMail,
  'mails sent',
);

/** When the computer was first used. */
export const screenStart: Measure = {
  name: 'the start at the computer',
  heading: 'The start at the computer',
  height: 'The later the computer was first used, the higher the light stands.',
  value: (day) => day.metrics?.firstMinute ?? null,
  centre: 'median',
  floor: quarterHour,
  label: timeLabel,
  said: (difference) =>
    `began at the computer ${minutesLabel(difference)} ${directionOf(difference, 'later', 'earlier')}`,
  measured: true,
};

/** The evening's words, on the days an evening was written. */
export const eveningWords: Measure = {
  name: 'the length of the entry',
  heading: 'Words in the evening',
  height: "The light stands as high as the evening's entry is long.",
  value: (day) => (day.journalWords > 0 ? day.journalWords : null),
  centre: 'median',
  floor: wordFloor,
  label: (value) => `${wordsLabel(value)} words`,
  said: (difference) =>
    `held ${wordsLabel(Math.abs(difference))} ${directionOf(difference, 'more', 'fewer')} words in the evening`,
};

export const closeTime: Measure = {
  name: 'the close time',
  heading: 'Closing the day',
  height: 'The later the day was closed, the higher its light stands.',
  value: (day) => day.closeMinute,
  centre: 'median',
  floor: timeFloor,
  label: timeLabel,
  said: (difference) =>
    `were closed ${minutesLabel(difference)} ${directionOf(difference, 'later', 'earlier')}`,
};

/** How often a rated day was rated at one energy. */
export const energyShare = (energy: Energy): Measure => ({
  name: `the share of ${energy} days`,
  heading: `Rated ${energy}`,
  height: `A window is lit where the day was rated ${energy}.`,
  value: (day) => {
    if (day.energy === null) {
      return null;
    }
    return day.energy === energy ? 1 : 0;
  },
  centre: 'mean',
  floor: shareFloor,
  label: shareLabel,
  said: (difference) =>
    `were rated ${energy} ${directionOf(difference, 'more', 'less')} often`,
  share: true,
});

/** How often a day was one its writer would repeat, among the days that say. */
export const repeatShare: Measure = {
  name: 'the share of days you would repeat',
  heading: 'Would repeat',
  height: 'A window is lit where you would repeat the day.',
  value: (day) => {
    if (day.repeatDay === null) {
      return null;
    }
    return day.repeatDay === 'yes' ? 1 : 0;
  },
  centre: 'mean',
  floor: shareFloor,
  label: shareLabel,
  said: (difference) =>
    `were days you would repeat ${directionOf(difference, 'more', 'less')} often`,
  share: true,
};
