/**
 * A part of a day, as a row of its room.
 *
 * Every part is laid out the same way: its name in a narrow column at the
 * left, and what it holds in a column beside it that is never wider than a
 * line of writing reads well. The names stand under each other down the room,
 * so the eye finds a part by its place and the name itself can stay quiet. On
 * a wide screen the pair is set in from the frame's edge, so the writing sits
 * near the middle of the room. On a phone the name stands above its part.
 *
 * On a closed day a part folds to one line: what it holds in a few words, and
 * a chevron that opens it in place (`RowFoldLine`). Words on the line that the
 * part itself begins with give way once it is open (`FoldedWords`).
 *
 * One part, the day report, is not the writer's own and is set apart from the
 * room: its row sinks into a panel that reaches a little past both columns
 * (`PanelRow`).
 */

import { ChevronDown } from 'lucide-react';
import { type ReactNode, useId } from 'react';

import { focusRingClass } from '#/shared/ui/design-classes.ts';
import { PageFrame } from '#/shared/ui/page-frame.tsx';

/** How far the name stands below its row's top, so it sits level with what is beside it. */
const labelOffset = {
  /** Beside a line of text. */
  text: 'md:pt-0.5',
  /** Beside the day's title. */
  title: 'md:pt-6',
  /** Beside a line as high as a control, centred on it. */
  control: 'md:flex md:min-h-11 md:items-center',
} as const;

type LabelOffset = keyof typeof labelOffset;

type RowGridProps = {
  /** What stands in the name's column: the row's heading, or nothing. */
  readonly label: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
};

/** The two columns, no wider than the name and a line of writing together. */
const RowGrid = ({ label, children, className = '' }: RowGridProps) => (
  <div
    className={`grid grid-cols-1 md:max-w-[50.5rem] md:grid-cols-[10.5rem_minmax(0,40rem)] ${className}`}
  >
    <div className="min-w-0 md:pr-4">{label}</div>
    <div className="min-w-0">{children}</div>
  </div>
);

/** Sets a row in from the frame's edge on a wide screen. */
const rowInset = 'lg:ml-36';

/** The two columns of a row, inside the page's frame. */
export const RowColumns = (props: RowGridProps) => (
  <PageFrame>
    <div className={rowInset}>
      <RowGrid {...props} />
    </div>
  </PageFrame>
);

/**
 * A row that can sink into a panel of its own. The panel reaches past the
 * columns by its padding, so the row's name and content stay in line with the
 * rows around it, and on a phone it runs edge to edge. What is given as
 * `below` spans both columns inside the panel.
 *
 * Wide, the panel's background reaches out to the window's edges, as the
 * report's wide timeline puts it (`use-timeline-width.ts`), while its content keeps its
 * place, so the timeline never runs off the panel onto the room.
 */
export const PanelRow = ({
  sunken,
  wide,
  below,
  ...grid
}: RowGridProps & {
  readonly sunken: boolean;
  readonly wide: boolean;
  readonly below?: ReactNode;
}) => (
  <PageFrame>
    <div className={rowInset}>
      <div
        className="group/panel relative -mx-5 px-5 sm:-mx-7 sm:px-7 md:max-w-[54rem]"
        data-wide-panel={true}
      >
        <div
          aria-hidden={true}
          className={`absolute inset-y-0 left-0 w-full transition-colors duration-200 ease-standard group-data-timeline-moving/panel:motion-safe:transition-[left,width,background-color] group-data-timeline-moving/panel:motion-safe:duration-300 motion-reduce:transition-none ${sunken ? 'bg-room-sunken' : ''} ${wide ? 'lg:left-(--panel-shift) lg:w-(--panel-wide)' : ''}`}
        />
        {/* Positioned after the background, so it paints over it without a stacking context of its own, which would keep a mark's card under what follows the panel. */}
        <div className="relative">
          <RowGrid {...grid} />
          {below}
        </div>
      </div>
    </div>
  </PageFrame>
);

/** What stands where a row's name does without being a heading, such as how far the day is from today. */
export const RowNote = ({
  offset = 'text',
  children,
}: {
  readonly offset?: LabelOffset;
  readonly children: ReactNode;
}) => (
  <p
    className={`pb-2 font-medium text-ink-muted text-sm md:pb-0 ${labelOffset[offset]}`}
  >
    {children}
  </p>
);

/** The name of a row: small and muted, in the same place on every row. */
export const RowHeading = ({
  id,
  offset = 'text',
  children,
}: {
  readonly id: string;
  readonly offset?: LabelOffset;
  readonly children: ReactNode;
}) => (
  <h2
    className={`pb-2 font-medium text-ink-muted text-sm md:pb-0 ${labelOffset[offset]}`}
    id={id}
  >
    {children}
  </h2>
);

export const DayRow = ({
  title,
  offset,
  children,
}: {
  readonly title: string;
  readonly offset?: LabelOffset;
  readonly children: ReactNode;
}) => {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <RowColumns
        // A row that opens on a line as high as a control keeps the pitch of
        // the rows around it, whose lines are a line of text high.
        className={offset === 'control' ? 'py-2.5' : 'py-5'}
        label={
          <RowHeading id={headingId} offset={offset}>
            {title}
          </RowHeading>
        }
      >
        {children}
      </RowColumns>
    </section>
  );
};

/**
 * The chevron that opens a folded row and folds it again. Its target is the
 * whole line it ends, so a press anywhere on the line works; the line has to
 * be `relative` for that. The name says what the press does, because the
 * chevron alone says it only to someone who sees it turn.
 */
export const RowFoldToggle = ({
  open,
  controls,
  show,
  hide,
  onToggle,
}: {
  readonly open: boolean;
  /** The id of what the press opens. */
  readonly controls: string;
  /** The names of the two presses, such as "Show the evening". */
  readonly show: string;
  readonly hide: string;
  readonly onToggle: () => void;
}) => (
  <button
    aria-controls={controls}
    aria-expanded={open}
    aria-label={open ? hide : show}
    className={`group/fold -mr-3 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center text-ink-muted transition-colors duration-150 ease-standard after:absolute after:inset-0 hover:text-ink motion-reduce:transition-none ${focusRingClass}`}
    onClick={onToggle}
    type="button"
  >
    <ChevronDown
      className={`size-4 transition-transform duration-300 ease-standard motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
    />
  </button>
);

/**
 * The words that stand for a part on its line while it is folded. The open
 * part shows them itself, so they fade out as it opens rather than being read
 * twice. They keep their place, so what stands beside them on the line, such
 * as a word count, does not move.
 */
export const FoldedWords = ({
  open,
  className = '',
  lang,
  children,
}: {
  /** Whether the part is open. */
  readonly open: boolean;
  readonly className?: string;
  readonly lang?: string;
  readonly children: ReactNode;
}) => (
  <p
    className={`min-w-0 flex-1 truncate transition-[opacity,visibility] duration-300 ease-standard motion-reduce:transition-none ${open ? 'invisible opacity-0' : ''} ${className}`}
    lang={lang}
  >
    {children}
  </p>
);

/**
 * A folded row's line: what the row holds in a few words, then its chevron.
 * The words keep to one line and are cut where the line ends.
 */
export const RowFoldLine = ({
  children,
  toggle,
}: {
  readonly children: ReactNode;
  readonly toggle: ReactNode;
}) => (
  <div className="relative flex min-h-11 items-center gap-4">
    <div className="flex min-w-0 flex-1 items-baseline gap-4">{children}</div>
    {toggle}
  </div>
);
