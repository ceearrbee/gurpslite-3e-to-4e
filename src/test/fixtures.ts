// Test fixtures: text extracted from the source PDFs by the vitest globalSetup
// (src/test/globalSetup.ts) into a gitignored cache. PDFs are the only source;
// these .txt are generated artifacts, never committed inputs.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CACHE_DIR = fileURLToPath(new URL('../../node_modules/.pdf-cache', import.meta.url));
const read = (name: string) => readFileSync(`${CACHE_DIR}/${name}.txt`, 'utf8');

export const UPDATE = read('update');
export const LITE3E = read('lite3e');
export const LITE4E = read('lite4e');
export const WW2LITE = read('ww2lite');
export const TRANSHUMAN = read('transhuman');
export const SKILL_CATEGORIES = read('skillcategories');
