
/**
 * A pdfjs text item: only the fields we use. Marked-content items carry just
 * `type` and no text; the optional fields let both kinds flow through, and
 * `pageItemsToText` skips anything without `str`/`transform`.
 */
export type PdfTextItem = { str?: string; transform?: number[]; type?: string };

/**
 * Assemble one page's text items into a string, inserting a line break when the
 * vertical position (transform[5]) jumps by more than `threshold` units.
 */
export function pageItemsToText(items: PdfTextItem[], threshold = 4): string {
  let pageText = '';
  let lastY = -1;
  for (const item of items) {
    if (item.str === undefined || item.transform === undefined) continue;
    const y = item.transform[5];
    if (lastY !== -1 && Math.abs(lastY - y) > threshold) pageText += '\n';
    pageText += item.str;
    lastY = y;
  }
  return pageText;
}

/** Minimal shape of a loaded pdfjs document, satisfied by both builds. */
export interface PdfLike {
  numPages: number;
  getPage(n: number): Promise<{ getTextContent(): Promise<{ items: PdfTextItem[] }> }>;
}

/** Concatenate every page of a loaded pdfjs document, with page markers. */
export async function documentToText(pdf: PdfLike): Promise<string> {
  let fullText = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const { items } = await page.getTextContent();
    fullText += `--- Page ${i} ---\n${pageItemsToText(items)}\n\n`;
  }
  return fullText;
}
