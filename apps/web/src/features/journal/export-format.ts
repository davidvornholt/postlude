/** The authoritative, versioned part of a journal export. */

import { Schema } from 'effect';

import { isTimeZone } from '#/shared/time-zone.ts';
import { journalDayBoundary } from './journal-day.ts';
import { JournalDateSchema } from './schemas/entry.ts';

export const exportFormatVersion = 2;
export const exportManifestMediaType =
  'application/vnd.postlude.journal-export+json';
export const exportEntriesMediaType = 'application/x-ndjson';
export const manifestPath = 'manifest.json';
export const entriesPath = 'entries.ndjson';
export const journalDayStartsAt = journalDayBoundary.clockTime;

const utcTimestampPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/u;
const millisecondTimestampEnd = 23;
const positiveInteger = Schema.Int.check(Schema.isGreaterThan(0));
const optionalPositiveInteger = Schema.NullOr(positiveInteger);

export const UtcTimestampSchema = Schema.String.check(
  Schema.isPattern(utcTimestampPattern),
  Schema.makeFilter(
    (value) => {
      const milliseconds = `${value.slice(0, millisecondTimestampEnd)}Z`;
      const instant = new Date(milliseconds);
      return (
        !Number.isNaN(instant.getTime()) &&
        instant.toISOString() === milliseconds
      );
    },
    {
      identifier: 'UtcTimestamp',
      description: 'a valid UTC timestamp with six fractional digits',
    },
  ),
);

const IanaTimeZoneSchema = Schema.String.check(
  Schema.makeFilter(isTimeZone, {
    identifier: 'TimeZone',
    description: 'an IANA time zone resolvable by the platform',
  }),
);

export const ExportManifestSchema = Schema.Struct({
  mediaType: Schema.Literal(exportManifestMediaType),
  version: Schema.Literal(exportFormatVersion),
  exportedAt: UtcTimestampSchema,
  journalDate: JournalDateSchema,
  journalDay: Schema.Struct({
    timeZone: IanaTimeZoneSchema,
    startsAt: Schema.Literal(journalDayStartsAt),
  }),
  entries: Schema.Struct({
    path: Schema.Literal(entriesPath),
    mediaType: Schema.Literal(exportEntriesMediaType),
    count: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  }),
});

const ExportScriptureReferenceSchema = Schema.Struct({
  book: Schema.String.check(Schema.isMinLength(1)),
  chapter: positiveInteger,
  verseStart: optionalPositiveInteger,
  verseEnd: optionalPositiveInteger,
}).check(
  Schema.makeFilter(
    (reference) =>
      reference.verseEnd === null ||
      (reference.verseStart !== null &&
        reference.verseEnd >= reference.verseStart),
    {
      identifier: 'ExportScriptureReference',
      description: 'a chapter, verse, or ordered verse-range reference',
    },
  ),
);

export const ExportEntrySchema = Schema.Struct({
  date: JournalDateSchema,
  journalMarkdown: Schema.String,
  scriptureMarkdown: Schema.String,
  scriptureReference: Schema.NullOr(ExportScriptureReferenceSchema),
  scriptureTopic: Schema.NullOr(Schema.String.check(Schema.isMinLength(1))),
  journalFirstUsedAt: Schema.NullOr(UtcTimestampSchema),
  scriptureFirstUsedAt: Schema.NullOr(UtcTimestampSchema),
  createdAt: UtcTimestampSchema,
  updatedAt: UtcTimestampSchema,
});

export type ExportEntry = Schema.Schema.Type<typeof ExportEntrySchema>;

export type ExportMetadata = {
  readonly exportedAt: string;
  readonly journalDate: string;
  readonly timeZone: string;
  readonly entryCount: number;
};

const decodeManifest = Schema.decodeUnknownSync(ExportManifestSchema);
const decodeEntry = Schema.decodeUnknownSync(ExportEntrySchema);

export const manifestDocument = (metadata: ExportMetadata): string => {
  const manifest = decodeManifest({
    mediaType: exportManifestMediaType,
    version: exportFormatVersion,
    exportedAt: metadata.exportedAt,
    journalDate: metadata.journalDate,
    journalDay: {
      timeZone: metadata.timeZone,
      startsAt: journalDayStartsAt,
    },
    entries: {
      path: entriesPath,
      mediaType: exportEntriesMediaType,
      count: metadata.entryCount,
    },
  });
  return `${JSON.stringify(manifest, null, 2)}\n`;
};

/** One compact JSON record and its NDJSON line feed. */
export const entryRecordLine = (entry: ExportEntry): string =>
  `${JSON.stringify(decodeEntry(entry))}\n`;
