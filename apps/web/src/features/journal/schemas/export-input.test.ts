import { describe, expect, it } from 'bun:test';

import { decodeExportFormData, decodeExportInput } from './export-input.ts';

describe('decodeExportInput', () => {
  it('keeps an explicit supported grouping', () => {
    expect(decodeExportInput({ grouping: 'month' })).toEqual({
      grouping: 'month',
    });
  });

  it('refuses an omitted grouping', () => {
    expect(() => decodeExportInput({})).toThrow();
    expect(() => decodeExportInput(undefined)).toThrow();
  });

  it('rejects a grouping the server does not implement', () => {
    expect(() => decodeExportInput({ grouping: 'quarter' })).toThrow();
  });

  it('decodes native form data and refuses a POST without a grouping', () => {
    const explicit = new FormData();
    explicit.set('grouping', 'week');
    expect(decodeExportFormData(explicit)).toEqual({ grouping: 'week' });
    expect(() => decodeExportFormData(new FormData())).toThrow();
  });
});
