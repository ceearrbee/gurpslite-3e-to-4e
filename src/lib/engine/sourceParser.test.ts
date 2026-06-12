import { describe, expect, it } from 'vitest';
import { LITE3E } from '../../test/fixtures';
import {
  parseSkillSection,
  parseTraitSection,
  scanSkillHeaders,
  scanTraitHeaders,
} from './sourceParser';

describe('parseTraitSection (advantages)', () => {
  const entries = parseTraitSection(LITE3E, 'advantage');
  const byName = (n: string) => entries.find((e) => e.name === n);

  it('extracts multiple advantages', () => {
    expect(entries.length).toBeGreaterThan(5);
    expect(entries.every((e) => e.kind === 'advantage')).toBe(true);
  });

  it('parses a fixed-cost advantage with its description', () => {
    const e = byName('Absolute Direction');
    expect(e?.rawCost).toBe('5 points');
    expect(e?.description.join(' ')).toMatch(/north/i);
  });

  it('parses a per-level advantage', () => {
    expect(byName('Acute Sense(s)')?.rawCost).toBe('2 points/level');
  });

  it('does not treat prose mentioning "points" as a header', () => {
    // "E.g., Acute Hearing +6 costs 12 points." must not become an entry.
    expect(entries.some((e) => /E\.g\./.test(e.name))).toBe(false);
  });
});

describe('parseTraitSection (disadvantages)', () => {
  const entries = parseTraitSection(LITE3E, 'disadvantage');
  it('extracts disadvantages with negative costs', () => {
    expect(entries.length).toBeGreaterThan(5);
    expect(entries.some((e) => /^-/.test(e.rawCost ?? ''))).toBe(true);
  });
});

describe('parseSkillSection', () => {
  const entries = parseSkillSection(LITE3E);
  const byName = (n: string) => entries.find((e) => e.name === n);

  it('extracts skills with type + defaults', () => {
    expect(entries.length).toBeGreaterThan(10);
    expect(byName('Acrobatics')?.rawType).toBe('(Physical/Hard) DX-6');
  });

  it('keeps /TL in skill names', () => {
    expect(byName('Armoury/TL')).toBeDefined();
  });

  it('captures the description prose', () => {
    expect(byName('Acting')?.description.join(' ')).toMatch(/counterfeit/i);
  });
});

describe('scanTraitHeaders rejects prose fragments ending in "N points"', () => {
  it('keeps real Title-Case trait headers but drops sentence fragments', () => {
    const text = [
      'Combat Reflexes 15 points',
      'You have trained reflexes.',
      'most ordinary people have only 25 points',
      'Bad Sight -10/-25 points',
      'You cannot see well.',
      'organization (net worth basically incalculable) is worth 30 points',
      'worth -40 points',
      'Acute Senses 2 points/level',
    ].join('\n');
    const names = scanTraitHeaders(text, 'advantage').map((e) => e.name);
    expect(names).toEqual(['Combat Reflexes', 'Bad Sight', 'Acute Senses']);
  });
});

describe('scanSkillHeaders splits interleaved two-column lines', () => {
  it('separates two skills merged onto one physical line', () => {
    const line = 'Mechanic/TL (Mental/Average) IQ-5 Meditation (Mental/Hard) Will-6';
    const entries = scanSkillHeaders(line);
    expect(entries.map((e) => e.name)).toEqual(['Mechanic/TL', 'Meditation']);
    expect(entries[0].rawType).toBe('(Mental/Average) IQ-5');
    expect(entries[1].rawType).toBe('(Mental/Hard) Will-6');
  });

  it('leaves a normal single-skill line unchanged', () => {
    const entries = scanSkillHeaders('Acrobatics (Physical/Hard) DX-6');
    expect(entries).toHaveLength(1);
    expect(entries[0].name).toBe('Acrobatics');
    expect(entries[0].rawType).toBe('(Physical/Hard) DX-6');
  });
});

describe('description capture is bounded', () => {
  it('does not absorb an unbounded run of prose after a missed header', () => {
    const prose = Array.from({ length: 100 }, (_, i) => `line ${i}`).join('\n');
    const text = `Combat Reflexes 15 points\n${prose}`;
    const [entry] = scanTraitHeaders(text, 'advantage');
    expect(entry.description.length).toBeLessThanOrEqual(25);
  });
});
