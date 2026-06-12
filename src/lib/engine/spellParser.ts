// Parse the GURPS Lite 3e magic section into structured spell blocks so the
// converter can render them as proper 4e spell entries. The 3e spell format is:
//
//   <Name> <Class>            e.g. "Daze Resisted by HT", "Create Fire Area"
//   <description prose...>
//   Time to Cast: ...         (any of these stat lines, possibly combined or wrapped)
//   Duration: ...
//   Cost: ... / Base Cost: ...
//   Prerequisite: ...
//
// per the "Properties of Spells" definitions in GURPS Lite.

import { stripPdfNoise } from './normalize';

export type SpellStat = { label: string; value: string };
export type SpellEntry = {
  name: string;
  class3e: string; // "Regular" | "Area" | "Missile" | "Resisted by IQ" | ...
  description: string[]; // dehyphenated paragraph(s)
  stats: SpellStat[];
};

const SPELL_CLASS = 'Regular|Area|Missile|Melee|Blocking|Resisted by (?:IQ|HT|Will|ST|DX|Per)';
const SPELL_HEADER = new RegExp(`^([A-Z][A-Za-z '/-]+?)\\s+(${SPELL_CLASS})$`);
const STAT_LABEL_G = /\b(Time to Cast|Duration|Base Cost|Cost|Prerequisite)\s*:/g;

/** Join wrapped lines, repairing hyphenated line-breaks and collapsing space. */
export function dehyphenate(text: string): string {
  return text
    .replace(/(\w)-\n(\w)/g, '$1$2')
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseStats(region: string): SpellStat[] {
  const matches = [...region.matchAll(STAT_LABEL_G)];
  const stats: SpellStat[] = [];
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const valueStart = (m.index ?? 0) + m[0].length;
    const valueEnd = i + 1 < matches.length ? matches[i + 1].index : region.length;
    const value = region.slice(valueStart, valueEnd).trim();
    if (value) stats.push({ label: m[1], value });
  }
  return stats;
}

function finalizeSpell(name: string, class3e: string, bufferLines: string[]): SpellEntry {
  const buffer = bufferLines.join('\n');
  const firstStat = buffer.search(STAT_LABEL_G);
  STAT_LABEL_G.lastIndex = 0; // search() leaves no state, but be explicit
  if (firstStat === -1) {
    return { name, class3e, description: bufferLines.length ? [dehyphenate(buffer)] : [], stats: [] };
  }
  const descText = dehyphenate(buffer.slice(0, firstStat));
  const statRegion = dehyphenate(buffer.slice(firstStat));
  return {
    name,
    class3e,
    description: descText ? [descText] : [],
    stats: parseStats(statRegion),
  };
}

/**
 * Parse the spell list (the text from "SOME COMMON SPELLS" onward) into spells.
 * Pass the already-sliced spells region; non-spell trailing sections should be
 * removed by the caller via sliceSection.
 */
export function parseSpells(spellsText: string): SpellEntry[] {
  const lines = stripPdfNoise(spellsText)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const spells: SpellEntry[] = [];
  let name: string | null = null;
  let class3e = '';
  let buffer: string[] = [];

  for (const line of lines) {
    const m = line.match(SPELL_HEADER);
    if (m) {
      if (name) spells.push(finalizeSpell(name, class3e, buffer));
      name = m[1].trim();
      class3e = m[2].trim();
      buffer = [];
    } else if (name) {
      buffer.push(line);
    }
  }
  if (name) spells.push(finalizeSpell(name, class3e, buffer));
  return spells;
}
