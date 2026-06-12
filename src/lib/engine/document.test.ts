import { describe, expect, it } from 'vitest';
import { assembleDocument } from './document';
import type { ConvertedEntry } from './types';

const entry = (name: string, category: string, body: string): ConvertedEntry => ({
  name,
  original3e: '',
  changes: [],
  reconstructed4e: body,
  matched: true,
  seeNote: false,
  category,
});

describe('assembleDocument', () => {
  it('groups entries under category headers in first-seen order', () => {
    const doc = assembleDocument([
      entry('Alertness', 'Advantages', '### Perception 5 points/level'),
      entry('Bad Sight', 'Disadvantages', '### Bad Sight -10 points'),
      entry('Combat Reflexes', 'Advantages', '### Combat Reflexes 15 points'),
    ]);
    expect(doc.indexOf('## Advantages')).toBeLessThan(doc.indexOf('## Disadvantages'));
    expect(doc).toContain('### Perception 5 points/level');
    expect(doc).toContain('### Bad Sight -10 points');
  });

  it('prepends a preamble before the categories', () => {
    const doc = assembleDocument([entry('Light', 'Spells', '### Light')], {
      preamble: '## The Magic System\n\nMagic is a fickle force.',
    });
    expect(doc.indexOf('## The Magic System')).toBe(0);
    expect(doc.indexOf('## Spells')).toBeGreaterThan(0);
  });
});
