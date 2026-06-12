// Structured data model for the deterministic GURPS 3e -> 4e conversion engine.
// Everything here is derived purely from the uploaded PDFs (GURPS Update tables +
// GURPS Lite source); no external GURPS knowledge is baked in.

/** A point-cost token parsed from a GURPS Update conversion table. */
export type Cost =
  | { kind: 'fixed'; value: number } // "5", "16"
  | { kind: 'perLevel'; value: number } // "5/level"
  | { kind: 'perUnit'; value: number; unit: string } // "75/copy", "50/attack"
  | { kind: 'choice'; values: number[]; sep: 'or' | 'slash' } // "10 or 20", "5/15"
  | { kind: 'range'; min: number; max: number } // "1 to 10"
  | { kind: 'variable' } // "Variable"
  | { kind: 'raw'; text: string }; // anything unparseable, preserved verbatim

/** 3e skill class/difficulty, e.g. "M/H" -> { class: 'M', difficulty: 'H' }. */
export type Skill3eType = { class: 'P' | 'M'; difficulty: 'E' | 'A' | 'H' | 'VH' };

/** 4e skill controlling-attribute/difficulty, e.g. "IQ/H". */
export type Skill4eType = {
  attr: 'IQ' | 'DX' | 'HT' | 'ST' | 'Per' | 'Will';
  difficulty: 'E' | 'A' | 'H' | 'VH';
};

/** One row of the Advantage/Disadvantage Conversion Table. */
export type AdvantageMapping = {
  name3e: string;
  cost3e: Cost;
  name4e: string | null; // null when the 4e column is "see note"
  cost4e: Cost | null;
  modifier4e?: string; // wrapped parenthetical, e.g. "(Very Handsome)"
  seeNote: boolean; // 4e column was "see note" (no quick equivalent)
  noteFlag: boolean; // row carried a "*" footnote marker
  kind: 'advantage' | 'disadvantage';
  raw: string; // the verbatim table row text (incl. rejoined continuations)
};

/** One row of the Skill Conversion Table. */
export type SkillMapping = {
  name3e: string;
  type3e: Skill3eType;
  name4e: string | null; // null when "see note"
  type4e: Skill4eType | null;
  modifier4e?: string; // wrapped specialization, e.g. "(Cyberspace)"
  seeNote: boolean;
  noteFlag: boolean; // row carried "*" or "†"
  raw: string; // the verbatim table row text (incl. rejoined continuations)
};

/** A discrete entry parsed out of the GURPS Lite 3e source text. */
export type SourceEntry = {
  kind: 'advantage' | 'disadvantage' | 'skill';
  name: string; // header name, e.g. "Absolute Direction"
  rawCost?: string; // "5 points/level" (traits)
  rawType?: string; // "(Physical/Hard) DX-6" (skills)
  headerLine: string; // the full original header line
  description: string[]; // prose lines belonging to this entry
  sourceRef: string; // e.g. "GURPS Lite 3e"
};

/** A single audited difference between the 3e entry and its 4e equivalent. */
export type Change = {
  field: 'name' | 'cost' | 'type' | 'note' | 'status';
  before: string;
  after: string;
  ruleQuote: string; // verbatim mapping row or prose rule that justified the change
  ruleRef: string; // e.g. "GURPS Update, Advantage Conversion Table"
};

/** The fully converted entry shown in the 3-pane UI. */
export type ConvertedEntry = {
  name: string;
  original3e: string; // cleaned 3e block (markdown-able)
  changes: Change[]; // empty => unchanged
  reconstructed4e: string; // deterministic 4e block
  matched: boolean; // false => no table row found
  seeNote: boolean; // mapping said "see note"
  category?: string; // grouping for the assembled 4e document, e.g. "Advantages"
  name4e?: string; // the 4e name (for cross-referencing other PDFs, e.g. categories)
};

/** A module's output: structured entries plus section metadata. */
export type ConversionResult = {
  moduleName: string;
  sectionSummary: string; // e.g. "47 advantages, 12 changed, 3 need manual review"
  updateExcerpt: string; // verbatim rule/table header text used
  entries: ConvertedEntry[];
  document4e: string; // assembled, category-organized 4e document (markdown)
  preamble?: string; // section rules prose rendered above the entries (e.g. Magic)
  error?: string; // set when a required section/PDF was missing
  skippedEntries?: { name: string; category: string; reason: string }[];
};
