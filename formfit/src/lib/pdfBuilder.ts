/**
 * Minimal PDF writer: one page per JPEG, embedded with /DCTDecode so the
 * browser never has to decode or re-compress the bytes. No dependencies.
 */
import type { PdfPageLayout } from './pdfExport.types';

export interface PdfImagePage {
  /** JPEG file bytes, exactly as they will be embedded. */
  bytes: Uint8Array;
  width: number;
  height: number;
}

const PAGE_SIZES = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
} as const;
const MARGIN = 24;
const BINARY_MARKER = new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]);

function fixed(value: number): string {
  return (Math.round(value * 100) / 100).toString();
}

export function buildPdf(pages: PdfImagePage[], layout?: PdfPageLayout): Uint8Array {
  if (pages.length === 0) throw new Error('A PDF needs at least one page.');
  for (const page of pages) {
    if (!page.bytes.length) throw new Error('A PDF page has no image bytes.');
  }

  const paper = PAGE_SIZES[layout?.size ?? 'a4'];
  const landscape = layout?.orientation === 'landscape';
  const PAGE_WIDTH = landscape ? paper.height : paper.width;
  const PAGE_HEIGHT = landscape ? paper.width : paper.height;

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;

  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };
  const startObject = (num: number) => {
    offsets[num] = length;
    push(`${num} 0 obj\n`);
  };
  const endObject = () => push('endobj\n');

  const objectCount = 2 + pages.length * 3;

  push('%PDF-1.4\n');
  push(BINARY_MARKER);

  startObject(1);
  push('<< /Type /Catalog /Pages 2 0 R >>\n');
  endObject();

  startObject(2);
  const kids = pages.map((_, index) => `${3 + index * 3} 0 R`).join(' ');
  push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>\n`);
  endObject();

  pages.forEach((page, index) => {
    const pageObject = 3 + index * 3;
    const imageObject = pageObject + 1;
    const contentObject = pageObject + 2;

    const scale = Math.min(
      (PAGE_WIDTH - MARGIN * 2) / page.width,
      (PAGE_HEIGHT - MARGIN * 2) / page.height,
    );
    const drawWidth = Math.max(1, page.width * scale);
    const drawHeight = Math.max(1, page.height * scale);
    const x = (PAGE_WIDTH - drawWidth) / 2;
    const y = (PAGE_HEIGHT - drawHeight) / 2;
    const content = `q\n${fixed(drawWidth)} 0 0 ${fixed(drawHeight)} ${fixed(x)} ${fixed(y)} cm\n/Im0 Do\nQ\n`;

    startObject(pageObject);
    push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fixed(PAGE_WIDTH)} ${fixed(PAGE_HEIGHT)}] ` +
        `/Resources << /XObject << /Im0 ${imageObject} 0 R >> >> /Contents ${contentObject} 0 R >>\n`,
    );
    endObject();

    startObject(imageObject);
    push(
      `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`,
    );
    push(page.bytes);
    push('\nendstream\n');
    endObject();

    startObject(contentObject);
    push(`<< /Length ${content.length} >>\nstream\n${content}endstream\n`);
    endObject();
  });

  const xrefStart = length;
  let xref = `xref\n0 ${objectCount + 1}\n0000000000 65535 f \n`;
  for (let num = 1; num <= objectCount; num += 1) {
    xref += `${String(offsets[num] ?? 0).padStart(10, '0')} 00000 n \n`;
  }
  push(xref);
  push(`trailer\n<< /Size ${objectCount + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const output = new Uint8Array(length);
  let position = 0;
  for (const chunk of chunks) {
    output.set(chunk, position);
    position += chunk.length;
  }
  return output;
}
