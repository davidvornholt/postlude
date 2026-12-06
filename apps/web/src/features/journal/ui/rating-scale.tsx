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
 *
 * An optional rating is cleared by choosing its answer again, with a press or
 * with Space, so undoing a choice adds no control that appears and moves the
 * page under the pointer. The cleared answer is a radio button that is no
 * longer checked, which is what a screen reader then says about it.
 */

import { useId } from 'react';

import type { RatingOption, RatingStep } from '../evening-labels.ts';

type RatingScaleProps<Value extends string> = {
  readonly legend: string;
  /** Said under the choices, such as that the rating is optional. */
  readonly hint?: string;
  readonly options: ReadonlyArray<RatingOption<Value>>;
  readonly value: Value | null;
  readonly onChange: (value: Value) => void;
  /** A closed day keeps its ratings on show without letting them change. */
  readonly disabled: boolean;
  /** Given for an optional rating: choosing the chosen answer clears it. */
  readonly onClear?: () => void;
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

export const RatingScale = <Value extends string>({
  legend,
  hint,
  options,
  value,
  onChange,
  disabled,
  onClear,
}: RatingScaleProps<Value>) => {
  const nameId = useId();
  const hintId = useId();
  return (
    <fieldset
      aria-describedby={hint === undefined ? undefined : hintId}
      className="flow-root pt-5"
      disabled={disabled}
    >
      {/* The name floats, so what is said about it can follow on its line. */}
      <legend className="float-left pr-3 font-medium text-ink">{legend}</legend>
      {hint === undefined ? null : (
        <p
          className="text-ink-muted text-sm leading-6 max-sm:clear-left"
          id={hintId}
        >
          {hint}
        </p>
      )}
      <div className="clear-left grid grid-cols-3 gap-3 pt-2 pb-[3px] sm:gap-4">
        {options.map((option) => (
          <label
            className={[choiceClass, lightClass[option.step]].join(' ')}
            key={option.value}
          >
            <input
              checked={value === option.value}
              className="sr-only appearance-none"
              name={nameId}
              onChange={() => onChange(option.value)}
              // A press on the chosen answer changes nothing a radio button
              // reports, so it is caught as a press instead.
              onClick={() => {
                if (value === option.value) {
                  onClear?.();
                }
              }}
              // Chromium and WebKit send no press when Space lands on a
              // checked radio button, so Space on the chosen answer clears it
              // here. The key's default is cancelled so that a browser which
              // would press it as well cannot choose the answer again, and a
              // held key's repeats are cancelled for the same reason: any of
              // them would choose the just-cleared answer when the key is let go.
              onKeyDown={(event) => {
                if (event.key !== ' ' || onClear === undefined) {
                  return;
                }
                if (event.repeat) {
                  event.preventDefault();
                } else if (value === option.value) {
                  event.preventDefault();
                  onClear();
                }
              }}
              type="radio"
              value={option.value}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
};
