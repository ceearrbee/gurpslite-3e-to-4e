import { describe, expect, it } from 'vitest';
import { LITE3E } from '../../test/fixtures';
import { sliceSection } from './normalize';
import { dehyphenate, parseSpells } from './spellParser';
import { reconstructSpell } from './reconstruct';

// Use the same distinctive-phrase anchors as magic.ts; the bare word "MAGIC"
// also appears as a table-of-contents entry ("MAGIC . . . 30").
const magicSection = sliceSection(LITE3E, /MAGIC\s+Magic is a fickle/i, /GAME WORLDS\s+When designing/i);
const splitIdx = magicSection.search(/SOME COMMON SPELLS/i);
const spellsText = splitIdx >= 0 ? magicSection.slice(splitIdx) : '';
const spells = parseSpells(spellsText);
const byName = (n: string) => spells.find((s) => s.name === n);

describe('dehyphenate', () => {
  it('repairs hyphenated line breaks and collapses whitespace', () => {
    expect(dehyphenate('flam-\nmables')).toBe('flammables');
    expect(dehyphenate('a\nb   c')).toBe('a b c');
  });
});

describe('parseSpells', () => {
  it('parses the common spells', () => {
    expect(spells.length).toBeGreaterThanOrEqual(10);
    for (const n of ['Create Fire', 'Daze', 'Fireball', 'Foolishness', 'Haste', 'Sleep']) {
      expect(byName(n), n).toBeDefined();
    }
  });

  it('captures the spell class', () => {
    expect(byName('Foolishness')?.class3e).toBe('Resisted by IQ');
    expect(byName('Daze')?.class3e).toBe('Resisted by HT');
    expect(byName('Create Fire')?.class3e).toBe('Area');
  });

  it('captures stat lines including combined and wrapped ones', () => {
    const fireball = byName('Fireball');
    const labels = fireball?.stats.map((s) => s.label);
    expect(labels).toEqual(expect.arrayContaining(['Time to Cast', 'Duration', 'Cost', 'Prerequisite']));
    // Fireball's Cost value wraps onto the next line in the source.
    expect(fireball?.stats.find((s) => s.label === 'Cost')?.value).toMatch(/1 to 3/);

    const create = byName('Create Fire');
    expect(create?.stats.find((s) => s.label === 'Base Cost')?.value).toMatch(/^2/);
  });
});

describe('reconstructSpell', () => {
  it('renders a 4e spell block and applies IQ -> Will', () => {
    const out = reconstructSpell(byName('Foolishness')!);
    expect(out).toContain('### Foolishness');
    expect(out).toContain('*Resisted by Will*');
    expect(out).toContain('**Duration:**');
    expect(out).toContain('**Prerequisite:**');
    expect(out).not.toContain('Resisted by IQ');
  });
});
