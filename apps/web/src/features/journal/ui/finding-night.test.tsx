import { expect, it } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';

import type { Closed } from '../findings/context.ts';
import { nightPictureOf } from '../findings/night.ts';
import { dayMinuteAt } from '../insights-clock.ts';
import { unratedDay } from '../testing/insights-view.ts';
import { NightPicture } from './finding-night.tsx';

const closedAt = (count: number, hour: number): ReadonlyArray<Closed> =>
  Array.from({ length: count }, (_, index) => ({
    ...unratedDay(`2026-03-${String(index + 1).padStart(2, '0')}`),
    closeMinute: dayMinuteAt(hour),
  }));

const ariaLabel = /aria-label="(?<name>[^"]*)"/u;

/** What the picture tells a reader who can't see it. */
const nameOf = (days: ReadonlyArray<Closed>): string => {
  const picture = nightPictureOf(days);
  if (picture.kind !== 'night') {
    throw new Error('Expected a night picture.');
  }
  const markup = renderToStaticMarkup(<NightPicture picture={picture} />);
  return ariaLabel.exec(markup)?.groups?.name ?? '';
};

const fewDays = 3;
const fewerDays = 15;
const moreDays = 16;

it('names the quarter the days were closed in, before the axis begins', () => {
  expect(nameOf(closedAt(fewDays, 17))).toContain(
    'most days were closed between 17:00 and 17:15',
  );
});

it('names the quarter with the most closes when a stack stands for several days', () => {
  expect(
    nameOf([...closedAt(fewerDays, 20), ...closedAt(moreDays, 21)]),
  ).toContain('most days were closed between 21:00 and 21:15');
});
