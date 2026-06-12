import { describe, expect, it } from 'vitest';
import { LITE3E, UPDATE } from '../../test/fixtures';
import { classifySources, stripPdfNoise } from './normalize';

describe('stripPdfNoise', () => {
  it('removes page markers and repeating table headers', () => {
    const dirty = '--- Page 5 ---\n3e Advantage Cost 4e Advantage Cost\nAmbidexterity 15 Ambidexterity 5\nGURPS UPDATE 5';
    const clean = stripPdfNoise(dirty);
    expect(clean).toBe('Ambidexterity 15 Ambidexterity 5');
  });

  it('removes the split "G URPS" footer form', () => {
    expect(stripPdfNoise('Foo bar\n2G URPS UPDATE\nBaz')).toBe('Foo bar\nBaz');
  });
});

describe('classifySources', () => {
  it('distinguishes GURPS Update from GURPS Lite 3e', () => {
    const s = classifySources([UPDATE, LITE3E]);
    expect(s.update).toBeDefined();
    expect(s.lite3e).toBeDefined();
    // GURPS Lite 3e mentions "World War II" in prose but is NOT the WWII book.
    expect(s.wwii).toBeUndefined();
  });
});
