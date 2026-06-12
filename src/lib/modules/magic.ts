import type { ConversionResult, ConvertedEntry } from '../engine/types';
import { classifySources, sliceSection, stripPdfNoise } from '../engine/normalize';
import { dehyphenate, parseSpells, type SpellEntry } from '../engine/spellParser';
import { reconstructSpell } from '../engine/reconstruct';
import { assembleDocument } from '../engine/document';
import { parseAdvantageTable } from '../engine/tableParser';
import { parseTraitSection } from '../engine/sourceParser';
import { convertTraitEntries } from '../engine/convert';
import { wrapDescription } from '../engine/descriptions';

const RULE_REF = 'GURPS Update, Magic';

// Sub-headings inside the GURPS Lite "MAGIC" rules prose, promoted to ### so the
// 4e document reads cleanly.
const RULE_SUBHEADS = [
  'Basic Concepts',
  'Properties of Spells',
  'Casting Spells',
  'Maintaining Spells',
  'Canceling Spells',
  'Classes of Spells',
];

function formatRulesProse(text: string): string {
  const lines = stripPdfNoise(text)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const out: string[] = [];
  let buf: string[] = [];
  const flush = () => {
    if (buf.length) {
      out.push(dehyphenate(buf.join('\n')));
      buf = [];
    }
  };
  for (const line of lines) {
    if (line === 'MAGIC') continue;
    if (RULE_SUBHEADS.includes(line)) {
      flush();
      out.push(`### ${line}`);
    } else {
      buf.push(line);
    }
  }
  flush();
  // The one quick-and-dirty magic change also applies to the rules prose.
  return out.join('\n\n').replace(/resisted by IQ/gi, 'resisted by Will');
}

function spellOriginal3e(spell: SpellEntry): string {
  const parts = [`### ${spell.name}`, `*${spell.class3e}*`];
  const desc = wrapDescription(spell.description.join('\n'));
  if (desc) parts.push(desc);
  for (const s of spell.stats) parts.push(`**${s.label}:** ${s.value}`);
  return parts.join('\n\n');
}

export async function convertMagicSystem(
  texts: string[],
  onProgress: (status: string) => void
): Promise<ConversionResult> {
  onProgress('Classifying uploaded PDFs...');
  const src = classifySources(texts);

  if (!src.update || !src.lite3e) {
    return {
      moduleName: 'Magic',
      sectionSummary: '',
      updateExcerpt: '',
      entries: [],
      document4e: '',
      error: 'Both the GURPS Lite 3e and GURPS Update PDFs are required for magic conversion.',
    };
  }

  // Prefer the exact wording from the user's own GURPS Update PDF (shown only in
  // their session). The fallback is our own paraphrase of the mechanic, so no
  // verbatim SJG prose ships in this repository.
  const ruleQuote =
    src.update
      .match(/spells that were resisted by[\s\S]{0,80}?Fourth Edition/i)?.[0]
      ?.replace(/\s+/g, ' ')
      .trim() ??
    'GURPS Update, Magic: spells resisted by IQ in 3e are resisted by Will in 4e.';

  onProgress('Parsing the magic rules and spell list...');
  // Anchor on distinctive phrases, not the bare word "MAGIC"/"GAME WORLDS",
  // which also appear as table-of-contents entries ("MAGIC . . . 30").
  const magicSection = sliceSection(
    src.lite3e,
    /MAGIC\s+Magic is a fickle/i,
    /GAME WORLDS\s+When designing/i
  );
  const splitIdx = magicSection.search(/SOME COMMON SPELLS/i);
  const rulesProse = splitIdx >= 0 ? magicSection.slice(0, splitIdx) : magicSection;
  const spellsText = splitIdx >= 0 ? magicSection.slice(splitIdx) : '';

  const spells = parseSpells(spellsText);

  onProgress('Reconstructing 4e spell blocks...');
  const entries: ConvertedEntry[] = spells.map((spell) => {
    const wasIqResisted = /Resisted by IQ\b/i.test(spell.class3e);
    return {
      name: spell.name,
      original3e: spellOriginal3e(spell),
      changes: wasIqResisted
        ? [
            {
              field: 'status' as const,
              before: 'Resisted by IQ',
              after: 'Resisted by Will',
              ruleQuote,
              ruleRef: RULE_REF,
            },
          ]
        : [],
      reconstructed4e: reconstructSpell(spell),
      matched: true,
      seeNote: false,
      category: 'Spells',
    };
  });

  // Magic's trait addition to core 4e Lite: the Magery / Magical Aptitude advantage.
  const advMap = parseAdvantageTable(src.update);
  // Magery is added only if the Update advantage table actually lists it; spells
  // are kept regardless, as the Update tables don't enumerate individual spells.
  const rawMageryEntries = convertTraitEntries(
    parseTraitSection(src.lite3e, 'advantage').filter((e) => /Magery|Magical Aptitude/i.test(e.name)),
    advMap,
    'advantage'
  );

  const mageryEntries = rawMageryEntries
    .filter((e) => e.matched)
    .map((e) => ({ ...e, category: 'Advantages' }));
  entries.unshift(...mageryEntries);

  const skippedEntries = rawMageryEntries
    .filter((e) => !e.matched)
    .map((e) => ({ name: e.name, category: 'Advantages', reason: 'No GURPS Update conversion row' }));

  const preamble = `## The Magic System\n\n${wrapDescription(formatRulesProse(rulesProse))}`;
  const document4e = assembleDocument(entries, { preamble });

  return {
    moduleName: 'Magic',
    sectionSummary: `Adds the Magery advantage and ${spells.length} spells · ${skippedEntries.length} skipped`,
    // No verbatim SJG prose shipped; the per-entry audit cites the user's own PDF.
    updateExcerpt: '',
    entries,
    document4e,
    preamble,
    skippedEntries,
  };
}
