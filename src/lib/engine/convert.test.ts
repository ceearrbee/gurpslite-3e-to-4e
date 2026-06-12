import { describe, expect, it } from 'vitest';
import { LITE3E, UPDATE } from '../../test/fixtures';
import { parseAdvantageTable, parseDisadvantageTable, parseSkillTable } from './tableParser';
import { parseSkillSection, parseTraitSection } from './sourceParser';
import { convertSkillEntries, convertTraitEntries } from './convert';
import { formatCost } from './reconstruct';

describe('formatCost', () => {
  it('renders each cost kind', () => {
    expect(formatCost({ kind: 'fixed', value: 5 })).toBe('5');
    expect(formatCost({ kind: 'perLevel', value: 5 })).toBe('5/level');
    expect(formatCost({ kind: 'choice', values: [10, 20], sep: 'or' })).toBe('10 or 20');
    expect(formatCost({ kind: 'range', min: 1, max: 10 })).toBe('1 to 10');
    expect(formatCost({ kind: 'variable' })).toBe('Variable');
  });
});

describe('convertTraitEntries (advantages, end-to-end)', () => {
  const entries = parseTraitSection(LITE3E, 'advantage');
  const mappings = parseAdvantageTable(UPDATE);
  const converted = convertTraitEntries(entries, mappings, 'advantage');
  const byName = (n: string) => converted.find((c) => c.name === n);

  it('converts every source advantage to an entry', () => {
    expect(converted.length).toBe(entries.length);
  });

  it('reports the Alertness -> Perception name change with the verbatim rule', () => {
    const e = byName('Alertness');
    expect(e?.matched).toBe(true);
    const name = e?.changes.find((c) => c.field === 'name');
    expect(name?.after).toMatch(/Perception/);
    expect(name?.ruleQuote).toMatch(/Alertness/);
  });

  it('reports the Night Vision cost change', () => {
    const e = byName('Night Vision');
    const cost = e?.changes.find((c) => c.field === 'cost');
    expect(cost?.before).toContain('10');
    expect(cost?.after).toContain('1 points/level');
  });

  it('produces a reconstructed 4e block, not an annotation', () => {
    const e = byName('Alertness');
    expect(e?.reconstructed4e).toContain('Perception');
    expect(e?.reconstructed4e).not.toContain('[4e Update:');
  });

  it('surfaces umbrella "(s)" traits as a multi-target note', () => {
    const e = byName('Acute Sense(s)');
    expect(e?.matched).toBe(true);
    const note = e?.changes.find((c) => c.field === 'note');
    expect(note?.after).toMatch(/Acute/);
  });

  it('leaves matched=false for traits missing from the Update table', () => {
    const fakeEntry = { kind: 'advantage' as const, name: 'Completely Made Up Trait', description: [], headerLine: 'Completely Made Up Trait', sourceRef: 'test' };
    const conv = convertTraitEntries([fakeEntry], mappings, 'advantage');
    expect(conv[0].matched).toBe(false);
  });
});

describe('convertTraitEntries (disadvantages)', () => {
  const entries = parseTraitSection(LITE3E, 'disadvantage');
  const mappings = parseDisadvantageTable(UPDATE);
  const converted = convertTraitEntries(entries, mappings, 'disadvantage');
  it('matches at least some disadvantages to the table', () => {
    expect(converted.some((c) => c.matched)).toBe(true);
  });
});

describe('convertSkillEntries (end-to-end)', () => {
  const entries = parseSkillSection(LITE3E);
  const mappings = parseSkillTable(UPDATE);
  const converted = convertSkillEntries(entries, mappings);
  const byName = (n: string) => converted.find((c) => c.name === n);

  it('reconstructs a 4e skill block with attribute/difficulty', () => {
    const e = byName('Acrobatics');
    expect(e?.matched).toBe(true);
    expect(e?.reconstructed4e).toMatch(/DX\/H/);
  });

  it('matches the majority of Lite skills to the table', () => {
    const matched = converted.filter((c) => c.matched).length;
    expect(matched).toBeGreaterThan(converted.length / 2);
  });

  it('leaves matched=false for skills missing from the Update table', () => {
    const fakeEntry = { kind: 'skill' as const, name: 'Completely Made Up Skill', description: [], headerLine: 'Completely Made Up Skill', sourceRef: 'test' };
    const conv = convertSkillEntries([fakeEntry], mappings);
    expect(conv[0].matched).toBe(false);
  });
});
