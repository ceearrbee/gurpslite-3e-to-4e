// Assemble the per-module "4e Document": a single markdown string that renders,
// in the two-column GURPS book layout, the reconstructed 4e content grouped by
// category. This is the directly-usable output (as opposed to the audit grid).

import type { ConvertedEntry } from './types';

/**
 * Group entries by their category, preserving first-seen order. Entries without
 * a category fall under a generic heading so nothing is silently dropped. Shared
 * by `assembleDocument` (markdown blob) and the per-entry document renderer.
 */
export function groupByCategory(entries: ConvertedEntry[]): [string, ConvertedEntry[]][] {
  const order: string[] = [];
  const groups = new Map<string, ConvertedEntry[]>();
  for (const e of entries) {
    const cat = e.category ?? 'Converted Entries';
    if (!groups.has(cat)) {
      groups.set(cat, []);
      order.push(cat);
    }
    groups.get(cat)!.push(e);
  }
  return order.map((cat) => [cat, groups.get(cat)!]);
}

export function assembleDocument(
  entries: ConvertedEntry[],
  opts: { preamble?: string } = {}
): string {
  const parts: string[] = [];
  if (opts.preamble) parts.push(opts.preamble.trim());

  for (const [cat, catEntries] of groupByCategory(entries)) {
    parts.push(`## ${cat}`);
    for (const e of catEntries) {
      parts.push(e.reconstructed4e.trim());
    }
  }

  return parts.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
}
