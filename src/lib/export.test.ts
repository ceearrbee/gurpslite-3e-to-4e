import { describe, expect, it } from 'vitest';
import type { ConversionResult } from './engine/types';
import { wrapDescription } from './engine/descriptions';
import { buildExportHtml, hasExportableDocument } from './export';

const coreDoc =
  '## Advantages\n\n' +
  '### Combat Reflexes 15 points\n\n' +
  wrapDescription('You have trained reflexes and never freeze.');

const results: ConversionResult[] = [
  {
    moduleName: 'Core (3e → 4e Base)',
    sectionSummary: '',
    updateExcerpt: '',
    entries: [],
    document4e: coreDoc,
  },
  {
    // A section with no document should be skipped entirely.
    moduleName: 'Transhuman Space',
    sectionSummary: '',
    updateExcerpt: '',
    entries: [],
    document4e: '',
    error: 'missing PDF',
  },
];

describe('buildExportHtml', () => {
  it('wraps the document in a standalone supplement HTML file with TOC and disclaimer', () => {
    const html = buildExportHtml(results, { hideDescriptions: true });
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<h1 id="sec-core-3e-4e-base">Core (3e → 4e Base)</h1>');
    expect(html).toContain('class="export-toc"');
    expect(html).toContain('class="supplement"'); // GURPS two-column section body
    expect(html).toContain('Steve Jackson Games Online Policy');
    // The heading/cost survive.
    expect(html).toContain('Combat Reflexes 15 points');
  });

  it('marks the body as paged only when requested (PDF path)', () => {
    expect(buildExportHtml(results, { hideDescriptions: true, paged: true })).toContain(
      '<body class="paged">'
    );
    expect(buildExportHtml(results, { hideDescriptions: true })).toContain('<body class="">');
  });

  it('omits sections that errored or produced no document', () => {
    const html = buildExportHtml(results, { hideDescriptions: true });
    expect(html).not.toContain('Transhuman Space');
  });

  it('strips the fenced description prose when hideDescriptions is true', () => {
    const html = buildExportHtml(results, { hideDescriptions: true });
    expect(html).not.toContain('trained reflexes');
    expect(html).not.toContain('<!--DESC-->');
  });

  it('includes the description prose when hideDescriptions is false', () => {
    const html = buildExportHtml(results, { hideDescriptions: false });
    expect(html).toContain('trained reflexes');
    expect(html).not.toContain('<!--DESC-->');
  });
});

describe('hasExportableDocument', () => {
  it('is true when any section has a non-empty document', () => {
    expect(hasExportableDocument(results)).toBe(true);
  });
  it('is false when every section errored or is empty', () => {
    expect(hasExportableDocument([results[1]])).toBe(false);
  });
});
