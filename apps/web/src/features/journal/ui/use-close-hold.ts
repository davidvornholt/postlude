/**
 * Closing the day by pressing and holding, and the blind that comes down
 * while the press is held.
 *
 * A day is closed on purpose and once, so the press takes a moment: the bar
 * along the control fills while it is held, and a blind comes down over the
 * page with it. Let go early and the blind runs back up with nothing changed.
 * Held to the end, the blind closes, the day is closed behind it, and the
 * blind rises on the closed day. If closing fails, it rises on the day as it
 * was, beside the reason.
 *
 * A key cannot be asked to be held for a time (WCAG 2.1.1), so Enter or Space
 * closes the day with one press, and so does a press that assistive
 * technology makes for its user. The blind then runs down by itself, and
 * Escape stops it on the way.
 *
 * A reader who asks the system for less motion gets no blind. The bar still
 * fills under a held press, and the day changes the moment it is full.
 *
 * How far the hold has come is drawn straight onto the page, frame by frame,
 * and never passes through React, which would render the day sixty times a
 * second for it. React only learns which phase the hold is in.
 */

import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

/**
 * `holding` follows a pointer, `auto` runs down by itself after a key,
 * `returning` runs back up, `shut` waits on the server behind the closed
 * blind, and `rising` lifts the blind again.
 */
export type HoldPhase =
  | 'idle'
  | 'holding'
  | 'auto'
  | 'returning'
  | 'shut'
  | 'rising';

/** What draws the blind at a point of the hold, from 0, up, to 1, down. */
export type BlindHandle = {
  readonly draw: (progress: number) => void;
};

/** A press that asked the server to close the day, until the page has answered it. */
export type ClosePress = {
  /** Whether focus was on the control, so it can follow to what replaces it. */
  readonly focused: boolean;
  /** Whether a pointer held the control, rather than a key pressing it once. */
  readonly held: boolean;
};

/** How long a press is held. Long enough to be meant, short enough to wait for. */
const holdMs = 2200;
/** How long the blind takes when it runs down by itself. */
const autoMs = 1100;
/** How long the blind stays shut at the least, so its closing is seen. */
const beatMs = 380;
const riseMs = 900;
/** Running back takes longer the further the blind had come. */
const returnBaseMs = 240;
const returnSpanMs = 460;
/**
 * A press with a pointer ends in a click of its own, which is not a second
 * press. A click this soon after the pointer was last seen belongs to it.
 */
const pointerClickMs = 700;

type Ease = (t: number) => number;

const cubic = 3;
const easeOut: Ease = (t) => 1 - (1 - t) ** cubic;
const easeInOut: Ease = (t) =>
  t < 1 / 2 ? (2 * t) ** cubic / 2 : 1 - (2 - 2 * t) ** cubic / 2;
const linear: Ease = (t) => t;

/**
 * Whether the day changes without a blind. That is so for a reader who asks
 * for less motion, and wherever there is no way to ask or nothing to animate
 * with, such as a page rendered outside a browser.
 */
const staysStill = (): boolean =>
  typeof globalThis.requestAnimationFrame !== 'function' ||
  (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true);

const messages = {
  auto: 'Closing. Press Escape to stop.',
  early: 'You let go early, so the day is still open.',
  holding: 'Keep holding until the blind is down.',
  holdingStill: 'Keep holding until the bar is full.',
  stopped: 'Stopped. The day is still open.',
} as const;

type Parts = {
  readonly tileRef: RefObject<HTMLButtonElement | null>;
  readonly blindRef: RefObject<BlindHandle | null>;
};

/** The bar and the blind, and the one number that drives both. */
type Motion = {
  readonly progress: () => number;
  /**
   * Draws the blind at a point of the hold, and the bar as full as the hold
   * has come unless it is given its own value.
   */
  readonly paint: (progress: number, bar?: number) => void;
  /**
   * Moves the hold to a point over a time, then says so. The bar follows
   * unless it is held at a value.
   */
  readonly run: (move: {
    readonly to: number;
    readonly ms: number;
    readonly ease: Ease;
    readonly bar?: number;
    readonly done: () => void;
  }) => void;
  readonly stop: () => void;
};

const motionOf = ({ tileRef, blindRef }: Parts): Motion => {
  let progress = 0;
  let frame = 0;
  const paint: Motion['paint'] = (next, bar = next) => {
    progress = next;
    tileRef.current?.style.setProperty('--hold', String(bar));
    blindRef.current?.draw(staysStill() ? 0 : next);
  };
  return {
    paint,
    progress: () => progress,
    run: ({ to, ms, ease, bar, done }) => {
      cancelAnimationFrame(frame);
      const from = progress;
      const startedAt = performance.now();
      const step = (now: number) => {
        const t = ms <= 0 ? 1 : Math.min(1, (now - startedAt) / ms);
        paint(from + (to - from) * ease(t), bar);
        if (t < 1) {
          frame = requestAnimationFrame(step);
        } else {
          done();
        }
      };
      frame = requestAnimationFrame(step);
    },
    stop: () => cancelAnimationFrame(frame),
  };
};

type Report = {
  readonly phase: (phase: HoldPhase) => void;
  readonly message: (message: string | undefined) => void;
  /** Asks the server to close the day, after a press a pointer held or a key made. */
  readonly close: (held: boolean) => void;
};

/** The hold itself: which phase it is in, and what each press moves it to. */
type Hold = {
  readonly phase: () => HoldPhase;
  readonly canBegin: () => boolean;
  readonly begin: (kind: 'holding' | 'auto') => void;
  readonly giveUp: (why: string | undefined) => void;
  /** Closes the day with no hold and no blind. */
  readonly closeAtOnce: () => void;
  /** How long the shut blind still has to stay shut. */
  readonly beatLeft: () => number;
  readonly rise: () => void;
  /** The server has answered, so a bar left full by a still close is emptied. */
  readonly settle: () => void;
  readonly stop: () => void;
};

const holdOf = (motion: Motion, report: Report): Hold => {
  let phase: HoldPhase = 'idle';
  let shutAt = 0;
  const enter = (next: HoldPhase): void => {
    phase = next;
    report.phase(next);
  };
  const commit = (held: boolean): void => {
    report.message(undefined);
    if (staysStill()) {
      // The bar stays full until the server has answered.
      enter('idle');
    } else {
      shutAt = performance.now();
      enter('shut');
    }
    report.close(held);
  };
  return {
    beatLeft: () => Math.max(0, beatMs - (performance.now() - shutAt)),
    begin: (kind) => {
      const holdHint = staysStill() ? messages.holdingStill : messages.holding;
      report.message(kind === 'holding' ? holdHint : messages.auto);
      enter(kind);
      motion.paint(motion.progress());
      const left = 1 - motion.progress();
      motion.run({
        done: () => commit(kind === 'holding'),
        ease: kind === 'holding' ? linear : easeInOut,
        ms: (kind === 'holding' ? holdMs : autoMs) * left,
        to: 1,
      });
    },
    canBegin: () => phase === 'idle' || phase === 'returning',
    closeAtOnce: () => {
      report.message(undefined);
      report.close(false);
    },
    giveUp: (why) => {
      report.message(why);
      enter('returning');
      motion.run({
        done: () => enter('idle'),
        ease: easeOut,
        ms: returnBaseMs + returnSpanMs * motion.progress(),
        to: 0,
      });
    },
    phase: () => phase,
    rise: () => {
      enter('rising');
      // The control may still be there, when closing failed, and its bar is
      // empty again by the time it comes back into view.
      motion.run({
        bar: 0,
        done: () => enter('idle'),
        ease: easeInOut,
        ms: riseMs,
        to: 0,
      });
    },
    settle: () => {
      if (phase === 'idle') {
        motion.paint(0);
      }
    },
    stop: motion.stop,
  };
};

type TileHandlers = {
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onContextMenu: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  readonly onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => void;
  readonly onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void;
  readonly onPointerUp: (event: PointerEvent<HTMLButtonElement>) => void;
};

const handlersOf = (hold: Hold): TileHandlers => {
  let pointerSeen = Number.NEGATIVE_INFINITY;
  return {
    onClick: () => {
      const afterPointer = performance.now() - pointerSeen < pointerClickMs;
      if (afterPointer || !hold.canBegin()) {
        return;
      }
      if (staysStill()) {
        hold.closeAtOnce();
      } else {
        hold.begin('auto');
      }
    },
    // A long press on a touch screen would otherwise open the menu.
    onContextMenu: (event) => event.preventDefault(),
    onKeyDown: (event) => {
      if (event.key === 'Escape' && hold.phase() === 'auto') {
        event.preventDefault();
        hold.giveUp(messages.stopped);
      }
    },
    onPointerCancel: () => {
      pointerSeen = performance.now();
      if (hold.phase() === 'holding') {
        hold.giveUp(undefined);
      }
    },
    onPointerDown: (event) => {
      if (event.button !== 0 || !event.isPrimary) {
        return;
      }
      pointerSeen = performance.now();
      if (!hold.canBegin()) {
        return;
      }
      // The press stays this control's own wherever the pointer drifts, so
      // letting go beside it still ends the hold.
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // A press made by a script has no pointer to hold on to, and is
        // followed without one.
      }
      hold.begin('holding');
    },
    onPointerUp: () => {
      pointerSeen = performance.now();
      if (hold.phase() === 'holding') {
        hold.giveUp(messages.early);
      }
    },
  };
};

type CloseHoldOptions = {
  /** True while the server is closing the day. */
  readonly closing: boolean;
  readonly onClose: () => void;
};

export type CloseHold = {
  readonly phase: HoldPhase;
  /** What to say about the hold under the control, if anything. */
  readonly message: string | undefined;
  readonly tileRef: RefObject<HTMLButtonElement | null>;
  readonly blindRef: RefObject<BlindHandle | null>;
  /**
   * The press that closed the day from this page, for whoever shows the
   * closed day to take: it tells a day closed here from one that arrives
   * closed.
   */
  readonly closePressRef: RefObject<ClosePress | undefined>;
  readonly tileHandlers: TileHandlers;
};

export const useCloseHold = ({
  closing,
  onClose,
}: CloseHoldOptions): CloseHold => {
  const [phase, setPhase] = useState<HoldPhase>('idle');
  const [message, setMessage] = useState<string>();
  const tileRef = useRef<HTMLButtonElement>(null);
  const blindRef = useRef<BlindHandle>(null);
  const closePressRef = useRef<ClosePress | undefined>(undefined);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  const { hold, tileHandlers } = useMemo(() => {
    const made = holdOf(motionOf({ blindRef, tileRef }), {
      close: (held) => {
        closePressRef.current = {
          focused: document.activeElement === tileRef.current,
          held,
        };
        closeRef.current();
      },
      message: setMessage,
      phase: setPhase,
    });
    return { hold: made, tileHandlers: handlersOf(made) };
  }, []);

  // The blind rises once the server has answered and the beat has passed,
  // whether the day is now closed or closing failed.
  useEffect(() => {
    if (phase !== 'shut' || closing) {
      return;
    }
    const timer = setTimeout(hold.rise, hold.beatLeft());
    return () => clearTimeout(timer);
  }, [phase, closing, hold]);

  // Without a blind the bar stays full while the server works, and empties
  // again if closing failed and the control is still there. A press that
  // closed nothing is forgotten either way.
  useEffect(() => {
    if (!closing) {
      closePressRef.current = undefined;
      hold.settle();
    }
  }, [closing, hold]);

  useEffect(() => hold.stop, [hold]);

  return { blindRef, closePressRef, message, phase, tileHandlers, tileRef };
};
