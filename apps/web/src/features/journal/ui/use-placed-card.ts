/** Where the card of a mark or a name goes on the timeline, and the ring around it. */

import { useLayoutEffect } from 'react';

const cardGapPx = 6;
const ringPx = 3;

/**
 * Where a card goes in the drawing. A mark's goes under its row, below its
 * middle. Under the row rather than the mark, so the card of a moment never
 * covers the moments in the lanes below it. A name's goes beside it over the
 * tracks, so the pointer can run down the names without meeting a card, or
 * under it where the tracks leave it too little room.
 */
const placeOfCard = (
  frame: DOMRect,
  mark: Element,
  card: HTMLElement,
): { readonly left: number; readonly top: number } => {
  const box = mark.getBoundingClientRect();
  const room = Math.max(0, frame.width - card.offsetWidth);
  if (mark.hasAttribute('data-name')) {
    const beside = box.right - frame.left + cardGapPx;
    return beside <= room
      ? { left: beside, top: box.top - frame.top }
      : { left: 0, top: box.bottom - frame.top + cardGapPx };
  }
  const middle = box.left + box.width / 2 - frame.left;
  const track = mark.closest('[data-track]') ?? mark;
  return {
    left: Math.min(Math.max(0, middle - card.offsetWidth / 2), room),
    top: track.getBoundingClientRect().bottom - frame.top + cardGapPx,
  };
};

/** Puts the card where `placeOfCard` says, and the ring around its mark or name. */
export const usePlacedCard = (
  drawing: HTMLDivElement | null,
  card: HTMLDivElement | null,
  ring: HTMLSpanElement | null,
  markId: string | undefined,
): void => {
  useLayoutEffect(() => {
    const mark =
      markId === undefined
        ? null
        : drawing?.querySelector(`[data-mark="${markId}"]`);
    if (drawing === null || card === null || ring === null || !mark) {
      return;
    }
    const frame = drawing.getBoundingClientRect();
    const box = mark.getBoundingClientRect();
    const { left, top } = placeOfCard(frame, mark, card);
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
    ring.style.left = `${box.left - frame.left - ringPx}px`;
    ring.style.top = `${box.top - frame.top - ringPx}px`;
    ring.style.width = `${box.width + 2 * ringPx}px`;
    ring.style.height = `${box.height + 2 * ringPx}px`;
  });
};
