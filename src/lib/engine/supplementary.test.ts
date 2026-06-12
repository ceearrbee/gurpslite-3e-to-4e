import { describe, expect, it } from 'vitest';
import { LITE3E, LITE4E, SKILL_CATEGORIES, TRANSHUMAN, UPDATE, WW2LITE } from '../../test/fixtures';
import { classifySources } from './normalize';
import { buildBaseline } from './baseline';
import { categoryFor, parseSkillCategories } from './skillCategories';
import { normName } from './convert';

describe('classifySources routes each source PDF to the right slot', () => {
  it('separates the four Lite variants + update', () => {
    const s = classifySources([UPDATE, LITE3E, LITE4E, WW2LITE, TRANSHUMAN]);
    expect(s.update).toBe(UPDATE);
    expect(s.lite3e).toBe(LITE3E);
    expect(s.lite4e).toBe(LITE4E); // core 4e baseline (Basic Lift + Perception)
    expect(s.wwii).toBe(WW2LITE); // "FOR WWII"
    expect(s.transhuman).toBe(TRANSHUMAN); // Bioroid / Cybershell
    // none of the reskins are mistaken for the plain 3e/4e Lite
    expect(s.lite3e).not.toBe(WW2LITE);
    expect(s.lite3e).not.toBe(TRANSHUMAN);
  });

  it('does not classify a doc that merely name-drops "Transhuman Space" (e23 ad page)', () => {
    // An adventure's product-catalog page mentions the title once; it is not the
    // Transhuman Space Lite and must not win the transhuman slot.
    const advAd =
      'FURTHER ADVENTURES ... e23 sells high-quality game adventures ... ' +
      'Other GURPS titles available: GURPS Transhuman Space, GURPS WWII, and more. Warehouse 23.';
    const s = classifySources([advAd, TRANSHUMAN, WW2LITE]);
    expect(s.transhuman).toBe(TRANSHUMAN); // the real Lite (Bioroid/Cybershell/Infomorph), not the ad
    expect(s.wwii).toBe(WW2LITE);
  });
});

describe('buildBaseline (core 4e Lite)', () => {
  const b = buildBaseline(LITE4E);
  it('captures core advantage/disadvantage/skill names', () => {
    expect(b.advantages.has(normName('Combat Reflexes'))).toBe(true);
    expect(b.advantages.has(normName('Acute Senses'))).toBe(true);
    expect(b.skills.has(normName('Acrobatics'))).toBe(true);
    expect(b.disadvantages.size).toBeGreaterThan(5);
  });
});

describe('parseSkillCategories', () => {
  const map = parseSkillCategories(SKILL_CATEGORIES);
  it('maps skills to their 4e category', () => {
    expect(map.size).toBeGreaterThan(50);
    expect(categoryFor(map, 'Animal Handling', 'Animal Handling')).toBe('Animal');
  });
});
