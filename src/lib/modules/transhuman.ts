import type { ConversionResult } from '../engine/types';
import { classifySources } from '../engine/normalize';
import { buildExpansion } from './expansion';

export async function convertTranshuman(
  texts: string[],
  onProgress: (status: string) => void
): Promise<ConversionResult> {
  onProgress('Classifying uploaded PDFs...');
  const src = classifySources(texts);
  if (!src.update) {
    return {
      moduleName: 'Transhuman Space',
      sectionSummary: '',
      updateExcerpt: '',
      entries: [],
      document4e: '',
      error: 'The GURPS Update PDF is required to convert Transhuman Space content.',
    };
  }
  if (!src.transhuman) {
    return {
      moduleName: 'Transhuman Space',
      sectionSummary: '',
      updateExcerpt: '',
      entries: [],
      document4e: '',
      error: 'Could not find the Transhuman Space Lite PDF (lite.pdf) among the uploads.',
    };
  }
  onProgress('Converting Transhuman Space additions...');
  return buildExpansion('Transhuman Space', src.transhuman, src);
}
