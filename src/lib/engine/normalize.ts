// Layer 1: normalization. Strips page markers, running footers, and repeating
// table headers from the raw PDF text, and classifies each PDF into its slot.

/** Lines that are page/running-header noise from the PDF extraction. */
const NOISE_LINE_PATTERNS: RegExp[] = [
  /^---\s*Page\s*\d+\s*---$/i,
  // Footers like "GURPS UPDATE 5", "2G URPS UPDATE", "18 G URPS UPDATE",
  // "6G URPS UPDATE" -- PDF extraction frequently splits "G URPS".
  /^\d*\s*G\s*URPS\s+(UPDATE|LITE)\b.*$/i,
  /^GURPS\s+(UPDATE|LITE)\s+\d+\s*$/i,
  // Repeating in-table column headers.
  /^3e\s+Advantage\s+Cost\s+4e\s+Advantage\s+Cost$/i,
  /^3e\s+Disadvantage\s+Cost\s+4e\s+Disadvantage\s+Cost$/i,
  /^3e\s+Skill\s+Type\s+4e\s+Skill\s+Type$/i,
  // Repeating table titles printed on each page.
  /^ADVANTAGE\s+CONVERSION\s+TABLE$/i,
  /^DISADVANTAGE\s+CONVERSION\s+TABLE$/i,
  /^SKILL\s+CONVERSION\s+TABLE$/i,
];

/**
 * Remove PDF page markers, running footers and repeating table-header lines,
 * and collapse runs of blank lines. Returns text with normalized single-`\n`
 * line breaks.
 */
export function stripPdfNoise(text: string): string {
  const out: string[] = [];
  for (const rawLine of text.split('\n')) {
    const line = rawLine.replace(/\s+$/, '');
    const trimmed = line.trim();
    if (NOISE_LINE_PATTERNS.some((re) => re.test(trimmed))) continue;
    out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export type ClassifiedSources = {
  update?: string;
  lite3e?: string;
  lite4e?: string;
  transhuman?: string;
  wwii?: string;
  skillCategories?: string; // GURPS 4e Skill Categories: supplies each skill's 4e category
};

/**
 * Identify each extracted PDF text by signature strings so each parser only
 * ever sees the document it expects. A document can satisfy only one slot; the
 * most specific test wins.
 */
export function classifySources(texts: string[]): ClassifiedSources {
  const result: ClassifiedSources = {};
  for (const text of texts) {
    const t = text;
    // Order matters: the three expansions are GURPS Lite reskins, so their
    // distinctive signatures must be tested before the generic Lite buckets.
    // Signatures must be content-unique, NOT mere mentions: unrelated PDFs (e.g.
    // the Caravan adventure) carry an e23 product-catalog page that name-drops
    // "GURPS Transhuman Space"/"GURPS WWII" once, which must not win a slot.
    const transhumanMarkers = [/Bioroid/i, /Cybershell/i, /Infomorph/i, /Transhuman\s+Space/i].filter(
      (re) => re.test(t)
    ).length;
    if (transhumanMarkers >= 2) {
      result.transhuman = result.transhuman ?? t; // lite.pdf: Lite for Transhuman Space
    } else if (/\bFOR\s+WWII\b/i.test(t)) {
      result.wwii = result.wwii ?? t; // ww2lite.pdf: running footer "GURPS LITE FOR WWII"
    } else if (/Quick-and-Dirty/i.test(t) && /GURPS\s*UPDATE/i.test(t)) {
      result.update = result.update ?? t; // 4eupdate.pdf
    } else if (/Skill\s+Categories/i.test(t) || /COMBAT\/WEAPON\s+SKILLS/i.test(t)) {
      result.skillCategories = result.skillCategories ?? t;
    } else if (/Combat\s+Cards/i.test(t) || /Spell\s+(Prerequisite\s+)?Charts?/i.test(t)) {
      // Combat Cards / Spell Charts are 4e reference material with no 3e content
      // to convert; recognized only so they aren't mistaken for a Lite source.
      continue;
    } else if (/GURPS\s*LITE/i.test(t) && /Basic Lift/i.test(t) && /Perception/i.test(t)) {
      // Core 4e Lite: 4e secondary characteristics (Basic Lift, Perception) and
      // no Passive Defense. This is the published baseline we diff against.
      result.lite4e = result.lite4e ?? t; // GURPS_Lite_Fourth_Edition.pdf
    } else if (/GURPS\s*LITE/i.test(t) && /Passive Defense/i.test(t)) {
      // Base 3e Lite (incl. Magic): "GURPS LITE" + the 3e-only Passive Defense.
      // Requiring PD keeps adventures with a stray "GURPS Lite" credit out.
      result.lite3e = result.lite3e ?? t; // gurpslite.pdf
    }
  }
  return result;
}

/**
 * Slice the region of `text` starting at the first match of `startRe` and
 * ending just before the first match of `endRe` that follows it. If `endRe`
 * is not found, slices to the end of the text. Returns "" if `startRe` is
 * not found.
 */
export function sliceSection(text: string, startRe: RegExp, endRe: RegExp): string {
  const start = text.match(startRe);
  if (!start || start.index === undefined) return '';
  const from = start.index;
  const rest = text.slice(from);
  const end = rest.slice(start[0].length).match(endRe);
  const to =
    end && end.index !== undefined ? from + start[0].length + end.index : text.length;
  return text.slice(from, to);
}
