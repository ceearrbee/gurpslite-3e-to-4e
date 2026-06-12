// Shared builder for the expansion sections (Transhuman Space, WWII). Each
// expansion is a GURPS Lite reskin: base content in the single-line header
// format, plus expansion-specific content that may use a compendium format
// ("Name: prose… cost points."). We scan the whole document for both formats,
// split advantages/disadvantages by cost sign, convert through the GURPS Update
// tables, and keep only what ADDS to core 4e Lite (delta vs the 4e baseline).

import type { ConversionResult, ConvertedEntry, SourceEntry } from '../engine/types';
import { type ClassifiedSources, sliceSection } from '../engine/normalize';
import { parseAdvantageTable, parseDisadvantageTable, parseSkillTable } from '../engine/tableParser';
import { scanCompendiumTraits, scanSkillHeaders, scanTraitHeaders } from '../engine/sourceParser';
import { convertSkillEntries, convertTraitEntries, normName } from '../engine/convert';
import { parseEquipment } from '../engine/equipment';
import { buildBaseline, inBaseline } from '../engine/baseline';
import { assembleDocument } from '../engine/document';

const isDisadvantage = (e: SourceEntry) => (e.rawCost ?? '').startsWith('-');

export function buildExpansion(
  moduleName: string,
  sourceText: string,
  src: ClassifiedSources
): ConversionResult {
  const advMap = parseAdvantageTable(src.update!);
  const disMap = parseDisadvantageTable(src.update!);
  const skillMap = parseSkillTable(src.update!);
  const baseline = src.lite4e ? buildBaseline(src.lite4e) : null;
  const ref = moduleName;

  // Base content uses the strict single-line header (scanned doc-wide); the
  // compendium "Name: prose… cost." format only appears in dedicated sections
  // (e.g. Transhuman's "RACIAL AND SUPER ADVANTAGES/DISADVANTAGES"), so scan it
  // just there to avoid matching ordinary "Term: definition" prose.
  const compendiumRegion = sliceSection(
    sourceText,
    /RACIAL AND SUPER/i,
    /ENHANCEMENTS AND LIMITATIONS|(^|\n)EQUIPMENT\b/i
  );

  // Gather traits in both formats, dedupe by name, and split into advantages /
  // disadvantages by the sign of the cost.
  const traitsByName = new Map<string, SourceEntry>();
  for (const e of [...scanTraitHeaders(sourceText, 'advantage', ref), ...scanCompendiumTraits(compendiumRegion, ref)]) {
    const key = normName(e.name);
    if (key && !traitsByName.has(key)) traitsByName.set(key, e);
  }
  const allTraits = [...traitsByName.values()];
  const advSrc = allTraits.filter((e) => !isDisadvantage(e));
  const disSrc = allTraits.filter(isDisadvantage);

  // Skip anything the GURPS Update conversion tables don't list: without an
  // Update row there is no defined 4e equivalent, so it's omitted.
  const rawAdv = convertTraitEntries(advSrc, advMap, 'advantage').map((e) => ({ ...e, category: 'Advantages' }));
  const rawDis = convertTraitEntries(disSrc, disMap, 'disadvantage').map((e) => ({ ...e, category: 'Disadvantages' }));
  const rawSk = convertSkillEntries(scanSkillHeaders(sourceText, ref), skillMap).map((e) => ({ ...e, category: 'Skills' }));

  let adv: ConvertedEntry[] = rawAdv.filter((e) => e.matched);
  let dis: ConvertedEntry[] = rawDis.filter((e) => e.matched);
  let sk: ConvertedEntry[] = rawSk.filter((e) => e.matched);

  const skippedEntries: { name: string; category: string; reason: string }[] = [
    ...rawAdv,
    ...rawDis,
    ...rawSk,
  ]
    .filter((e) => !e.matched)
    .map((e) => ({ name: e.name, category: e.category || 'Unknown', reason: 'No GURPS Update conversion row' }));

  if (baseline) {
    const baselineFilter = (list: ConvertedEntry[], baseSet: Set<string>) => {
      const kept: ConvertedEntry[] = [];
      for (const e of list) {
        if (!inBaseline(baseSet, e)) {
          kept.push(e);
        }
      }
      return kept;
    };
    adv = baselineFilter(adv, baseline.advantages);
    dis = baselineFilter(dis, baseline.disadvantages);
    sk = baselineFilter(sk, baseline.skills);
  }

  const items: ConvertedEntry[] = parseEquipment(sourceText).map((it) => ({
    name: it.name,
    original3e: it.original,
    changes: [
      { field: 'status', before: '3e item', after: it.changeNote, ruleQuote: it.original, ruleRef: ref },
    ],
    reconstructed4e:
      `### ${it.name}\n\n` +
      it.stats.map((s) => `**${s.label}:** ${s.value}`).join('\n\n') +
      `\n\n_${it.changeNote}_`,
    matched: true,
    seeNote: false,
    category: 'Items',
  }));

  const entries = [...adv, ...dis, ...sk, ...items];
  return {
    moduleName,
    sectionSummary: `Adds ${adv.length} advantages, ${dis.length} disadvantages, ${sk.length} skills, ${items.length} items · ${skippedEntries.length} skipped`,
    updateExcerpt: '',
    entries,
    document4e: assembleDocument(entries),
    skippedEntries,
  };
}
