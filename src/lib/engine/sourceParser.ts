// Layer 2b: parse the GURPS Lite 3e source text into discrete, structured
// entries (advantages, disadvantages, skills). Each entry keeps its header plus
// the prose description that follows it, up to the next header.

import type { SourceEntry } from './types';
import { sliceSection, stripPdfNoise } from './normalize';

const SOURCE_REF = 'GURPS Lite 3e';

// A trait header is a whole line of the form "<Name> <cost> points[/level]",
// e.g. "Absolute Direction 5 points", "Acute Sense(s) 2 points/level",
// "Bad Sight -10/-25 points". The strict end-anchor and digit-free name charset
// prevent matching prose lines that merely mention a point cost.
// The digit/period-free name charset stops prose sentences that end in a cost
// clause (e.g. "catching any disease. 5 points.") from matching as headers.
const TRAIT_HEADER = /^([A-Za-z][A-Za-z()'’/ -]*?)\s+(-?\d+(?:\/-?\d+)*)\s+points?(\s*\/\s*level)?\s*\.?\s*$/;

// A skill header: "<Name> (<Physical|Mental>/<difficulty>) <defaults...>",
// e.g. "Acrobatics (Physical/Hard) DX-6", "Armoury/TL (Mental/Average) IQ-5".
const SKILL_HEADER =
  /^([A-Za-z][A-Za-z()'’/ -]*?)\s+\((Physical|Mental)\/(Easy|Average|Hard|Very Hard)\)\s*(.*)$/;

// The skill type group, used to detect a SECOND skill merged onto one physical
// line by two-column PDF extraction (e.g. "Mechanic/TL (Mental/Average) IQ-5
// Meditation (Mental/Hard) Will-6").
const SKILL_TYPE_GROUP = /\((Physical|Mental)\/(Easy|Average|Hard|Very Hard)\)/g;

// Lowercase function words that betray a prose sentence masquerading as a trait
// header (e.g. "organization is worth 30 points"). Real trait names are Title
// Case and contain none of these.
const PROSE_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'for', 'from', 'has',
  'have', 'in', 'is', 'least', 'of', 'on', 'only', 'or', 'the', 'their', 'they',
  'to', 'usually', 'was', 'were', 'with', 'worth', 'you', 'your',
]);

// A GURPS trait name is short and Title Case: every word starts with an
// uppercase letter (or is a "/TL"-style technical token). This rejects the
// Patron/Enemy point-cost prose ("most ordinary people have only 25 points")
// that the cost-anchored TRAIT_HEADER would otherwise accept.
function isTraitName(name: string): boolean {
  if (name.length > 32) return false;
  if (/[.,;:]/.test(name)) return false; // internal sentence punctuation
  const words = name.split(/[\s/-]+/).filter(Boolean);
  if (words.length === 0 || words.length > 5) return false;
  return words.every((w) => /^[A-Z(]/.test(w) && !PROSE_WORDS.has(w.toLowerCase()));
}

function cleanEntryName(name: string): string {
  return name.replace(/\s+/g, ' ').trim();
}

// Cap how many prose lines one entry absorbs, so a missed header can't dump
// whole pages of the next section into a single entry.
const MAX_DESCRIPTION_LINES = 25;

/** Scan already-selected text for trait headers, gathering prose per entry. */
export function scanTraitHeaders(
  text: string,
  kind: 'advantage' | 'disadvantage',
  sourceRef = SOURCE_REF
): SourceEntry[] {
  const lines = stripPdfNoise(text).split('\n');
  const entries: SourceEntry[] = [];
  let current: SourceEntry | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(TRAIT_HEADER);
    if (m && isTraitName(cleanEntryName(m[1]))) {
      current = {
        kind,
        name: cleanEntryName(m[1]),
        rawCost: `${m[2]} points${m[3] ? '/level' : ''}`,
        headerLine: line,
        description: [],
        sourceRef,
      };
      entries.push(current);
    } else if (current && current.description.length < MAX_DESCRIPTION_LINES) {
      current.description.push(line);
    }
  }
  return entries;
}

// Default tokens that follow a skill's type group; used to tell a trailing
// default ("IQ-5", "see note", "Variable") from the START of the next skill's
// name when two skill headers are merged onto one physical line.
const DEFAULT_KEYWORD = new Set(['Variable', 'None', 'Special', 'No', 'Average']);
const STAT_DEFAULT = /^(DX|IQ|HT|ST|Will|Per)[+-]?\d*$/i;

function isNameStart(token: string): boolean {
  return /^[A-Z]/.test(token) && !DEFAULT_KEYWORD.has(token) && !STAT_DEFAULT.test(token);
}

/** Split a "defaults… NextName" gap into [defaults, nextName]. */
function splitDefaultsAndName(gap: string): [string, string] {
  const tokens = gap.split(/\s+/).filter(Boolean);
  const i = tokens.findIndex(isNameStart);
  if (i === -1) return [gap, ''];
  return [tokens.slice(0, i).join(' '), tokens.slice(i).join(' ')];
}

/**
 * Two-column PDF extraction sometimes merges two skill headers onto one physical
 * line ("Mechanic/TL (Mental/Average) IQ-5 Meditation (Mental/Hard) Will-6").
 * Split such a line back into one header string per skill so neither name nor
 * defaults bleed into its neighbor. Lines with ≤1 type group are returned as-is.
 */
function splitSkillLine(line: string): string[] {
  const groups = [...line.matchAll(SKILL_TYPE_GROUP)];
  if (groups.length <= 1) return [line];
  const names: string[] = [line.slice(0, groups[0].index).trim()];
  const defaults: string[] = [];
  for (let k = 0; k < groups.length; k++) {
    const gapStart = groups[k].index! + groups[k][0].length;
    const gapEnd = k + 1 < groups.length ? groups[k + 1].index! : line.length;
    const gap = line.slice(gapStart, gapEnd).trim();
    if (k + 1 < groups.length) {
      const [def, nextName] = splitDefaultsAndName(gap);
      defaults[k] = def;
      names[k + 1] = nextName;
    } else {
      defaults[k] = gap;
    }
  }
  return groups.map((g, k) => `${names[k]} ${g[0]} ${defaults[k]}`.replace(/\s+/g, ' ').trim());
}

/** Scan already-selected text for skill headers, gathering prose per entry. */
export function scanSkillHeaders(text: string, sourceRef = SOURCE_REF): SourceEntry[] {
  const lines = stripPdfNoise(text).split('\n');
  const entries: SourceEntry[] = [];
  let current: SourceEntry | null = null;
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    for (const line of splitSkillLine(trimmed)) {
      const m = line.match(SKILL_HEADER);
      if (m) {
        current = {
          kind: 'skill',
          name: cleanEntryName(m[1]),
          rawType: `(${m[2]}/${m[3]})${m[4] ? ' ' + m[4].trim() : ''}`,
          headerLine: line,
          description: [],
          sourceRef,
        };
        entries.push(current);
      } else if (current && current.description.length < MAX_DESCRIPTION_LINES) {
        current.description.push(line);
      }
    }
  }
  return entries;
}

export function parseTraitSection(
  lite3e: string,
  kind: 'advantage' | 'disadvantage'
): SourceEntry[] {
  const region =
    kind === 'advantage'
      ? sliceSection(lite3e, /ADVANTAGES\s+These are innate/i, /(^|\n)DISADVANTAGES\b/)
      : sliceSection(lite3e, /DISADVANTAGES\s+These are problems/i, /(^|\n)SKILLS\b/);
  return scanTraitHeaders(region, kind);
}

export function parseSkillSection(lite3e: string): SourceEntry[] {
  const region = sliceSection(lite3e, /List of Skills/i, /(^|\n)EQUIPMENT\b/);
  return scanSkillHeaders(region);
}

// Compendium-style trait entries (e.g. Transhuman Space's "RACIAL AND SUPER
// ADVANTAGES/DISADVANTAGES"): "<Name>: <prose…> <cost> points[/unit].", with the
// cost at the END and the description possibly wrapping across lines. `kind` is
// inferred from the cost sign (negative ⇒ disadvantage).
const COMPENDIUM_START = /^([A-Z][A-Za-z0-9 /'’()-]{1,38}):\s+\S/;
const COMPENDIUM_COST = /(-?\d[\d/+.]*)\s*points?(?:\s*\/\s*\w+)?/gi;

export function scanCompendiumTraits(text: string, sourceRef = SOURCE_REF): SourceEntry[] {
  const lines = stripPdfNoise(text)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // Collect [startLine, ...continuation] blocks delimited by the next entry start
  // or an all-caps heading.
  const entries: SourceEntry[] = [];
  let buf: string[] = [];
  let name: string | null = null;

  const flush = () => {
    if (!name || buf.length === 0) {
      name = null;
      buf = [];
      return;
    }
    const body = buf.join(' ').replace(/\s+/g, ' ').trim();
    const costs = [...body.matchAll(COMPENDIUM_COST)];
    const last = costs[costs.length - 1];
    const rawCost = last ? `${last[1]} points` : 'Variable';
    entries.push({
      kind: rawCost.startsWith('-') ? 'disadvantage' : 'advantage',
      name: cleanEntryName(name),
      rawCost,
      headerLine: `${name}: ${rawCost}`,
      description: [body],
      sourceRef,
    });
    name = null;
    buf = [];
  };

  for (const line of lines) {
    const m = line.match(COMPENDIUM_START);
    const isHeading = /^[A-Z][A-Z ]{2,}$/.test(line); // section heading, all caps
    if (m) {
      flush();
      name = m[1].trim();
      buf = [line.slice(m[1].length + 1).trim()]; // text after "Name:"
    } else if (isHeading) {
      flush();
    } else if (name) {
      buf.push(line);
    }
  }
  flush();
  return entries;
}
