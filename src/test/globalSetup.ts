// Vitest global setup: extract the source PDFs once into a gitignored cache so
// fixtures.ts can read them synchronously. The .txt files are generated here in
// the pipeline; they are never a committed source. Missing PDFs (e.g. CI) are
// skipped — vitest.config.ts excludes the tests that would need them.
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extractPdfFile } from './extractPdf';
import { PDF_SOURCES, missingPdfs, pdfPath } from './pdfSources';

export const CACHE_DIR = fileURLToPath(
  new URL('../../node_modules/.pdf-cache', import.meta.url)
);

export default async function setup() {
  const missing = missingPdfs();
  if (missing.length) {
    console.warn(
      `Source PDFs not found (${missing.join(', ')}); ` +
        'fixture-based tests are excluded. See src/test/pdfSources.ts.'
    );
  }
  mkdirSync(CACHE_DIR, { recursive: true });
  for (const [name, pdf] of Object.entries(PDF_SOURCES)) {
    const src = pdfPath(pdf);
    if (!existsSync(src)) continue;
    const out = `${CACHE_DIR}/${name}.txt`;
    // Re-extract only when missing or older than the PDF.
    if (existsSync(out) && statSync(out).mtimeMs >= statSync(src).mtimeMs) continue;
    writeFileSync(out, await extractPdfFile(src), 'utf8');
  }
}
