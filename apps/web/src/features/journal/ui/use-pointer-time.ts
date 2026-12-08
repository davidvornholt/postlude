/**
 * Where a mouse or pen rests over the timeline's tracks, in percent of the
 * axis, so the axis can show the time under it, such as the time of a line
 * that runs down through the rows. A touch shows none, since a finger rests
 * on nothing, and neither does a pointer over the rows' labels.
 */

import { useEffect, useState } from 'react';

const percent = 100;

export const usePointerTime = (
  drawing: HTMLElement | null,
): number | undefined => {
  const [share, setShare] = useState<number>();

  useEffect(() => {
    if (drawing === null) {
      return;
    }
    const move = (event: PointerEvent): void => {
      if (event.pointerType === 'touch') {
        return;
      }
      const rect = drawing
        .querySelector('[data-track]')
        ?.getBoundingClientRect();
      const x = event.clientX - (rect?.left ?? 0);
      setShare(
        rect === undefined || rect.width === 0 || x < 0 || x > rect.width
          ? undefined
          : (x / rect.width) * percent,
      );
    };
    const leave = (): void => setShare(undefined);
    drawing.addEventListener('pointermove', move);
    drawing.addEventListener('pointerleave', leave);
    return () => {
      drawing.removeEventListener('pointermove', move);
      drawing.removeEventListener('pointerleave', leave);
    };
  }, [drawing]);

  return share;
};
