/**
 * One picture of a finding, with what it shows said above it: its heading,
 * and a caption that says what one window is and what its height means.
 *
 * A picture is one of four kinds (`findings/finding.ts`): groups of days as
 * rows of windows, the night as an axis, particular days as links, and words
 * as they were written.
 */

import {
  focusRingClass,
  readingMeasureClass,
} from '#/shared/ui/design-classes.ts';
import type {
  FindingPart,
  LightCode,
  NamedDay,
  Picture,
  WordList,
} from '../findings/finding.ts';
import type { JournalDate } from '../journal-day.ts';
import type { WindowLight } from '../window-light.ts';
import { DayLink } from './day-link.tsx';
import { DayWindow } from './day-window.tsx';
import { NightPicture } from './finding-night.tsx';
import { WindowRows } from './finding-windows.tsx';

const windowLight: Readonly<Record<LightCode, WindowLight>> = {
  n: 'none',
  l: 'low',
  m: 'middle',
  h: 'high',
};

/** Particular days, each its own window and a link to its page. */
const NamedDays = ({
  days,
  today,
}: {
  readonly days: ReadonlyArray<NamedDay>;
  readonly today: JournalDate;
}) => (
  <ul className="flex flex-wrap gap-x-5 gap-y-6">
    {days.map((day) => (
      <li className="w-24" key={`${day.date} ${day.note}`}>
        <DayLink
          className={`group block ${focusRingClass}`}
          date={day.date}
          today={today}
          variant="text"
        >
          <DayWindow
            className="w-11"
            light={windowLight[day.light]}
            size="small"
            slats={day.slats}
            state={day.slats > 0 || day.light !== 'n' ? 'lit' : 'empty'}
          />
          <span className="mt-3 block font-medium text-ink text-sm underline-offset-4 group-hover:underline">
            {day.label}
          </span>
          <span className="block text-ink-muted text-xs">{day.note}</span>
        </DayLink>
      </li>
    ))}
  </ul>
);

/** Words in the face the journal is written in, each with what it rests on. */
const WordLists = ({ lists }: { readonly lists: ReadonlyArray<WordList> }) => (
  <div className="grid gap-x-12 gap-y-8 sm:grid-cols-2">
    {lists.map((list) => (
      <section key={list.heading}>
        <h5 className="font-medium text-ink text-sm">{list.heading}</h5>
        <p className="mt-1 text-ink-muted text-xs leading-relaxed">
          {list.caption}
        </p>
        <ul className="mt-3">
          {list.words.map(({ word, note }) => (
            <li
              className="flex flex-wrap items-baseline justify-between gap-x-4 border-border border-b py-2"
              key={word}
            >
              <span className="font-serif text-ink text-xl" lang="de">
                {word}
              </span>
              <span className="text-ink-muted text-xs tabular-nums">
                {note}
              </span>
            </li>
          ))}
        </ul>
      </section>
    ))}
  </div>
);

const PictureView = ({
  picture,
  today,
}: {
  readonly picture: Picture;
  readonly today: JournalDate;
}) => {
  switch (picture.kind) {
    case 'rows':
      return (
        <WindowRows rows={picture.rows} written={picture.written === true} />
      );
    case 'night':
      return <NightPicture picture={picture} />;
    case 'days':
      return <NamedDays days={picture.days} today={today} />;
    default:
      return <WordLists lists={picture.lists} />;
  }
};

export const FindingPartView = ({
  part,
  today,
}: {
  readonly part: FindingPart;
  readonly today: JournalDate;
}) => (
  <div>
    <h4 className="font-medium text-ink text-sm">{part.heading}</h4>
    <div className="mt-4">
      <PictureView picture={part.picture} today={today} />
    </div>
    <p
      className={`mt-3 text-ink-muted text-xs leading-relaxed ${readingMeasureClass}`}
    >
      {part.caption}
    </p>
  </div>
);
