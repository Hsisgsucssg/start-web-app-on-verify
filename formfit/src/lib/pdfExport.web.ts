import { buildPdf } from './pdfBuilder';
import { imageToJpeg, storeOutput } from './fileOps.web';
import type { PdfPageLayout, PdfResult, PdfSourcePage } from './pdfExport.types';

const MAX_PAGE_EDGE = 2000;
const PAGE_QUALITY = 0.85;

/**
 * Web: re-encode each image to JPEG on a canvas, assemble the PDF bytes here and
 * keep the result in browser storage. No native print or filesystem module is involved.
 */
export async function createPdfFromImages(
  pages: PdfSourcePage[],
  layout?: PdfPageLayout,
): Promise<PdfResult> {
  if (pages.length === 0) throw new Error('Add at least one image first.');
  const encoded = [];
  for (const page of pages) {
    encoded.push(await imageToJpeg(page.uri, MAX_PAGE_EDGE, PAGE_QUALITY));
  }
  const bytes = buildPdf(encoded, layout);
  const blob = new Blob([new Uint8Array(bytes).buffer as ArrayBuffer], { type: 'application/pdf' });
  const tempUri = URL.createObjectURL(blob);
  const stored = await storeOutput(tempUri, `formfit-${Date.now()}.pdf`, 'pdf');
  return { uri: stored.uri, bytes: stored.sizeBytes };
}
