// Best-effort structured conversion of the weapon/gear rows in an expansion's
// EQUIPMENT section into 4e item blocks. The Lite books only include a handful
// of real table rows (the full tables live in the parent book), and PDF
// extraction loses the column gutters, so we anchor on the reliable tokens
// ($cost, weight, a damage descriptor) and apply the deterministic 4e changes
// (Snap Shot → Bulk, no Passive Defense). Values we can't read confidently are
// preserved verbatim rather than invented.

import { stripPdfNoise } from './normalize';

export type Item = {
  name: string;
  stats: { label: string; value: string }[];
  original: string;
  changeNote: string;
};

const COST = /\$[\d,]+/;
const WEIGHT = /([\d.]+)\s*lbs?\.?/;
const DMG = /\b(?:cut|imp|cr|thr|sw|pi|burn|varies)\b/i;

export function parseEquipment(section: string): Item[] {
  const items: Item[] = [];
  const seen = new Set<string>();

  for (const raw of stripPdfNoise(section).split('\n')) {
    const line = raw.trim();
    const costM = line.match(COST);
    const wM = line.match(WEIGHT);
    if (!costM || !wM || !DMG.test(line)) continue; // weapon/gear rows only

    const dmgIdx = line.search(DMG);
    const name = line.slice(0, dmgIdx).trim();
    if (!name || /[.:]$/.test(name) || name.length > 40) continue;
    if (seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());

    const mid = line.slice(dmgIdx, line.indexOf(costM[0])).trim(); // damage + combat cols
    const afterWeight = line.slice(line.indexOf(wM[0]) + wM[0].length).trim();
    const minSTm = afterWeight.match(/^([\d–-]+)/);
    const minST = minSTm ? minSTm[1] : '';
    const notes = afterWeight.replace(/^[\d–-]+\s*/, '').trim();

    // Throwing/ranged rows are "<damage> <SS> <Acc> <1/2D> <Max>" where 1/2D and
    // Max are ST-based ranges (e.g. "ST×1.5" or "ST-2"). Detect the SS number and
    // convert it to Bulk. Melee rows lack this pattern and are otherwise unchanged.
    const combat = mid;
    let changeNote = '3e melee/throwing stats carry over to 4e unchanged.';
    const ssM = mid.match(/^(?:cut|imp|cr|thr|sw|pi|burn|varies)(?:\s\S+)*?\s(\d{1,2})\s\d\s+ST[×x+-]/i);
    if (ssM) {
      const ss = parseInt(ssM[1], 10);
      const bulk = -Math.max(1, Math.round(ss / 2) - 1);
      changeNote = `Snap Shot ${ss} → Bulk ${bulk}; Passive Defense no longer applies in 4e.`;
    }

    items.push({
      name,
      stats: [
        { label: 'Damage / Combat', value: combat },
        { label: 'Cost', value: costM[0] },
        { label: 'Weight', value: wM[0] },
        ...(minST ? [{ label: 'Min ST', value: minST }] : []),
        ...(notes ? [{ label: 'Notes', value: notes }] : []),
      ],
      original: line,
      changeNote,
    });
  }
  return items;
}
