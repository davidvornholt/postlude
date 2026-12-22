/**
 * The card of a mark, or of the name of a task or an area, on the timeline:
 * its title, the user's time beside the agents' as a thick bar and a thin
 * line, as the drawing draws them, its lines and its list. Where it goes is in
 * `use-placed-card.ts`.
 */

import { minutesText } from '../day-report-format.ts';
import {
  type CardList,
  type CardTimes,
  lengthText,
  type TimelineCard,
} from '../day-report-timeline-cards.ts';
import { percentText } from './day-report-timeline-classes.ts';

const percent = 100;

/**
 * A card's list, such as what was in front in a stretch: each entry's name and
 * detail on the left, cut to two lines, and its time on the right.
 */
const CardListView = ({ list }: { readonly list: CardList }) => (
  <div className="mt-2">
    {list.heading === undefined ? null : (
      <p className="font-semibold opacity-85">{list.heading}</p>
    )}
    {list.entries.map((entry, entryIndex) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: two entries may name the same window.
      <div className="flex gap-4" key={entryIndex}>
        <p className="line-clamp-2 min-w-0 flex-1 break-words">
          {entry.name}
          {entry.detail === undefined ? null : (
            <span className="opacity-70"> · {entry.detail}</span>
          )}
        </p>
        {entry.time === undefined ? null : (
          <p className="shrink-0 tabular-nums opacity-85">{entry.time}</p>
        )}
      </div>
    ))}
  </div>
);

/** The user's time and the agents' to one scale, the longer across the whole width. */
const CardTimesView = ({ times }: { readonly times: CardTimes }) => {
  const longest = Math.max(times.yours, times.agents);
  return (
    <div className="mt-1 grid min-w-56 grid-cols-[auto_auto_minmax(3rem,1fr)] items-center gap-x-2.5 tabular-nums">
      {(
        [
          ['You', minutesText(times.yours), times.yours, 'h-2.5'],
          ['Agents', lengthText(times.agents), times.agents, 'h-1'],
        ] as const
      ).map(([who, text, minutes, height]) => (
        <div className="contents" key={who}>
          <span>{who}</span>
          <span>{text}</span>
          <span
            className={`bg-background forced-colors:bg-[CanvasText] ${height}`}
            // biome-ignore lint/nursery/noInlineStyles: a bar's length is data.
            style={{ width: percentText((minutes / longest) * percent) }}
          />
        </div>
      ))}
    </div>
  );
};

export const CardBody = ({ card }: { readonly card: TimelineCard }) => (
  <>
    <p className="font-semibold">{card.title}</p>
    {card.times === undefined ? null : <CardTimesView times={card.times} />}
    {card.lines.map((line, lineIndex) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: two pull requests may share a title.
      <p className="opacity-85" key={lineIndex}>
        {line}
      </p>
    ))}
    {card.list === undefined ? null : <CardListView list={card.list} />}
  </>
);
