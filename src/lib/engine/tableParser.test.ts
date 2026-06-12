import { describe, expect, it } from 'vitest';
import { UPDATE } from '../../test/fixtures';
import {
  parse4eSkillType,
  parseAdvantageTable,
  parseCost,
  parseDisadvantageTable,
  parseSkillTable,
} from './tableParser';
import type { AdvantageMapping, SkillMapping } from './types';

describe('parseCost', () => {
  it('parses fixed integers', () => {
    expect(parseCost('5')).toEqual({ kind: 'fixed', value: 5 });
    expect(parseCost('16')).toEqual({ kind: 'fixed', value: 16 });
  });
  it('parses per-level', () => {
    expect(parseCost('5/level')).toEqual({ kind: 'perLevel', value: 5 });
  });
  it('parses per-unit', () => {
    expect(parseCost('50/attack')).toEqual({ kind: 'perUnit', value: 50, unit: 'attack' });
    expect(parseCost('75/copy')).toEqual({ kind: 'perUnit', value: 75, unit: 'copy' });
  });
  it('parses choices', () => {
    expect(parseCost('10 or 20')).toEqual({ kind: 'choice', values: [10, 20], sep: 'or' });
    expect(parseCost('5/15')).toEqual({ kind: 'choice', values: [5, 15], sep: 'slash' });
  });
  it('parses ranges', () => {
    expect(parseCost('1 to 10')).toEqual({ kind: 'range', min: 1, max: 10 });
  });
  it('parses Variable', () => {
    expect(parseCost('Variable')).toEqual({ kind: 'variable' });
  });
  it('keeps compound costs raw', () => {
    expect(parseCost('15+10/level')).toEqual({ kind: 'raw', text: '15+10/level' });
  });
  it('strips trailing asterisks', () => {
    expect(parseCost('5*')).toEqual({ kind: 'fixed', value: 5 });
  });
});

describe('parse4eSkillType', () => {
  it('parses controlling attribute and difficulty', () => {
    expect(parse4eSkillType('IQ/H')).toEqual({ attr: 'IQ', difficulty: 'H' });
    expect(parse4eSkillType('Will/VH')).toEqual({ attr: 'Will', difficulty: 'VH' });
  });
  it('rejects garbage', () => {
    expect(parse4eSkillType('Foo/Z')).toBeNull();
  });
});

describe('parseAdvantageTable', () => {
  const rows = parseAdvantageTable(UPDATE);
  const byName = (n: string) => rows.find((r) => r.name3e === n);

  it('parses many rows', () => {
    expect(rows.length).toBeGreaterThan(150);
  });

  it('never emits a repeating column header as a row', () => {
    expect(rows.some((r) => /^3e Advantage/i.test(r.name3e))).toBe(false);
  });

  it('parses a simple cost change (Ambidexterity 15 -> 5)', () => {
    const r = byName('Ambidexterity');
    expect(r).toMatchObject<Partial<AdvantageMapping>>({
      name4e: 'Ambidexterity',
      cost3e: { kind: 'fixed', value: 15 },
      cost4e: { kind: 'fixed', value: 5 },
    });
  });

  it('parses an unchanged row (Amphibious 10 -> 10)', () => {
    expect(byName('Amphibious')).toMatchObject({
      name4e: 'Amphibious',
      cost3e: { kind: 'fixed', value: 10 },
      cost4e: { kind: 'fixed', value: 10 },
    });
  });

  it('marks "see note" rows (Beast-Kin)', () => {
    expect(byName('Beast-Kin')).toMatchObject({ seeNote: true, name4e: null });
  });

  it('handles a wrapped 4e modifier (Acceleration Tolerance -> Resistant to Acceleration (+3))', () => {
    const r = byName('Acceleration Tolerance');
    expect(r?.name4e).toContain('Resistant to');
    expect(r?.name4e).toContain('Acceleration');
    expect(r?.modifier4e).toContain('(+3)');
  });

  it('handles a two-parenthetical wrap (Appearance (Very Handsome) 25 -> 16)', () => {
    const r = rows.find((x) => x.name3e.startsWith('Appearance') && x.name3e.includes('Very Handsome'));
    expect(r).toBeDefined();
    expect(r?.cost3e).toEqual({ kind: 'fixed', value: 25 });
    expect(r?.cost4e).toEqual({ kind: 'fixed', value: 16 });
  });

  it('does not merge a "Variable*" row into the previous one (Alertness stays clean)', () => {
    const r = byName('Alertness');
    expect(r?.name4e).toBe('Perception');
    // The following "Ally Variable Allies Variable*" row must parse on its own.
    expect(byName('Ally')?.name4e).toBe('Allies');
  });

  it('records per-level costs (Chameleon 7/level -> 5/level)', () => {
    expect(byName('Chameleon')).toMatchObject({
      cost3e: { kind: 'perLevel', value: 7 },
      cost4e: { kind: 'perLevel', value: 5 },
    });
  });
});

describe('parseDisadvantageTable', () => {
  const rows = parseDisadvantageTable(UPDATE);
  it('parses disadvantage rows with the right kind', () => {
    expect(rows.length).toBeGreaterThan(50);
    expect(rows.every((r) => r.kind === 'disadvantage')).toBe(true);
  });
});

describe('parseSkillTable', () => {
  const rows = parseSkillTable(UPDATE);
  const byName = (n: string) => rows.find((r) => r.name3e === n);

  it('parses many rows', () => {
    expect(rows.length).toBeGreaterThan(150);
  });

  it('parses a renamed/retyped skill (Accounting M/H -> Accounting IQ/H)', () => {
    expect(byName('Accounting')).toMatchObject<Partial<SkillMapping>>({
      type3e: { class: 'M', difficulty: 'H' },
      name4e: 'Accounting',
      type4e: { attr: 'IQ', difficulty: 'H' },
    });
  });

  it('parses a physical skill (Acrobatics P/H -> Acrobatics DX/H)', () => {
    expect(byName('Acrobatics')).toMatchObject({
      type3e: { class: 'P', difficulty: 'H' },
      type4e: { attr: 'DX', difficulty: 'H' },
    });
  });

  it('captures note flags (Animal Handling has a dagger/asterisk)', () => {
    expect(byName('Animal Handling')?.noteFlag).toBe(true);
  });

  it('marks "see note" skills (Abacus)', () => {
    expect(byName('Abacus')).toMatchObject({ seeNote: true, name4e: null });
  });

  it('handles a wrapped specialization (Area Knowledge (Cyberspace))', () => {
    const r = rows.find((x) => x.name3e.includes('Cyberspace'));
    expect(r).toBeDefined();
  });
});
