import { Schema, SchemaGetter } from 'effect';

const loneSurrogates = /\p{Surrogate}/gu;

/**
 * Text as PostgreSQL can store it. It refuses the NUL character and half of an
 * emoji or another surrogate pair, which a paste or a cut text can hold, and
 * the refusal fails the whole day's save.
 */
export const storableText = (text: string): string =>
  text.replaceAll('\0', '').replace(loneSurrogates, '');

export const StorableTextSchema = Schema.String.pipe(
  Schema.decodeTo(Schema.String, {
    decode: SchemaGetter.transform(storableText),
    encode: SchemaGetter.passthrough(),
  }),
);

/** A `JSON.parse` reviver that makes every text and key storable. */
export const storableJson = (_key: string, value: unknown): unknown => {
  if (typeof value === 'string') {
    return storableText(value);
  }
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.fromEntries(
        Object.entries(value).map(([key, held]) => [storableText(key), held]),
      )
    : value;
};
