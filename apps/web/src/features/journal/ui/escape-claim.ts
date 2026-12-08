/**
 * A card or a tip that Escape closed takes the Escape, so the day doesn't
 * also go back to its month (`day-header.tsx`). An open dialog closes on the
 * same Escape, and a taken one would keep it open, so the Escape stays free
 * while a dialog is open. The day leaves it alone then anyway.
 */
export const claimEscape = (event: { preventDefault: () => void }): void => {
  if (document.querySelector('dialog[open]') === null) {
    event.preventDefault();
  }
};
