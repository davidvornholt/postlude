/** The durable browser-to-server contract for choosing an export shape. */

import { Schema } from 'effect';

import { type ExportGrouping, exportGroupings } from '../export-period.ts';

const ExportInputSchema = Schema.Struct({
  grouping: Schema.Literals(exportGroupings),
});

export type ExportInput = {
  readonly grouping: ExportGrouping;
};

export const decodeExportInput: (input: unknown) => ExportInput =
  Schema.decodeUnknownSync(ExportInputSchema);

export const decodeExportFormData = (formData: FormData): ExportInput =>
  decodeExportInput({ grouping: formData.get('grouping') });
