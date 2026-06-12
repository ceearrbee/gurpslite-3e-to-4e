// End-to-end section tests. globalSetup extracts the source PDFs; these run the
// section builders exactly as App.tsx does.
import { describe, expect, it } from 'vitest';
import { LITE3E, LITE4E, UPDATE, WW2LITE, TRANSHUMAN } from '../../test/fixtures';
import { convertCore } from './core';
import { convertMagicSystem } from './magic';
import { convertTranshuman } from './transhuman';
import { convertWWII } from './wwii';

const noop = () => {};

describe('Core section', () => {
  it('converts base advantages, disadvantages and skills (no Stat Changes group)', async () => {
    const r = await convertCore([UPDATE, LITE3E], noop);
    expect(r.error).toBeUndefined();
    const cats = new Set(r.entries.map((e) => e.category));
    expect(cats).toContain('Advantages');
    expect(cats).toContain('Disadvantages');
    expect(cats).toContain('Skills');
    expect(cats.has('Stat Changes')).toBe(false);
    // Entries with no GURPS Update conversion-table row are skipped entirely.
    expect(r.entries.every((e) => e.matched)).toBe(true);
    const alert = r.entries.find((e) => e.name === 'Alertness');
    expect(alert?.reconstructed4e).toMatch(/Perception/);
    // Skipped entries are reported separately, never appear in the output, and
    // are counted in the summary.
    expect(Array.isArray(r.skippedEntries)).toBe(true);
    const entryNames = new Set(r.entries.map((e) => e.name));
    for (const s of r.skippedEntries ?? []) {
      expect(s.reason).toMatch(/Update/);
      expect(entryNames.has(s.name)).toBe(false);
    }
    expect(r.sectionSummary).toMatch(/\d+ skipped/);
  });
});

describe('Magic section', () => {
  it('adds Magery + spells, applies IQ → Will, builds a document', async () => {
    const r = await convertMagicSystem([UPDATE, LITE3E], noop);
    expect(r.error).toBeUndefined();
    expect(r.entries.some((e) => e.category === 'Spells')).toBe(true);
    expect(r.entries.some((e) => /Magery|Magical Aptitude/i.test(e.name))).toBe(true);
    expect(r.entries.every((e) => !/Resisted by IQ/.test(e.reconstructed4e))).toBe(true);
    expect(r.document4e).toContain('## The Magic System');
    expect(r.document4e).toContain('## Spells');
  });
});

describe('WWII section (expansion delta)', () => {
  it('adds WWII-specific traits/skills/items, hiding core 4e Lite entries', async () => {
    const full = await convertWWII([UPDATE, WW2LITE], noop); // no baseline → everything
    const delta = await convertWWII([UPDATE, WW2LITE, LITE4E], noop); // baseline → additions only
    expect(delta.error).toBeUndefined();
    expect(delta.entries.length).toBeLessThan(full.entries.length); // some hidden as core
    expect(delta.entries.some((e) => e.category === 'Items')).toBe(true);
    // Traits/skills with no Update row are skipped; items aren't governed by the
    // Update tables and are kept. Every surviving entry is "matched".
    expect(delta.entries.every((e) => e.matched)).toBe(true);
    // Summary is the short "Adds …" form.
    expect(delta.sectionSummary).toMatch(/^Adds \d+ advantages, \d+ disadvantages, \d+ skills, \d+ items( · \d+ skipped)?$/);
    expect(delta.updateExcerpt).toBe('');
  });
});

describe('Transhuman section', () => {
  it('parses the racial/super (compendium) traits as additions', async () => {
    const r = await convertTranshuman([UPDATE, TRANSHUMAN, LITE4E], noop);
    expect(r.error).toBeUndefined();
    expect(r.entries.length).toBeGreaterThan(0);
    const advNames = r.entries.filter((e) => e.category === 'Advantages').map((e) => e.name);
    // Amphibious is a racial/super advantage not in core 4e Lite, so it survives the delta.
    expect(advNames).toContain('Amphibious');
    expect(advNames.length).toBeLessThan(100); // not over-matching prose
    expect(r.entries.some((e) => e.category === 'Disadvantages')).toBe(true);
  });

  it('errors clearly when the Transhuman PDF is missing', async () => {
    const r = await convertTranshuman([UPDATE, LITE3E], noop);
    expect(r.error).toMatch(/Transhuman/);
  });
});
