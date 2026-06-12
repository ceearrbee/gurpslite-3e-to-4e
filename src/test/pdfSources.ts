// The source PDFs are the user's own copies of copyrighted GURPS material and
// are never committed. They live one directory above the repo by default, or
// at $GURPS_PDF_DIR. CI has none of them, so callers must tolerate absence:
// globalSetup skips extraction and vitest.config.ts excludes the fixture-based
// tests when any PDF is missing.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const PDF_DIR =
  process.env.GURPS_PDF_DIR ?? fileURLToPath(new URL('../../..', import.meta.url));

// logical fixture name -> source PDF filename in PDF_DIR
export const PDF_SOURCES: Record<string, string> = {
  update: '4eupdate.pdf',
  lite3e: 'gurpslite.pdf',
  lite4e: 'GURPS_Lite_Fourth_Edition.pdf',
  ww2lite: 'ww2lite.pdf',
  transhuman: 'lite.pdf',
  skillcategories: 'GURPS 4e - Skill Categories.pdf',
};

export const pdfPath = (file: string) => `${PDF_DIR}/${file}`;

export const missingPdfs = () =>
  Object.values(PDF_SOURCES).filter((file) => !existsSync(pdfPath(file)));
