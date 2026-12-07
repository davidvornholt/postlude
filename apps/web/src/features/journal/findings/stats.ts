/**
 * The arithmetic the findings share, and the rules that keep them honest.
 *
 * A comparison needs `minimumGroup` days on each side. With fewer, two groups
 * differ by chance more often than not, so the finding says there are too few
 * days instead of a number.
 *
 * A difference is only said to be one when it passes three tests. It is large
 * against how much the days vary anyway (`smallEffect`). It is large enough
 * to matter in its own unit, which each finding sets as its floor. And it is
 * wider than chance alone would often make it with this many days: `plainBar`
 * standard errors for a comparison the page always makes, and more where the
 * page picks the widest gap out of many, because the widest of many is wide
 * by chance (`extremesBar` among the weekdays, `manyBar` among the months and
 * among words).
 * Where a median stands for a group, the means have to pass the same test.
 *
 * Anything less is not a difference, and there are two ways to fall short. Two
 * groups that lie close together are "about the same". Two that lie far apart
 * (`wideEffect`) on too few days to rule out chance are `unclear`: saying they
 * are the same would claim as much as saying they differ, so the sentence
 * says that the days are too few to tell. The widest gap among several groups
 * is wide by chance, so there the sentence says that no group stands out.
 *
 * Strength ranks findings against each other. It is the size of the
 * difference in units of the days' own spread, scaled down while the smaller
 * group is short of `fullWeightDays`, so 9 days never outrank 60.
 */

/** A group needs this many days before it is compared with another. */
export const minimumGroup = 8;

/** A range's own few days need this many before they are set against the usual. */
export const minimumRecent = 3;

/** Below this many spreads, two groups read as about the same. */
const smallEffect = 0.25;

/** From this many spreads, a gap is too wide to call two groups the same. */
const wideEffect = 0.5;

/** Standard errors a gap has to be wide, for a comparison made once. */
const plainBar = 2.5;

/** The same for the widest gap among a handful of groups, such as weekdays. */
const extremesBar = 3.2;

/** The same for the widest gap among more groups than that, or among words. */
export const manyBar = 3.7;

/** The most groups that still count as a handful. */
const handful = 7;

/** A share has to differ by this much of all days before it is said to. */
const shareFloor = 0.1;

const fullWeightDays = 40;
const strongestEffect = 1.5;
const half = 0.5;

/** A gap picked as the widest of several counts for less than one looked for. */
const pickedWeight = 0.6;

export const sum = (values: ReadonlyArray<number>): number =>
  values.reduce((total, value) => total + value, 0);

export const mean = (values: ReadonlyArray<number>): number =>
  values.length === 0 ? 0 : sum(values) / values.length;

/** The value a share of the way through the sorted values. */
export const quantile = (
  values: ReadonlyArray<number>,
  share: number,
): number => {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((first, second) => first - second);
  const position = (sorted.length - 1) * share;
  const lower = Math.floor(position);
  const below = sorted[lower] ?? 0;
  const above = sorted[Math.ceil(position)] ?? below;
  return below + (above - below) * (position - lower);
};

export const median = (values: ReadonlyArray<number>): number =>
  quantile(values, half);

const squaredSpread = (values: ReadonlyArray<number>): number => {
  const centre = mean(values);
  return sum(values.map((value) => (value - centre) ** 2));
};

const strengthOf = (effect: number, smallest: number): number =>
  Math.min(Math.abs(effect), strongestEffect) *
  Math.sqrt(Math.min(smallest, fullWeightDays) / fullWeightDays);

/**
 * A gap in units of the days' own spread. Two groups that each hold one value
 * throughout have no spread, and any gap between them is as wide as can be.
 */
const effectOf = (difference: number, spread: number): number => {
  if (spread > 0) {
    return difference / spread;
  }
  return difference === 0
    ? 0
    : Math.sign(difference) * Number.POSITIVE_INFINITY;
};

/**
 * Whether a record lies apart from the values it beats, by the rules every
 * comparison keeps: it rests on `minimumGroup` of them, and its margin over the
 * largest of them is more than "about the same", `smallEffect` of their spread.
 */
export const recordStandsApart = (
  record: number,
  beaten: ReadonlyArray<number>,
): boolean => {
  if (beaten.length < minimumGroup) {
    return false;
  }
  const spread = Math.sqrt(squaredSpread(beaten) / (beaten.length - 1));
  return effectOf(record - Math.max(...beaten), spread) >= smallEffect;
};

/** How many standard errors a gap of `effect` spreads is, between two groups. */
const errorsWide = (effect: number, first: number, second: number): number =>
  Math.abs(effect) * Math.sqrt((first * second) / (first + second));

export type Contrast = {
  /** The typical value of each group. */
  readonly first: number;
  readonly second: number;
  /** `first - second`. */
  readonly difference: number;
  /** Too small to tell apart from chance, or to matter. */
  readonly same: boolean;
  /** Not a difference, and yet too wide a gap to call the groups the same. */
  readonly unclear: boolean;
  /** Zero when the groups are about the same. */
  readonly strength: number;
};

export type ContrastOptions = {
  /** What stands for a group: the median for times and lengths, the mean for counts. */
  readonly centre: 'mean' | 'median';
  /** The smallest difference worth saying, in the measure's own unit. */
  readonly floor: number;
  /** How many values the first group needs. Defaults to `minimumGroup`. */
  readonly firstNeeds?: number;
  /** Standard errors the gap has to be wide. Defaults to `plainBar`. */
  readonly bar?: number;
};

/** Two groups of values set against each other, or undefined with too few. */
export const contrastOf = (
  first: ReadonlyArray<number>,
  second: ReadonlyArray<number>,
  { centre, floor, firstNeeds = minimumGroup, bar = plainBar }: ContrastOptions,
): Contrast | undefined => {
  if (first.length < firstNeeds || second.length < minimumGroup) {
    return;
  }
  const typical = centre === 'mean' ? mean : median;
  const difference = typical(first) - typical(second);
  const spread = Math.sqrt(
    (squaredSpread(first) + squaredSpread(second)) /
      Math.max(1, first.length + second.length - 2),
  );
  const effect = effectOf(difference, spread);
  // A median jumps where the values pile up in two places, so a gap between
  // two medians counts only when the means lie as far apart the same way.
  const meanEffect = effectOf(mean(first) - mean(second), spread);
  const backed =
    centre === 'mean' ||
    (Math.sign(meanEffect) === Math.sign(effect) &&
      errorsWide(meanEffect, first.length, second.length) >= bar);
  const same =
    Math.abs(effect) < smallEffect ||
    Math.abs(difference) < floor ||
    errorsWide(effect, first.length, second.length) < bar ||
    !backed;
  return {
    first: typical(first),
    second: typical(second),
    difference,
    same,
    unclear:
      same && Math.abs(effect) >= wideEffect && Math.abs(difference) >= floor,
    strength: same
      ? 0
      : strengthOf(effect, Math.min(first.length, second.length)),
  };
};

/** How many of a group's days show something: "5 of 13". */
export type Share = {
  readonly hits: number;
  readonly total: number;
};

export const shareOf = <Item>(
  items: ReadonlyArray<Item>,
  hit: (item: Item) => boolean,
): Share => ({ hits: items.filter(hit).length, total: items.length });

export const fractionOf = ({ hits, total }: Share): number =>
  total === 0 ? 0 : hits / total;

export type ShareContrast = {
  /** Too small to tell apart from chance, or to matter. */
  readonly same: boolean;
  /** Not a difference, and yet too wide a gap to call the groups the same. */
  readonly unclear: boolean;
  readonly strength: number;
};

/** Cohen's h: the distance between two shares, even near none and all. */
const shareEffect = (first: number, second: number): number =>
  2 * Math.asin(Math.sqrt(first)) - 2 * Math.asin(Math.sqrt(second));

/** Two shares set against each other, or undefined with too few days. */
export const shareContrastOf = (
  first: Share,
  second: Share,
  bar = plainBar,
): ShareContrast | undefined => {
  if (first.total < minimumGroup || second.total < minimumGroup) {
    return;
  }
  const gap = fractionOf(first) - fractionOf(second);
  const pooled = (first.hits + second.hits) / (first.total + second.total);
  const error = Math.sqrt(
    pooled * (1 - pooled) * (1 / first.total + 1 / second.total),
  );
  const effect = shareEffect(fractionOf(first), fractionOf(second));
  const same =
    Math.abs(effect) < smallEffect ||
    Math.abs(gap) < shareFloor ||
    error === 0 ||
    Math.abs(gap) / error < bar;
  return {
    same,
    unclear: same && Math.abs(effect) >= wideEffect,
    strength: same
      ? 0
      : strengthOf(effect, Math.min(first.total, second.total)),
  };
};

export type Extremes<Group> = {
  readonly most: Group;
  readonly least: Group;
  /** No group stands out: the widest gap is no wider than chance makes it. */
  readonly same: boolean;
  readonly strength: number;
};

const extremesOf = <Group>(
  ranked: ReadonlyArray<Group>,
  contrast: (
    most: Group,
    least: Group,
    bar: number,
  ) => ShareContrast | undefined,
): Extremes<Group> | undefined => {
  const [most] = ranked;
  const least = ranked.at(-1);
  if (most === undefined || least === undefined || ranked.length < 2) {
    return;
  }
  const bar = ranked.length > handful ? manyBar : extremesBar;
  const { same = true, strength = 0 } = contrast(most, least, bar) ?? {};
  return { most, least, same, strength: strength * pickedWeight };
};

/** The groups with the largest and the smallest share, among those with enough days. */
export const shareExtremesOf = <Group extends { readonly share: Share }>(
  groups: ReadonlyArray<Group>,
): Extremes<Group> | undefined =>
  extremesOf(
    groups
      .filter((group) => group.share.total >= minimumGroup)
      .sort(
        (first, second) => fractionOf(second.share) - fractionOf(first.share),
      ),
    (most, least, bar) => shareContrastOf(most.share, least.share, bar),
  );

/** The groups with the largest and the smallest typical value. */
export const valueExtremesOf = <
  Group extends { readonly values: ReadonlyArray<number> },
>(
  groups: ReadonlyArray<Group>,
  floor: number,
): Extremes<Group> | undefined =>
  extremesOf(
    groups
      .filter((group) => group.values.length >= minimumGroup)
      .sort((first, second) => median(second.values) - median(first.values)),
    (most, least, bar) =>
      contrastOf(most.values, least.values, { centre: 'median', floor, bar }),
  );

export type Sentence = {
  readonly sentence: string;
  readonly strength: number;
};

export type Said = {
  readonly answer: string;
  readonly detail: string;
  readonly strength: number;
};

/** The strongest sentence as the answer and the others after it. */
export const strongestFirst = (sentences: ReadonlyArray<Sentence>): Said => {
  const said = sentences.filter((item) => item.sentence !== '');
  const [lead, ...others] = [...said].sort(
    (first, second) => second.strength - first.strength,
  );
  return {
    answer: lead?.sentence ?? '',
    detail: others.map((item) => item.sentence).join(' '),
    strength: lead?.strength ?? 0,
  };
};
