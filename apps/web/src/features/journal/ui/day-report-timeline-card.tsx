/**
 * The card of a mark, or of the name of a task or an area, on the timeline:
 * its title, its lines and its list. Where it goes is in
 * `use-placed-card.ts`.
 */

import type { CardList, TimelineCard } from '../day-report-timeline-cards.ts';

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
      // eslint-disable-next-line react/no-array-index-key -- two entries may name the same window.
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

export const CardBody = ({ card }: { readonly card: TimelineCard }) => (
  <>
    <p className="font-semibold">{card.title}</p>
    {card.lines.map((line, lineIndex) => (
      // eslint-disable-next-line react/no-array-index-key -- two pull requests may share a title.
      <p className="opacity-85" key={lineIndex}>
        {line}
      </p>
    ))}
    {card.list === undefined ? null : <CardListView list={card.list} />}
  </>
);
