// Node-side PDF text extraction for tests, using the pdfjs *legacy* build and
// the SAME page-assembly logic as the browser app (src/lib/engine/extractText).
// This guarantees tests run against the real PDF source, exactly as the running
// app would extract it.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { documentToText, type PdfLike } from '../lib/engine/extractText';

const standardFontDataUrl = fileURLToPath(
  new URL('../../node_modules/pdfjs-dist/standard_fonts/', import.meta.url)
);

export async function extractPdfFile(path: string): Promise<string> {
  const data = new Uint8Array(readFileSync(path));
  const pdf = await getDocument({ data, isEvalSupported: false, standardFontDataUrl }).promise;
  return documentToText(pdf as unknown as PdfLike);
}
