import * as Print from 'expo-print';
import { readFileBase64, storeOutput } from './fileOps.native';
import type { PdfPageLayout, PdfResult, PdfSourcePage } from './pdfExport.types';

function pageStyle(layout?: PdfPageLayout): string {
  const paper = `${layout?.size === 'letter' ? 'Letter' : 'A4'} ${layout?.orientation ?? 'portrait'}`;
  return `
  @page { size: ${paper}; margin: 24pt; }
  * { box-sizing: border-box; }
  body { margin: 0; }
  .page { page-break-after: always; width: 100%; height: 100vh; display: flex; align-items: center; justify-content: center; }
  .page:last-child { page-break-after: auto; }
  img { max-width: 100%; max-height: 100%; object-fit: contain; }
`;
}

/** Android/iOS: render the pages to PDF with expo-print, then keep the file in documents. */
export async function createPdfFromImages(
  pages: PdfSourcePage[],
  layout?: PdfPageLayout,
): Promise<PdfResult> {
  if (pages.length === 0) throw new Error('Add at least one image first.');
  const markup = await Promise.all(
    pages.map(async (page) => {
      const { data, mimeType } = await readFileBase64(page.uri);
      return `<div class="page"><img src="data:${page.mimeType ?? mimeType};base64,${data}" /></div>`;
    }),
  );
  const html = `<html><head><style>${pageStyle(layout)}</style></head><body>${markup.join('')}</body></html>`;
  const { uri } = await Print.printToFileAsync({ html });
  const stored = await storeOutput(uri, `formfit-${Date.now()}.pdf`, 'pdf');
  return { uri: stored.uri, bytes: stored.sizeBytes };
}
