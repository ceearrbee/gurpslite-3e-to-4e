import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { documentToText, type PdfLike } from './engine/extractText';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

export async function extractTextFromPDF(file: File): Promise<string> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    return await documentToText(pdf as unknown as PdfLike);
  } catch (error) {
    console.error('Error extracting text from PDF:', error);
    const details = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to read PDF: ${file.name}. Ensure it is a valid PDF file. Details: ${details}`, {
      cause: error,
    });
  }
}
