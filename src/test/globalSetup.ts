// Vitest global setup: extract the source PDFs once into a gitignored cache so
// fixtures.ts can read them synchronously. The .txt files are generated here in
// the pipeline; they are never a committed source.
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extractPdfFile } from './extractPdf';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));
export const CACHE_DIR = `${repoRoot}/webapp/node_modules/.pdf-cache`;

// logical fixture name -> source PDF filename at the repo root
export const PDF_SOURCES: Record<string, string> = {
  update: '4eupdate.pdf',
  lite3e: 'gurpslite.pdf',
  lite4e: 'GURPS_Lite_Fourth_Edition.pdf',
  ww2lite: 'ww2lite.pdf',
  transhuman: 'lite.pdf',
  skillcategories: 'GURPS 4e - Skill Categories.pdf',
};

export default async function setup() {
  mkdirSync(CACHE_DIR, { recursive: true });
  for (const [name, pdf] of Object.entries(PDF_SOURCES)) {
    const src = `${repoRoot}/${pdf}`;
    const out = `${CACHE_DIR}/${name}.txt`;
    // Re-extract only when missing or older than the PDF.
    if (existsSync(out) && statSync(out).mtimeMs >= statSync(src).mtimeMs) continue;
    writeFileSync(out, await extractPdfFile(src), 'utf8');
  }
}
