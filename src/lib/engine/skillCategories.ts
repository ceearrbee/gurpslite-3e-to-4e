// Parse the GURPS 4e "Skill Categories" PDF into a skill -> category lookup so
// the converted skill list can be grouped the 4e way (25 categories) instead of
// one flat list. Format:
//
//   ANIMAL
//   <blurb...>
//   Skill Attribute Difficulty Page
//   Animal Handling† IQ A 175
//   Falconry IQ A 194
//   ...
//   ARTS/ENTERTAINMENT
//   ...

import { stripPdfNoise } from './normalize';

// A category header: an all-caps line (letters, /, &, spaces), not the column
// header or publisher boilerplate.
const CATEGORY_HEADER = /^[A-Z][A-Z/&'’ -]{2,40}$/;
const SKILL_ROW = /^(.+?)\s+(IQ|DX|HT|Per|Will|ST|Var)\s+(E|A|H|VH|Var)\s+\d+/;
const NOT_CATEGORY = /^(GURPS|STEVE|SKILL ATTRIBUTE|CONTENTS|INDEX)/;

/** Title-case a category name, e.g. "ARTS/ENTERTAINMENT" -> "Arts/Entertainment". */
export function titleCaseCategory(cat: string): string {
  return cat
    .toLowerCase()
    .replace(/\b([a-z])/g, (_, c: string) => c.toUpperCase())
    .trim();
}

function normSkill(name: string): string {
  return name
    .toLowerCase()
    .replace(/[†*]/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\/tl/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Returns a map from normalized skill name to its 4e category (title-cased). */
export function parseSkillCategories(text: string): Map<string, string> {
  const map = new Map<string, string>();
  const lines = stripPdfNoise(text)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let current: string | null = null;
  for (const line of lines) {
    if (CATEGORY_HEADER.test(line) && !NOT_CATEGORY.test(line)) {
      current = titleCaseCategory(line);
      continue;
    }
    const m = line.match(SKILL_ROW);
    if (m && current) {
      const key = normSkill(m[1]);
      if (key) map.set(key, current);
    }
  }
  return map;
}

/** Look up a skill's 4e category, trying the 4e name then the 3e name. */
export function categoryFor(
  map: Map<string, string>,
  name4e: string | undefined,
  name3e: string
): string | undefined {
  return map.get(normSkill(name4e ?? '')) ?? map.get(normSkill(name3e));
}
