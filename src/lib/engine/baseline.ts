// Build the "what already exists in core 4e Lite" baseline from the published
// GURPS Lite Fourth Edition text, so the expansion sections can show only what
// they ADD. 4e Lite uses a two-line trait header (name line, then a cost line
// like "2 points/level") and a "Name (Attr/Diff)" skill header.

import type { ConvertedEntry } from './types';
import { normName } from './convert';
import { sliceSection, stripPdfNoise } from './normalize';

export type Baseline = {
  advantages: Set<string>;
  disadvantages: Set<string>;
  skills: Set<string>;
};

const COST_LINE = /^(?:-?\d[\d/+. ]*\s*points\b|Variable\b)/i;
const SKILL_HEADER = /^([A-Za-z][A-Za-z /'’()-]*?)\s*\((?:IQ|DX|HT|Per|Will|ST)\/(?:VH|E|A|H)\)\s*$/;

// Names whose following line is a cost line (the 4e trait list format).
function traitNames(region: string): Set<string> {
  const lines = stripPdfNoise(region)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const set = new Set<string>();
  for (let i = 0; i < lines.length - 1; i++) {
    const line = lines[i];
    const next = lines[i + 1];
    if (
      /^[A-Z]/.test(line) &&
      line.length < 40 &&
      !/[.!?:]$/.test(line) &&
      !COST_LINE.test(line) &&
      COST_LINE.test(next)
    ) {
      set.add(normName(line));
    }
  }
  return set;
}

function skillNames(region: string): Set<string> {
  const set = new Set<string>();
  for (const raw of stripPdfNoise(region).split('\n')) {
    const m = raw.trim().match(SKILL_HEADER);
    if (m) set.add(normName(m[1]));
  }
  return set;
}

export function buildBaseline(lite4eText: string): Baseline {
  return {
    advantages: traitNames(sliceSection(lite4eText, /ADVANTAGE LIST/i, /DISADVANTAGE LIST/i)),
    disadvantages: traitNames(sliceSection(lite4eText, /DISADVANTAGE LIST/i, /(^|\n)QUIRKS\b/)),
    skills: skillNames(
      sliceSection(lite4eText, /SKILL LIST\s+The skill list/i, /CHARACTER IMPROVEMENT/i)
    ),
  };
}

/** True if this converted entry already exists in core 4e Lite (by 4e or 3e name). */
export function inBaseline(set: Set<string>, entry: ConvertedEntry): boolean {
  return set.has(normName(entry.name4e ?? '')) || set.has(normName(entry.name));
}
