/**
 * One rating of the day: its name, then three answers side by side.
 *
 * Each answer is a small window: dark glass on a sill, with a strip of its
 * light along the bottom, umber, ochre or gold, the same three lights every
 * rating shares and Insights draws the same answer in. Chosen, the whole
 * window fills with that light, so the day's answers read as lit windows. The
 * low end is umber rather than the critical red, because a drained day is not
 * a mistake to correct. An answer keeps its words either way, so the choice
 * never rests on colour alone, and focus is an outline in the ink around the
 * window, which no fill can be taken for.
 *
 * The answers are native radio buttons, so the arrow keys move between them
 * and a screen reader names the group and the choice, and each one wears its
 * label as a target wide enough for a thumb.
 */

import { memo, useCallback, useEffect, useId, useRef } from 'react';

import type { RatingOption, RatingStep } from '../evening-labels.ts';

type RatingScaleProps<Value extends string> = {
  readonly legend: string;
  readonly options: ReadonlyArray<RatingOption<Value>>;
  readonly value: Value | null;
  readonly onChange: (value: Value) => void;
  /** A closed day keeps its ratings on show without letting them change. */
  readonly disabled: boolean;
};

const choiceClass = [
  'relative flex h-12 min-w-0 cursor-pointer select-none items-center bg-pane px-3.5 font-medium text-[0.9375rem] text-on-pane',
  'transition-colors duration-200 ease-standard motion-reduce:transition-none',
  // The sill the window stands on, a little wider than the glass.
  'before:absolute before:-inset-x-1 before:top-full before:h-[3px] before:bg-sill',
  // The strip of light, which rises a little under the pointer.
  'after:absolute after:inset-x-0 after:bottom-0 after:h-[5px] after:transition-[height] after:duration-150 after:ease-standard hover:after:h-2 motion-reduce:after:transition-none',
  // The outline stands clear of the sill.
  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[6px] has-[:focus-visible]:outline-ink',
  'has-[:disabled]:cursor-default has-[:disabled]:hover:after:h-[5px]',
  'has-[:disabled:not(:checked)]:text-on-pane-muted',
].join(' ');

/**
 * The light of each step: the strip along the bottom, and the fill and the
 * ink a chosen answer takes. Written out for each step so the stylesheet
 * holds every class.
 */
const lightClass: Readonly<Record<RatingStep, string>> = {
  low: 'after:bg-rating-low has-[:checked]:bg-rating-low has-[:checked]:text-on-rating-low',
  middle:
    'after:bg-rating-middle has-[:checked]:bg-rating-middle has-[:checked]:text-on-rating-middle',
  high: 'after:bg-rating-high has-[:checked]:bg-rating-high has-[:checked]:text-on-rating-high',
};

type ChoicesProps = {
  readonly name: string;
  readonly options: ReadonlyArray<RatingOption<string>>;
  readonly value: string | null;
  readonly onChoose: (value: string) => void;
};

/**
 * The answers, drawn again only when the answer itself changes. React writes
 * each radio's name back on every render, and when that happens while an
 * answer of a scale with none chosen has focus, Chromium's next Tab stops on
 * the scale's second answer instead of leaving it. A save draws the page
 * again while the writer may be on a scale, so the answers must not take part.
 */
const Choices = memo(function RatingChoices({
  name,
  options,
  value,
  onChoose,
}: ChoicesProps) {
  return (
    <div className="clear-left grid grid-cols-3 gap-3 pt-2 pb-[3px] sm:gap-4">
      {options.map((option) => (
        <label
          className={[choiceClass, lightClass[option.step]].join(' ')}
          key={option.value}
        >
          <input
            checked={value === option.value}
            className="sr-only appearance-none"
            name={name}
            onChange={() => onChoose(option.value)}
            type="radio"
            value={option.value}
          />
          {option.label}
        </label>
      ))}
    </div>
  );
});

export const RatingScale = <Value extends string>({
  legend,
  options,
  value,
  onChange,
  disabled,
}: RatingScaleProps<Value>) => {
  const nameId = useId();
  // The latest options and handler, so the answers keep one handler and
  // aren't drawn again when the page around them is (`Choices`).
  const latestRef = useRef({ options, onChange });
  useEffect(() => {
    latestRef.current = { options, onChange };
  });
  const choose = useCallback((chosen: string) => {
    const option = latestRef.current.options.find(
      (candidate) => candidate.value === chosen,
    );
    if (option !== undefined) {
      latestRef.current.onChange(option.value);
    }
  }, []);
  return (
    <fieldset className="flow-root pt-5" disabled={disabled}>
      {/* A floated legend is laid out like any other block, below the
          fieldset's padding rather than in its border. */}
      <legend className="float-left pr-3 font-medium text-ink">{legend}</legend>
      <Choices
        name={nameId}
        onChoose={choose}
        options={options}
        value={value}
      />
    </fieldset>
  );
};
