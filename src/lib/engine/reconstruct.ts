// Layer 3b: deterministic builders that render a 4e-style block from a parsed
// 3e source entry plus its table mapping. Everything is derived from the PDFs:
// the 4e name/cost/type come from the Update table; the description prose is
// taken verbatim from the 3e source (the PDFs contain no rewritten 4e prose for
// these entries).

import type { AdvantageMapping, Cost, Skill4eType, SkillMapping, SourceEntry } from './types';
import type { SpellEntry } from './spellParser';
import { wrapDescription } from './descriptions';

/** Canonical text for a parsed cost token. */
export function formatCost(c: Cost): string {
  switch (c.kind) {
    case 'fixed':
      return String(c.value);
    case 'perLevel':
      return `${c.value}/level`;
    case 'perUnit':
      return `${c.value}/${c.unit}`;
    case 'choice':
      return c.sep === 'or' ? c.values.join(' or ') : c.values.join('/');
    case 'range':
      return `${c.min} to ${c.max}`;
    case 'variable':
      return 'Variable';
    case 'raw':
      return c.text;
  }
}

/** Cost rendered as a points phrase for a trait header, e.g. "5 points/level". */
export function costToPoints(c: Cost | null): string {
  if (!c) return '';
  if (c.kind === 'variable') return 'Variable points';
  if (c.kind === 'perLevel') return `${c.value} points/level`;
  return `${formatCost(c)} points`;
}

export function formatSkillType(t: Skill4eType): string {
  return `${t.attr}/${t.difficulty}`;
}

function descriptionBlock(entry: SourceEntry): string {
  return wrapDescription(entry.description.join('\n'));
}

export function reconstructTrait(
  entry: SourceEntry,
  mapping: AdvantageMapping | null
): string {
  const desc = descriptionBlock(entry);
  if (!mapping) {
    return `### ${entry.name} ${entry.rawCost ?? ''}\n\n${desc}`.trim();
  }
  if (mapping.seeNote || !mapping.name4e) {
    return `### ${entry.name} (see GURPS Update note)\n\n${desc}`.trim();
  }
  const name = mapping.modifier4e ? `${mapping.name4e} ${mapping.modifier4e}` : mapping.name4e;
  const cost = costToPoints(mapping.cost4e);
  return `### ${name} ${cost}\n\n${desc}`.trim();
}

export function reconstructSkill(entry: SourceEntry, mapping: SkillMapping | null): string {
  const desc = descriptionBlock(entry);
  if (!mapping) {
    return `### ${entry.name} ${entry.rawType ?? ''}\n\n${desc}`.trim();
  }
  if (mapping.seeNote || !mapping.name4e || !mapping.type4e) {
    return `### ${entry.name} (see GURPS Update note)\n\n${desc}`.trim();
  }
  const name = mapping.modifier4e ? `${mapping.name4e} ${mapping.modifier4e}` : mapping.name4e;
  return `### ${name} (${formatSkillType(mapping.type4e)})\n\n${desc}`.trim();
}

/** "Resisted by IQ" → "Resisted by Will" (the one quick-and-dirty magic rule). */
export function convertSpellClass(class3e: string): string {
  return class3e.replace(/Resisted by IQ\b/i, 'Resisted by Will');
}

export function reconstructSpell(spell: SpellEntry): string {
  const parts: string[] = [`### ${spell.name}`, `*${convertSpellClass(spell.class3e)}*`];
  const desc = wrapDescription(spell.description.join('\n'));
  if (desc) parts.push(desc);
  for (const stat of spell.stats) {
    parts.push(`**${stat.label}:** ${stat.value}`);
  }
  return parts.join('\n\n').trim();
}
