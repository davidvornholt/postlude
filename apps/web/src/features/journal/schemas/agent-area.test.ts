import { describe, expect, it } from 'bun:test';

import {
  abandonedNoteMessage,
  agentNoteViewOf,
  type StoredAgentNote,
} from './agent-area.ts';

describe('the note as the page shows it', () => {
  const stored: StoredAgentNote = {
    status: 'pending',
    weekNote: null,
    dayNote: null,
    brief: null,
    model: null,
    basedOnRevision: null,
    error: null,
    requestedAt: new Date('2026-10-09T20:00:00Z'),
    generatedAt: null,
    weekMovedOn: false,
    entryRevision: 3,
  };

  it('shows a recent request as pending', () => {
    const view = agentNoteViewOf(stored, new Date('2026-10-09T20:24:00Z'));
    expect(view.status).toBe('pending');
    expect(view.checkAfterMs).toBe(60_001);
  });

  it('shows a request lost to a restart as failed', () => {
    const view = agentNoteViewOf(stored, new Date('2026-10-09T20:26:00Z'));
    expect(view.status).toBe('failed');
    expect(view.checkAfterMs).toBeUndefined();
    expect(view.error).toBe(abandonedNoteMessage);
  });
});
