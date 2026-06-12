import { describe, expect, it } from 'vitest';
import { applyDescriptionVisibility, wrapDescription } from './descriptions';

describe('wrapDescription', () => {
  it('fences non-empty prose and drops empty input', () => {
    expect(wrapDescription('north-finding sense')).toBe('<!--DESC-->north-finding sense<!--/DESC-->');
    expect(wrapDescription('   ')).toBe('');
    expect(wrapDescription('')).toBe('');
  });
});

describe('applyDescriptionVisibility', () => {
  const block = '### Absolute Direction 5 points\n\n' + wrapDescription('You always know which way is north.');

  it('removes the fenced prose when hiding (stats/header preserved)', () => {
    const out = applyDescriptionVisibility(block, true);
    expect(out).toContain('### Absolute Direction 5 points');
    expect(out).not.toContain('north');
    expect(out).not.toContain('<!--DESC-->');
  });

  it('keeps the prose but strips the markers when showing', () => {
    const out = applyDescriptionVisibility(block, false);
    expect(out).toContain('### Absolute Direction 5 points');
    expect(out).toContain('You always know which way is north.');
    expect(out).not.toContain('<!--DESC-->');
    expect(out).not.toContain('<!--/DESC-->');
  });

  it('collapses the blank lines left behind by a removed region', () => {
    const md = 'A\n\n' + wrapDescription('hidden prose') + '\n\nB';
    expect(applyDescriptionVisibility(md, true)).toBe('A\n\nB');
  });
});
