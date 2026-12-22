/**
 * "Go to date" in the line under a month's name, and the panel it opens over
 * the front (`date-picker-panel.tsx`).
 *
 * The panel is not modal. It closes on Escape, on a press beside it and when
 * focus moves on past it, so it never covers the window that has focus.
 */

import { type ComponentProps, useEffect, useId, useRef, useState } from 'react';

import { Button } from '#/shared/ui/action.tsx';
import { DatePickerPanel } from './date-picker-panel.tsx';

export const DatePicker = ({
  onGo,
  ...journal
}: ComponentProps<typeof DatePickerPanel>) => {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const holderRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeToTrigger = () => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!open) {
      return;
    }
    const leave = (event: Event) => {
      if (!holderRef.current?.contains(event.target as Node | null)) {
        setOpen(false);
      }
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.isComposing) {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('pointerdown', leave);
    document.addEventListener('focusin', leave);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', leave);
      document.removeEventListener('focusin', leave);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  return (
    <div ref={holderRef}>
      <Button
        aria-controls={open ? panelId : undefined}
        aria-expanded={open}
        className={open ? 'text-ink' : ''}
        onClick={() => setOpen(!open)}
        ref={triggerRef}
        variant="quiet"
      >
        Go to date
      </Button>
      {open ? (
        // It hangs from the calendar's header, which is as wide as the front.
        <div
          className="absolute top-full left-0 z-10 mt-2 w-full max-w-[42rem] border border-border-strong bg-surface-sunken p-4 text-base text-ink sm:p-5"
          id={panelId}
        >
          <DatePickerPanel
            {...journal}
            onGo={(target) => {
              closeToTrigger();
              onGo(target);
            }}
          />
        </div>
      ) : null}
    </div>
  );
};
