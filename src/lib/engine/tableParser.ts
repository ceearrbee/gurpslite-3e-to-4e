// Layer 2a: parse the GURPS Update "Quick-and-Dirty" conversion tables out of
// the (de-noised) PDF text into structured mappings.
//
// Row grammar in the PDF text, after stripPdfNoise removes footers/headers:
//   Advantage:  "<3e name> <3e cost> <4e name> <4e cost>"  (or "... see note")
//   Skill:      "<3e name> <3e type> <4e name> <4e type>"  (or "... see note")
// Columns lose their gutters during extraction, so we anchor on the lexically
// distinctive cost / type tokens rather than on whitespace position. Rows that
// wrap onto following lines are rejoined as continuations.

import type { AdvantageMapping, Cost, Skill3eType, Skill4eType, SkillMapping } from './types';
import { sliceSection, stripPdfNoise } from './normalize';

// A standalone cost token: "5", "-15", "5/level", "-10/level", "10 or 20",
// "1 to 10", "5/10/15", "-15/-20", "75/copy", "15+10/level", "Variable" --
// optionally suffixed with "*". Disadvantage costs are negative.
const COST_TOKEN_SRC =
  '(?:Variable\\*?|-?\\d+(?:\\.\\d+)?(?:\\+\\d+)?(?:/(?:[A-Za-z]+|-?\\d+))*(?:\\s+(?:to|or)\\s+-?\\d+)?\\*?)';
const COST_TOKEN_G = new RegExp(`(?<=^|\\s)${COST_TOKEN_SRC}(?=\\s|$)`, 'g');

const TYPE3E_G = /(?<=^|\s)[PM]\/(?:VH|E|A|H)(?=\s|$)/g;
const TYPE4E_G = /(?<=^|\s)(?:IQ|DX|HT|ST|Per|Will)\/(?:VH|E|A|H)(?=\s|$)/g;

/** Parse a single cost token (already stripped of any "*") into a Cost. */
export function parseCost(token: string): Cost {
  const t = token.replace(/\*+$/, '').trim();
  if (/^variable$/i.test(t)) return { kind: 'variable' };
  if (/\bto\b/.test(t)) {
    const m = t.match(/(-?\d+)\s+to\s+(-?\d+)/);
    if (m) return { kind: 'range', min: Number(m[1]), max: Number(m[2]) };
  }
  if (/\bor\b/.test(t)) {
    const nums = t.match(/-?\d+/g);
    if (nums) return { kind: 'choice', values: nums.map(Number), sep: 'or' };
  }
  // Compound like "15+10/level" cannot be reduced to one number; keep verbatim.
  if (t.includes('+')) return { kind: 'raw', text: t };
  if (t.includes('/')) {
    const parts = t.split('/');
    if (parts.every((p) => /^-?\d+$/.test(p))) {
      return { kind: 'choice', values: parts.map(Number), sep: 'slash' };
    }
    const value = Number(parts[0]);
    const unit = parts[parts.length - 1].toLowerCase();
    if (Number.isFinite(value) && /^-?\d+$/.test(parts[0])) {
      if (unit === 'level') return { kind: 'perLevel', value };
      return { kind: 'perUnit', value, unit: parts[parts.length - 1] };
    }
    return { kind: 'raw', text: t };
  }
  if (/^-?\d+$/.test(t)) return { kind: 'fixed', value: Number(t) };
  return { kind: 'raw', text: t };
}

/** Parse a 4e skill type token like "IQ/H". */
export function parse4eSkillType(token: string): Skill4eType | null {
  const m = token.match(/^(IQ|DX|HT|ST|Per|Will)\/(VH|E|A|H)$/);
  if (!m) return null;
  return { attr: m[1] as Skill4eType['attr'], difficulty: m[2] as Skill4eType['difficulty'] };
}

function parse3eSkillType(token: string): Skill3eType | null {
  const m = token.match(/^([PM])\/(VH|E|A|H)$/);
  if (!m) return null;
  return { class: m[1] as 'P' | 'M', difficulty: m[2] as Skill3eType['difficulty'] };
}

type Match = { text: string; index: number; end: number };

function findAll(re: RegExp, line: string): Match[] {
  const out: Match[] = [];
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    out.push({ text: m[0], index: m.index, end: m.index + m[0].length });
    if (m.index === re.lastIndex) re.lastIndex++; // guard against zero-width
  }
  return out;
}

function cleanName(name: string): { name: string; noteFlag: boolean } {
  const noteFlag = /[*†]/.test(name);
  return { name: name.replace(/[*†]/g, '').replace(/\s+/g, ' ').trim(), noteFlag };
}

function tryParseAdvRow(line: string, kind: AdvantageMapping['kind']): AdvantageMapping | null {
  const endsSeeNote = /\bsee\s+note\s*$/i.test(line);
  const body = endsSeeNote ? line.replace(/\bsee\s+note\s*$/i, '').trimEnd() : line;
  const costs = findAll(COST_TOKEN_G, body);

  if (endsSeeNote) {
    if (costs.length === 0) return null; // not a row (intro prose, etc.)
    const c3 = costs[0];
    const { name, noteFlag } = cleanName(body.slice(0, c3.index));
    if (!name) return null;
    return {
      name3e: name,
      cost3e: parseCost(c3.text),
      name4e: null,
      cost4e: null,
      seeNote: true,
      noteFlag: noteFlag || c3.text.endsWith('*'),
      kind,
      raw: line,
    };
  }

  if (costs.length < 2) return null;
  const c3 = costs[0];
  const c4 = costs[costs.length - 1];
  const left = cleanName(body.slice(0, c3.index));
  const right = cleanName(body.slice(c3.end, c4.index));
  if (!left.name || !right.name) return null;
  return {
    name3e: left.name,
    cost3e: parseCost(c3.text),
    name4e: right.name,
    cost4e: parseCost(c4.text),
    seeNote: false,
    noteFlag: left.noteFlag || right.noteFlag || c3.text.endsWith('*') || c4.text.endsWith('*'),
    kind,
    raw: line,
  };
}

// Distribute a wrapped continuation line onto the previous row's columns.
function attachAdvContinuation(row: AdvantageMapping, line: string): void {
  row.raw += ' ' + line.trim();
  const parenGroups = line.match(/\([^)]*\)/g) || [];
  const withoutParens = line.replace(/\([^)]*\)/g, '').trim();

  const addModifier = (p: string) => {
    row.modifier4e = (row.modifier4e ? row.modifier4e + ' ' : '') + p;
    if (row.name4e) row.name4e += ' ' + p;
  };

  if (parenGroups.length === 2 && !withoutParens) {
    row.name3e += ' ' + parenGroups[0];
    addModifier(parenGroups[1]);
  } else if (parenGroups.length === 1 && !withoutParens) {
    addModifier(parenGroups[0]);
  } else if (parenGroups.length >= 1 && withoutParens) {
    if (row.name4e) row.name4e += ' ' + withoutParens;
    parenGroups.forEach(addModifier);
  } else {
    const words = line.trim().split(/\s+/);
    if (words.length % 2 === 0 && words.length > 0) {
      const half = words.length / 2;
      row.name3e += ' ' + words.slice(0, half).join(' ');
      if (row.name4e) row.name4e += ' ' + words.slice(half).join(' ');
    } else if (row.name4e) {
      row.name4e += ' ' + line.trim();
    } else {
      row.name3e += ' ' + line.trim();
    }
  }
}

function parseAdvRegion(region: string, kind: AdvantageMapping['kind']): AdvantageMapping[] {
  const lines = stripPdfNoise(region)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const rows: AdvantageMapping[] = [];
  for (const line of lines) {
    const row = tryParseAdvRow(line, kind);
    if (row) rows.push(row);
    else if (rows.length) attachAdvContinuation(rows[rows.length - 1], line);
  }
  return rows;
}

export function parseAdvantageTable(updateText: string): AdvantageMapping[] {
  const region = sliceSection(
    updateText,
    /Quick-and-Dirty Advantage and Disadvantage Conversion/i,
    /Notes on Advantages/i
  );
  return parseAdvRegion(region, 'advantage');
}

export function parseDisadvantageTable(updateText: string): AdvantageMapping[] {
  const region = sliceSection(updateText, /(^|\n)DISADVANTAGES\b/, /Notes on Disadvantages/i);
  return parseAdvRegion(region, 'disadvantage');
}

function tryParseSkillRow(line: string): SkillMapping | null {
  const type3matches = findAll(TYPE3E_G, line);
  if (type3matches.length === 0) return null;
  const t3 = type3matches[0];
  const type3e = parse3eSkillType(t3.text);
  if (!type3e) return null;

  const left = cleanName(line.slice(0, t3.index));
  if (!left.name) return null;

  const after = line.slice(t3.end);
  if (/\bsee\s+note\s*$/i.test(after)) {
    return {
      name3e: left.name,
      type3e,
      name4e: null,
      type4e: null,
      seeNote: true,
      noteFlag: left.noteFlag,
      raw: line,
    };
  }

  const type4matches = findAll(TYPE4E_G, after);
  if (type4matches.length === 0) return null;
  const t4 = type4matches[type4matches.length - 1];
  const right = cleanName(after.slice(0, t4.index));
  if (!right.name) return null;
  return {
    name3e: left.name,
    type3e,
    name4e: right.name,
    type4e: parse4eSkillType(t4.text),
    seeNote: false,
    noteFlag: left.noteFlag || right.noteFlag,
    raw: line,
  };
}

function attachSkillContinuation(row: SkillMapping, line: string): void {
  row.raw += ' ' + line.trim();
  const parenGroups = line.match(/\([^)]*\)/g) || [];
  const withoutParens = line.replace(/\([^)]*\)/g, '').trim();
  if (parenGroups.length === 2 && !withoutParens) {
    row.name3e += ' ' + parenGroups[0];
    row.modifier4e = (row.modifier4e ? row.modifier4e + ' ' : '') + parenGroups[1];
    if (row.name4e) row.name4e += ' ' + parenGroups[1];
  } else if (parenGroups.length === 1 && !withoutParens) {
    row.modifier4e = (row.modifier4e ? row.modifier4e + ' ' : '') + parenGroups[0];
    if (row.name4e) row.name4e += ' ' + parenGroups[0];
  } else if (row.name4e) {
    row.name4e += ' ' + line.trim();
  }
}

export function parseSkillTable(updateText: string): SkillMapping[] {
  const region = sliceSection(
    updateText,
    /Quick-and-Dirty Skill Conversion/i,
    /Notes on Skills/i
  );
  const lines = stripPdfNoise(region)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const rows: SkillMapping[] = [];
  for (const line of lines) {
    const row = tryParseSkillRow(line);
    if (row) rows.push(row);
    else if (rows.length) attachSkillContinuation(rows[rows.length - 1], line);
  }
  return rows;
}
