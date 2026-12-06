import type { ComponentProps } from 'react';

type PageFrameProps = ComponentProps<'div'> & {
  readonly as?: 'div' | 'header' | 'section';
};

/**
 * The inset every page shares with the bar at the top. It is wide, because a
 * month of windows and a row of findings use the width, and a part that is
 * read or written keeps its own narrower measure inside it. Full-width grounds
 * stay outside the frame.
 */
export const PageFrame = ({
  as: Tag = 'div',
  className = '',
  ...props
}: PageFrameProps) => (
  <Tag
    {...props}
    className={`mx-auto w-full max-w-[80rem] px-5 sm:px-12 ${className}`}
  />
);
