// Core section: the base GURPS Lite 3e → 4e conversion of advantages,
// disadvantages and skills. The global secondary-characteristic changes are not
// listed here; they already define core 4e Lite, and are only worth showing
// where an expansion specifically introduces them.

import type { ConversionResult, ConvertedEntry } from '../engine/types';
import { classifySources } from '../engine/normalize';
import { parseAdvantageTable, parseDisadvantageTable, parseSkillTable } from '../engine/tableParser';
import { parseSkillSection, parseTraitSection } from '../engine/sourceParser';
import { convertSkillEntries, convertTraitEntries } from '../engine/convert';
import { assembleDocument } from '../engine/document';

export async function convertCore(
  texts: string[],
  onProgress: (status: string) => void
): Promise<ConversionResult> {
  onProgress('Classifying uploaded PDFs...');
  const src = classifySources(texts);
  if (!src.update || !src.lite3e) {
    return {
      moduleName: 'Core (3e → 4e Base)',
      sectionSummary: '',
      updateExcerpt: '',
      entries: [],
      document4e: '',
      error: 'Both the GURPS Lite 3e and GURPS Update PDFs are required for the core conversion.',
    };
  }

  onProgress('Converting base advantages, disadvantages and skills...');
  const advMap = parseAdvantageTable(src.update);
  const disMap = parseDisadvantageTable(src.update);
  const skillMap = parseSkillTable(src.update);

  // Skip anything with no GURPS Update conversion-table row: the Update is the
  // authority for the base 3e → 4e conversion, so a trait/skill it doesn't list
  // has no defined 4e equivalent and is omitted.
  const allEntries: ConvertedEntry[] = [
    ...convertTraitEntries(parseTraitSection(src.lite3e, 'advantage'), advMap, 'advantage').map((e) => ({
      ...e,
      category: 'Advantages',
    })),
    ...convertTraitEntries(parseTraitSection(src.lite3e, 'disadvantage'), disMap, 'disadvantage').map(
      (e) => ({ ...e, category: 'Disadvantages' })
    ),
    ...convertSkillEntries(parseSkillSection(src.lite3e), skillMap).map((e) => ({ ...e, category: 'Skills' })),
  ];

  const entries = allEntries.filter((e) => e.matched);
  const skippedEntries = allEntries
    .filter((e) => !e.matched)
    .map((e) => ({
      name: e.name,
      category: e.category || 'Unknown',
      reason: 'No GURPS Update conversion row',
    }));

  const changed = entries.filter((e) => e.changes.length > 0).length;
  return {
    moduleName: 'Core (3e → 4e Base)',
    sectionSummary: `${entries.length} base entries converted · ${changed} changed · ${skippedEntries.length} skipped`,
    updateExcerpt: '',
    entries,
    document4e: assembleDocument(entries),
    skippedEntries,
  };
}

