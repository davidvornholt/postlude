/**
 * What the windows of a front or a street say, shown once beside the name of
 * the month or year. A light's colour is the energy the day was rated at, and
 * its height is how much was written.
 */

import { energyOptions } from '../evening-labels.ts';
import { MiniWindow } from './day-window.tsx';

/** A legend's light stands half high, so the dark glass above it shows too. */
const legendFill = 0.5;

export const WindowLegend = ({
  className = '',
}: {
  readonly className?: string;
}) => (
  <ul
    aria-label="What the windows show"
    className={`flex flex-wrap items-center gap-x-5 gap-y-1.5 text-ink-muted text-sm ${className}`}
  >
    {energyOptions.map((option) => (
      <li className="flex items-center gap-2" key={option.value}>
        <MiniWindow fill={legendFill} light={option.step} />
        {option.label}
      </li>
    ))}
    <li className="flex items-center gap-2">
      <MiniWindow fill={legendFill} light="none" />
      Not rated
    </li>
    <li className="flex items-center gap-2">
      <MiniWindow state="empty" />
      Not written
    </li>
    <li>Taller light, more words</li>
  </ul>
);
