// Export the consolidated 4e Document as a standalone HTML file, or as a
// GURPS-supplement-styled PDF. Both reuse each section's already-assembled
// `document4e` markdown, render it with the same react-markdown the app uses, and
// honor the "hide descriptions" toggle. renderToStaticMarkup (react-dom)
// produces a static HTML string offline; the PDF path adds page numbers and
// running heads via the Paged.js polyfill (loaded only into the print window).

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { ConversionResult } from './engine/types';
import { applyDescriptionVisibility } from './engine/descriptions';

const DISCLAIMER =
  'This is an unofficial fan-made conversion aid; it is not official and is not endorsed by ' +
  'or affiliated with Steve Jackson Games. GURPS is a trademark of Steve Jackson Games, and ' +
  'its rules and art are copyrighted by Steve Jackson Games. All rights are reserved by Steve ' +
  'Jackson Games. This game aid is released for free distribution, not for resale, under the ' +
  'permissions granted in the Steve Jackson Games Online Policy ' +
  '(http://www.sjgames.com/general/online_policy.html).';

// GURPS 4e supplement interior styling. Body is Times 10.5/12 justified two
// columns (the real GURPS body font); heads are black and ruled in a Korinna-
// style web-safe serif; sidebars are tinted boxes. The @page rules supply the
// page number and running header, which Paged.js renders for the PDF path. We
// deliberately avoid SJG trade dress (logos, cover/puzzle-piece look) so the
// output is never mistaken for an official release; the disclaimer stays.
const SUPPLEMENT_CSS = `
  :root {
    --body: 'Times New Roman', Times, serif;
    --head: 'Bookman Old Style', 'URW Bookman', 'URW Bookman L', Georgia, 'Times New Roman', serif;
    --rule: #1a1a1a;
    --box: #ececec;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; background: #fff; color: #000;
    font: 10.5pt/12pt var(--body);
    text-align: left; hyphens: auto; -webkit-hyphens: auto;
  }
  /* Only body prose is justified; headings/entry lines stay left-aligned so a
     short "Name  cost" line isn't stretched edge-to-edge. */
  .supplement p, .supplement li, blockquote { text-align: justify; }
  h1, h2, h3 { text-align: left; }
  .export-container { max-width: 7.5in; margin: 0 auto; padding: 0.5in; }
  .export-toc {
    margin: 0 0 1.5rem 0; padding: 0.5rem 0.75rem;
    border: 1px solid #bbb; background: var(--box);
  }
  .export-toc h2 { font: 700 13pt var(--head); margin: 0 0 0.35rem 0; border: none; color: #000; }
  .export-toc ul { margin: 0; padding-left: 1.25rem; }
  .export-toc a { color: #000; text-decoration: none; }
  .supplement { column-count: 2; column-gap: 0.3in; column-rule: 0.5pt solid #c9c9c9; }
  h1 {
    font: 700 22pt var(--head); color: #000; letter-spacing: 0.2px;
    border-bottom: 3px solid var(--rule); column-span: all;
    margin: 0.2in 0 0.12in 0; padding-bottom: 2px;
    string-set: chapter content(text);
  }
  h2 {
    font: 700 15pt var(--head); color: #000;
    border-bottom: 1.5px solid var(--rule); column-span: all;
    margin: 0.18in 0 0.08in 0; padding-bottom: 1px;
  }
  h3 {
    font: 700 11pt var(--body); color: #000;
    margin: 0.1in 0 0.02in 0; break-after: avoid;
  }
  p { margin: 0 0 0.06in 0; }
  strong { font-weight: 700; color: #000; }
  em { font-style: italic; }
  ul, ol { margin: 0 0 0.06in 1.1em; padding: 0; }
  blockquote {
    margin: 0 0 0.1in 0; padding: 0.08in 0.12in;
    background: var(--box); border-left: 3px solid #888;
    font-size: 9.5pt; line-height: 11pt;
  }
  p, h3, blockquote, ul, ol, li { break-inside: avoid; }
  h3 + p { break-before: avoid; }
  footer {
    margin-top: 0.3in; padding-top: 0.08in; border-top: 1px solid #bbb;
    font: 7.5pt/10pt var(--body); color: #444; text-align: justify;
    column-span: all;
  }
  @page {
    size: 8.5in 11in;
    margin: 0.6in 0.55in 0.75in 0.55in;
    @top-center { content: string(chapter); font: italic 9pt var(--body); color: #555; }
    @bottom-center { content: counter(page); font: 9pt var(--head); color: #333; }
  }
  /* In the Paged.js PDF view each section starts on a fresh page. */
  .paged .supplement-section { break-before: page; }
  .paged .supplement-section:first-of-type { break-before: avoid; }
  /* Native (non-paged) printing of the downloaded HTML file. */
  @media print {
    .export-container { max-width: none; padding: 0; }
    .export-toc { display: none; }
  }
`;

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Render a markdown string to a static HTML fragment via react-markdown. */
function markdownToHtml(md: string): string {
  return renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkGfm] }, md));
}

/** A section is exportable if it produced a document and had no error. */
function exportable(r: ConversionResult): boolean {
  return !r.error && !!r.document4e && r.document4e.trim().length > 0;
}

export function hasExportableDocument(results: ConversionResult[]): boolean {
  return results.some(exportable);
}

/**
 * Build a complete, standalone HTML document for the 4e Document export.
 * `paged` adds the body class Paged.js keys page breaks off of (PDF path only).
 */
export function buildExportHtml(
  results: ConversionResult[],
  opts: { hideDescriptions: boolean; paged?: boolean }
): string {
  const sections = results.filter(exportable);

  const toc = sections.length
    ? `<nav class="export-toc"><h2>Contents</h2><ul>${sections
        .map((r) => `<li><a href="#sec-${slug(r.moduleName)}">${escapeHtml(r.moduleName)}</a></li>`)
        .join('')}</ul></nav>`
    : '';

  const body = sections
    .map((r) => {
      const md = applyDescriptionVisibility(r.document4e, opts.hideDescriptions);
      return (
        `<section class="supplement-section">` +
        `<h1 id="sec-${slug(r.moduleName)}">${escapeHtml(r.moduleName)}</h1>` +
        `<div class="supplement">${markdownToHtml(md)}</div>` +
        `</section>`
      );
    })
    .join('\n');

  return (
    '<!doctype html>\n' +
    '<html lang="en">\n<head>\n' +
    '<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>GURPS 4e Document</title>\n' +
    `<style>${SUPPLEMENT_CSS}</style>\n` +
    '</head>\n' +
    `<body class="${opts.paged ? 'paged' : ''}">\n` +
    `<div class="export-container">\n${toc}\n${body}\n` +
    `<footer>${escapeHtml(DISCLAIMER)}</footer>\n` +
    '</div>\n</body>\n</html>\n'
  );
}

/** Download the 4e Document as a standalone .html file (portable, browser-paginated). */
export function downloadDocumentHtml(
  results: ConversionResult[],
  opts: { hideDescriptions: boolean }
): void {
  const html = buildExportHtml(results, { ...opts, paged: false });
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'gurps-4e-document.html';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Open a GURPS-supplement print view: Paged.js paginates the document into
 * US-Letter pages with page numbers and running heads, then opens the browser's
 * print/Save-as-PDF dialog.
 */
export function exportSupplementPdf(
  results: ConversionResult[],
  opts: { hideDescriptions: boolean }
): void {
  const win = window.open('', '_blank');
  if (!win) {
    window.alert('Unable to open the print view. Please allow pop-ups for this site and try again.');
    return;
  }
  // Absolute, same-origin URL for the vendored Paged.js polyfill in public/
  // (the blank window inherits our origin, so same-origin loading works).
  const polyfill = new URL(`${import.meta.env.BASE_URL}paged.polyfill.js`, window.location.origin).href;
  const html = buildExportHtml(results, { ...opts, paged: true }).replace(
    '</body>',
    `<script>window.PagedConfig={auto:true,after:function(){window.focus();window.print();}};</script>\n` +
      `<script src="${polyfill}"></script>\n</body>`
  );
  win.document.open();
  win.document.write(html);
  win.document.close();
}
