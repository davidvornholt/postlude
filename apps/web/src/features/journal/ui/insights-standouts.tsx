/**
 * What stands out: the three findings that lie furthest from "about the
 * same", side by side, each with its answer as the heading and one picture.
 *
 * The page chooses them, so it says how, and it says that a pattern is not a
 * cause, because three findings set large invite being read as advice.
 */

import { useId } from 'react';

import { readingMeasureClass } from '#/shared/ui/design-classes.ts';

import type { Finding } from '../findings/finding.ts';
import type { InsightsView } from '../insights-view.ts';
import type { JournalDate } from '../journal-day.ts';
import { FindingPartView } from './finding-picture.tsx';

const Standout = ({
  finding,
  today,
}: {
  readonly finding: Finding;
  readonly today: JournalDate;
}) => {
  const part = finding.parts[finding.headlinePart];
  // Under a headline that is not the answer, the answer is what gives it its
  // place; under the answer, the further sentences do.
  const beside =
    finding.headline === finding.answer ? finding.detail : finding.answer;
  return (
    <li className="flex flex-col">
      <p className="text-ink-muted text-sm">{finding.question}</p>
      <h3 className="mt-2 text-balance text-ink text-xl leading-snug">
        {finding.headline}
      </h3>
      {beside === '' ? null : (
        <p className="mt-3 text-ink-muted text-sm leading-relaxed">{beside}</p>
      )}
      {part === undefined ? null : (
        <div className="mt-6 lg:mt-auto lg:pt-6">
          <FindingPartView part={part} today={today} />
        </div>
      )}
    </li>
  );
};

export const InsightsStandouts = ({
  view,
}: {
  readonly view: InsightsView;
}) => {
  const headingId = useId();
  const standouts = view.standouts.flatMap((id) => {
    const finding = view.findings.find((item) => item.id === id);
    return finding === undefined ? [] : [finding];
  });
  return (
    <section aria-labelledby={headingId}>
      <h2 className="text-ink-muted text-sm" id={headingId}>
        What stands out
      </h2>
      {standouts.length === 0 ? (
        <p className={`mt-4 text-ink ${readingMeasureClass}`}>
          Nothing lies far enough from the usual to stand out here. Every
          question is answered below.
        </p>
      ) : (
        <>
          <ul
            // Three columns however many stand out, so a finding is set at
            // the same measure in every range.
            className="mt-5 grid gap-x-14 gap-y-12 md:grid-cols-2 lg:grid-cols-3"
          >
            {standouts.map((finding) => (
              <Standout finding={finding} key={finding.id} today={view.today} />
            ))}
          </ul>
          <p
            className={`mt-10 text-ink-muted text-xs leading-relaxed ${readingMeasureClass}`}
          >
            The page chose these from everything below: the findings that lie
            furthest from “about the same”, among those that rest on enough
            days. A pattern here is not a cause.
          </p>
        </>
      )}
    </section>
  );
};
