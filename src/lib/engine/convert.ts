// Layer 3a: match each parsed 3e source entry to its Update-table mapping,
// produce the audited list of changes, and attach the reconstructed 4e block.

import type {
  AdvantageMapping,
  Change,
  ConvertedEntry,
  SkillMapping,
  Skill3eType,
  Skill4eType,
  SourceEntry,
} from './types';
import { costToPoints, formatCost, formatSkillType, reconstructSkill, reconstructTrait } from './reconstruct';
import { wrapDescription } from './descriptions';

/** Normalize a trait/skill name for matching between source and table. */
export function normName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(s\)/g, '')
    .replace(/\/tl/g, '')
    .replace(/[*†]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const ADV_RULE_REF = 'GURPS Update, Advantage Conversion Table';
const DISADV_RULE_REF = 'GURPS Update, Disadvantage Conversion Table';
const SKILL_RULE_REF = 'GURPS Update, Skill Conversion Table';

function origTraitBlock(entry: SourceEntry): string {
  return `**${entry.name} ${entry.rawCost ?? ''}**\n\n${wrapDescription(entry.description.join('\n'))}`.trim();
}

function origSkillBlock(entry: SourceEntry): string {
  return `**${entry.name} ${entry.rawType ?? ''}**\n\n${wrapDescription(entry.description.join('\n'))}`.trim();
}

// Find a mapping for a source entry: exact normalized match first, then a prefix
// match (handles wrapped specializations), then -- for umbrella "(s)" entries --
// rows sharing the first word, surfaced as a multi-target note.
function findAdvMapping(
  entry: SourceEntry,
  mappings: AdvantageMapping[]
): { mapping: AdvantageMapping | null; related: AdvantageMapping[] } {
  const n = normName(entry.name);
  const exact = mappings.find((m) => normName(m.name3e) === n);
  if (exact) return { mapping: exact, related: [] };
  const prefix = mappings.find(
    (m) => normName(m.name3e).startsWith(n) || n.startsWith(normName(m.name3e))
  );
  if (prefix) return { mapping: prefix, related: [] };
  if (/\(s\)/.test(entry.name)) {
    const firstWord = n.split(' ')[0];
    const related = mappings.filter((m) => normName(m.name3e).split(' ')[0] === firstWord);
    if (related.length) return { mapping: null, related };
  }
  return { mapping: null, related: [] };
}

export function convertTraitEntries(
  entries: SourceEntry[],
  mappings: AdvantageMapping[],
  kind: 'advantage' | 'disadvantage'
): ConvertedEntry[] {
  const ruleRef = kind === 'advantage' ? ADV_RULE_REF : DISADV_RULE_REF;
  return entries.map((entry) => {
    const { mapping, related } = findAdvMapping(entry, mappings);
    const changes: Change[] = [];

    if (!mapping && related.length) {
      changes.push({
        field: 'note',
        before: entry.name,
        after: related.map((r) => `${r.name4e ?? 'see note'} (${costToPoints(r.cost4e) || 'see note'})`).join('; '),
        ruleQuote: related.map((r) => r.raw).join(' | '),
        ruleRef,
      });
    } else if (mapping) {
      if (mapping.seeNote || !mapping.name4e) {
        changes.push({
          field: 'status',
          before: `${entry.name} (3e)`,
          after: 'See GURPS Update note',
          ruleQuote: mapping.raw,
          ruleRef,
        });
      } else {
        const name4e = mapping.modifier4e ? `${mapping.name4e} ${mapping.modifier4e}` : mapping.name4e;
        if (normName(mapping.name4e) !== normName(entry.name) || mapping.modifier4e) {
          changes.push({
            field: 'name',
            before: entry.name,
            after: name4e,
            ruleQuote: mapping.raw,
            ruleRef,
          });
        }
        const before = entry.rawCost ?? '';
        const after = costToPoints(mapping.cost4e);
        if (after && normalizeCostPhrase(before) !== normalizeCostPhrase(after)) {
          changes.push({ field: 'cost', before, after, ruleQuote: mapping.raw, ruleRef });
        }
      }
    }

    // Umbrella "(s)" entries (e.g. "Acute Sense(s)") have no single 4e row but
    // map to a family of 4e traits; render that family rather than "not found".
    const reconstructed4e =
      !mapping && related.length
        ? `### ${entry.name}\n4e: ${related
            .map((r) => `${r.name4e ?? entry.name} (${costToPoints(r.cost4e) || 'see note'})`)
            .join('; ')}\n\n${wrapDescription(entry.description.join('\n'))}`.trim()
        : reconstructTrait(entry, mapping);

    return {
      name: entry.name,
      original3e: origTraitBlock(entry),
      changes,
      reconstructed4e,
      matched: !!mapping || related.length > 0,
      seeNote: !!mapping?.seeNote,
    };
  });
}

function typeChanged(t3: Skill3eType, t4: Skill4eType): boolean {
  // Difficulty is comparable directly; the controlling attribute always changes
  // representation (P/M -> a named attribute), so report when difficulty differs
  // or when the 4e attribute is something other than the obvious DX/IQ default.
  return t3.difficulty !== t4.difficulty;
}

export function convertSkillEntries(
  entries: SourceEntry[],
  mappings: SkillMapping[]
): ConvertedEntry[] {
  return entries.map((entry) => {
    const n = normName(entry.name);
    const mapping =
      mappings.find((m) => normName(m.name3e) === n) ??
      mappings.find((m) => normName(m.name3e).startsWith(n) || n.startsWith(normName(m.name3e))) ??
      null;
    const changes: Change[] = [];

    if (mapping) {
      if (mapping.seeNote || !mapping.name4e || !mapping.type4e) {
        changes.push({
          field: 'status',
          before: `${entry.name} (3e)`,
          after: 'See GURPS Update note',
          ruleQuote: mapping.raw,
          ruleRef: SKILL_RULE_REF,
        });
      } else {
        const name4e = mapping.modifier4e ? `${mapping.name4e} ${mapping.modifier4e}` : mapping.name4e;
        if (normName(mapping.name4e) !== n || mapping.modifier4e) {
          changes.push({
            field: 'name',
            before: entry.name,
            after: name4e,
            ruleQuote: mapping.raw,
            ruleRef: SKILL_RULE_REF,
          });
        }
        changes.push({
          field: 'type',
          before: `${mapping.type3e.class}/${mapping.type3e.difficulty}`,
          after: formatSkillType(mapping.type4e),
          ruleQuote: mapping.raw,
          ruleRef: SKILL_RULE_REF,
        });
        // Suppress a pure no-op type "change" when difficulty is unchanged and
        // the 4e attribute is the conventional one; keep it otherwise.
        if (!typeChanged(mapping.type3e, mapping.type4e) && mapping.type4e.attr === defaultAttr(mapping.type3e)) {
          changes.pop();
        }
      }
    }

    return {
      name: entry.name,
      original3e: origSkillBlock(entry),
      changes,
      reconstructed4e: reconstructSkill(entry, mapping),
      matched: !!mapping,
      seeNote: !!mapping?.seeNote,
      name4e: mapping?.name4e ?? entry.name,
    };
  });
}

function defaultAttr(t: Skill3eType): string {
  return t.class === 'P' ? 'DX' : 'IQ';
}

function normalizeCostPhrase(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').replace(/\bpoints?\b/g, '').replace(/\s+/g, ' ').trim();
}

// Re-export for convenience to callers/tests.
export { formatCost };
