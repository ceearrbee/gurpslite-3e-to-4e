import type { ConversionResult } from '../engine/types';
import { classifySources } from '../engine/normalize';
import { buildExpansion } from './expansion';

export async function convertWWII(
  texts: string[],
  onProgress: (status: string) => void
): Promise<ConversionResult> {
  onProgress('Classifying uploaded PDFs...');
  const src = classifySources(texts);
  if (!src.update) {
    return {
      moduleName: 'WWII',
      sectionSummary: '',
      updateExcerpt: '',
      entries: [],
      document4e: '',
      error: 'The GURPS Update PDF is required to convert WWII content.',
    };
  }
  if (!src.wwii) {
    return {
      moduleName: 'WWII',
      sectionSummary: '',
      updateExcerpt: '',
      entries: [],
      document4e: '',
      error: 'Could not find the GURPS WWII Lite PDF (ww2lite.pdf) among the uploads.',
    };
  }
  onProgress('Converting WWII additions...');
  return buildExpansion('WWII', src.wwii, src);
}
