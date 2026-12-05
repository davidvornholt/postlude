import { describe, expect, it } from 'bun:test';

import { markClass } from './day-report-timeline-classes.ts';

const ring =
  'ring-2 ring-background forced-colors:outline-2 forced-colors:outline-[color:Canvas]';

describe('the classes of a mark', () => {
  it('rings a prompt drawn in the color of its run, so it shows on the run', () => {
    // A run and a prompt in no area are drawn in the same neutral ink.
    expect(markClass('run', 'shape', true)).toContain('bg-ink-muted');
    expect(markClass('prompt', 'shape', false)).toContain('bg-ink-muted');
    expect(markClass('prompt', 'shape', false)).toContain(ring);
    expect(markClass('phonePrompt', 'shape', false)).toContain(ring);
    expect(markClass('prompt', { area: 2 }, false)).toContain(ring);
  });

  it('rings no other mark, and no prompt in its own color on a run of another', () => {
    expect(markClass('run', 'shape', true)).not.toContain(ring);
    expect(markClass('screen', { area: 0 }, true)).not.toContain(ring);
    expect(markClass('prompt', 'own', false)).not.toContain(ring);
  });
});
