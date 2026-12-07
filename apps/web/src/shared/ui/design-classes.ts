/**
 * Small typography and focus utilities shared across unrelated elements.
 * Repeated controls and layout belong to components, including PageFrame.
 *
 * These carry shape, and callers add the colour a state needs. The one colour
 * held here is the focus ring's, which is fixed because no caller re-colours it:
 * two utilities that set the same property are ordered by the generated
 * stylesheet, never by a `class` attribute, so a shared recipe can only hold a
 * colour that nothing downstream has to override.
 */

/**
 * The title of a page, such as a day's date, a month or a year: Signika at its
 * lightest weight and set large, so the page is named by its size and not by
 * its boldness.
 */
export const pageTitleClass =
  'font-light text-4xl leading-none tracking-tight sm:text-5xl';

/**
 * The name of a part of a page, such as the morning or the end of the day: a
 * small label in the muted ink. A part is told from its neighbours by the
 * room above it and by this label standing in the same place each time, so
 * the label itself can stay quiet beside the writing it names.
 */
export const sectionHeadingClass = 'font-medium text-sm';

/**
 * A small label: a field's name, a note's source, a quiet action. It keeps the
 * sentence case it is written in, because a page where every label is set in
 * capitals makes each one shout at the same volume as the writing it frames.
 */
export const eyebrowClass = 'text-sm';

/**
 * Focus is an outline in the ink of the ground it is on. The lights of a
 * window are fills, and an action is a fill too, so an outline never reads as
 * either, and the ink clears 3:1 on the wall, in the room and beside a lit
 * window in both schemes.
 */
export const focusRingClass =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

/**
 * The focus outline of a part that is written in. It stands further out than
 * a control's, so it reads as a frame around the page being written and the
 * first letter of a line does not touch it.
 */
export const writingFocusRingClass =
  'focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-ink';

/**
 * The measure text is read and written at: roughly 65 characters, which is a
 * comfortable line for a long evening entry and much shorter than the frame.
 * It sits at the left of its column rather than centred in it, so a paragraph
 * begins on the same line as the heading above it.
 */
export const readingMeasureClass = 'max-w-prose';
