/**
 * The most characters the week's note may have: about 800 German words, well above the
 * 300 to 600 the prompt asks for, so only a runaway answer is cut.
 */
export const weekNoteCharacterLimit = 6000;

/**
 * The most characters the day in brief may have: about 130 German words, a
 * little above the 100 the prompt allows.
 */
export const dayBriefCharacterLimit = 1000;

/** Control characters other than the line feed, which separates paragraphs. */
const controlCharacters = /[^\P{Cc}\n]/gu;
const lineStartMarks = /^\s*(?:#{1,6}\s+|>\s?|[-*+•]\s+|\d{1,3}[.)]\s+)/u;
const markdownImage = /!\[[^\]]*\]\([^)]*\)/gu;
const markdownLink = /\[(?<text>[^\]]*)\]\([^)]*\)/gu;
/** A web address, without the punctuation that ends its sentence. */
const webAddress = /<?\bhttps?:\/\/[^\s>]*[^\s>.,;:!?)"'»”]>?/gu;
const emphasisMarks = /\*\*|__|`+/gu;
const sentenceEnd = /[.!?…]["'»«“”„)]*(?=\s|$)/gu;

const plainLineOf = (line: string) =>
  line
    .replace(lineStartMarks, '')
    .replaceAll(/[ \t]+/gu, ' ')
    .trim();

/**
 * The text up to the last sentence end within the limit, if it is long enough.
 * Sentence ends are found in the whole text, so a cut through `3.14` at the
 * limit isn't mistaken for one.
 */
const cutAtSentenceEnd = (text: string, limit: number) => {
  const end = [...text.matchAll(sentenceEnd)]
    .map((match) => match.index + match[0].length)
    .findLast((matchEnd) => matchEnd <= limit);
  if (end === undefined) {
    return;
  }
  return end >= limit / 2 ? text.slice(0, end) : undefined;
};

/** An answer as plain text, whatever the model sent back. */
const plainTextOf = (answer: string): string =>
  answer
    .replaceAll(/\r\n?/gu, '\n')
    .replace(controlCharacters, ' ')
    .replace(markdownImage, '')
    .replace(markdownLink, '$<text>')
    .replace(webAddress, '')
    .replace(emphasisMarks, '')
    .split('\n')
    .map(plainLineOf)
    .join('\n')
    .replaceAll(/\n{3,}/gu, '\n\n')
    .trim();

/** The text if it fits within `limit` or can be cut to, else undefined. */
const withinLimit = (text: string, limit: number): string | undefined => {
  if (text === '') {
    return;
  }
  return text.length <= limit ? text : cutAtSentenceEnd(text, limit);
};

/** The answer as the week's note Postlude stores, or undefined if it can't be one. */
export const weekNoteTextOf = (answer: string): string | undefined =>
  withinLimit(plainTextOf(answer), weekNoteCharacterLimit);

/**
 * The answer as the day in brief Postlude stores, or undefined if it can't be
 * one. It is one paragraph, because the places that show it have room for no
 * more.
 */
export const dayBriefTextOf = (answer: string): string | undefined =>
  withinLimit(
    plainTextOf(answer).replaceAll(/\s*\n\s*/gu, ' '),
    dayBriefCharacterLimit,
  );
