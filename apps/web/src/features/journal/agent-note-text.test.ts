import { describe, expect, it } from 'bun:test';

import {
  agentNoteCharacterLimit,
  agentNoteTextOf,
  dayBriefCharacterLimit,
  dayBriefTextOf,
} from './agent-note-text.ts';

describe('the note as stored', () => {
  it('keeps plain text as it is', () => {
    const answer =
      'Du hast deine Energie als erschöpft bewertet.\n\nDie Fokuszeit war hoch.';
    expect(agentNoteTextOf(answer)).toBe(answer);
  });

  it('takes out Markdown marks and web addresses', () => {
    const answer = [
      '## Notiz',
      '- **Energie:** niedrig, aber `180` Minuten Fokus.',
      '1. Siehe [Bericht](https://example.test/report) und https://example.test/x.',
      '> Zitat',
      '![Bild](https://example.test/image.png)',
    ].join('\n');
    expect(agentNoteTextOf(answer)).toBe(
      [
        'Notiz',
        'Energie: niedrig, aber 180 Minuten Fokus.',
        'Siehe Bericht und .',
        'Zitat',
      ].join('\n'),
    );
  });

  it('removes control characters and collapses blank lines', () => {
    expect(agentNoteTextOf('Eins.\r\n\r\n\r\n\u0007Zwei.\u0000')).toBe(
      'Eins.\n\nZwei.',
    );
  });

  it('cuts a long answer at the last sentence that fits', () => {
    const sentence = 'Das ist ein Satz mit etwas Inhalt. ';
    const answer = sentence.repeat(
      Math.ceil((agentNoteCharacterLimit * 2) / sentence.length),
    );
    const note = agentNoteTextOf(answer);
    expect(note?.length).toBeLessThanOrEqual(agentNoteCharacterLimit);
    expect(note?.endsWith('Inhalt.')).toBe(true);
  });

  it('cuts a long answer before a decimal that straddles the limit', () => {
    const sentence = 'Das ist ein Satz mit etwas Inhalt. ';
    const opening = sentence.repeat(
      Math.ceil(agentNoteCharacterLimit / 2 / sentence.length),
    );
    const decimal = '3.14';
    const beforeDecimal = opening.padEnd(
      agentNoteCharacterLimit - decimal.indexOf('.') - 1,
      'Wort ',
    );
    const answer = `${beforeDecimal}${decimal} ist ungefähr Pi.`;
    expect(agentNoteTextOf(answer)).toBe(opening.trimEnd());
  });

  it('is no note when nothing is left or no sentence ends early enough', () => {
    expect(agentNoteTextOf('')).toBeUndefined();
    expect(agentNoteTextOf('**  **\n\n`` ``')).toBeUndefined();
    expect(agentNoteTextOf('a'.repeat(agentNoteCharacterLimit + 1))).toBe(
      undefined,
    );
  });
});

describe('the day in brief as stored', () => {
  it('is one paragraph without Markdown marks', () => {
    expect(
      dayBriefTextOf(
        '**Ein langer Tag** am Code.\n\n- Abends ein Spaziergang am Kanal.\nDanach früh ins Bett.',
      ),
    ).toBe(
      'Ein langer Tag am Code. Abends ein Spaziergang am Kanal. Danach früh ins Bett.',
    );
  });

  it('is cut at the last sentence that fits', () => {
    const sentence = 'Ein Satz über den Tag. ';
    const answer = sentence.repeat(
      Math.ceil((dayBriefCharacterLimit * 2) / sentence.length),
    );
    const brief = dayBriefTextOf(answer);
    expect(brief?.length).toBeLessThanOrEqual(dayBriefCharacterLimit);
    expect(brief?.endsWith('Tag.')).toBe(true);
  });

  it('is no brief when nothing is left', () => {
    expect(dayBriefTextOf(' \n\n ')).toBeUndefined();
  });
});
