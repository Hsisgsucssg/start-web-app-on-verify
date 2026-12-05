import { buildPdf } from '../src/lib/pdfBuilder';

function fakeJpeg(size: number, tag: number): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes[0] = 0xff;
  bytes[1] = 0xd8;
  bytes[size - 2] = 0xff;
  bytes[size - 1] = 0xd9;
  bytes[2] = tag;
  return bytes;
}

function ascii(bytes: Uint8Array): string {
  return new TextDecoder('latin1').decode(bytes);
}

describe('buildPdf', () => {
  it('writes a valid two-page PDF whose xref points at real object offsets', () => {
    const first = fakeJpeg(300, 1);
    const second = fakeJpeg(150, 2);
    const pdf = buildPdf([
      { bytes: first, width: 1600, height: 1200 },
      { bytes: second, width: 800, height: 1200 },
    ]);
    const content = ascii(pdf);

    expect(content.startsWith('%PDF-1.4\n')).toBe(true);
    expect(content).toContain('/Type /Catalog /Pages 2 0 R');
    expect(content).toContain('/Count 2');
    expect(content.endsWith('%%EOF\n')).toBe(true);
    expect(content).toContain(`/Length ${first.length} >>`);
    expect(content).toContain(`/Length ${second.length} >>`);

    // The JPEG bytes must be embedded unchanged.
    const firstIndex = content.indexOf(ascii(first));
    const secondIndex = content.indexOf(ascii(second));
    expect(firstIndex).toBeGreaterThan(0);
    expect(secondIndex).toBeGreaterThan(firstIndex);

    // startxref must point at the xref table, and every entry at its object header.
    const startxref = Number(/startxref\n(\d+)\n%%EOF/.exec(content)?.[1]);
    expect(content.slice(startxref, startxref + 4)).toBe('xref');
    const xref = content.slice(startxref);
    expect(xref).toContain('0 9\n');
    const entries = xref.split('\n').filter((line) => /^\d{10} \d{5} n $/.test(line));
    expect(entries).toHaveLength(8);
    entries.forEach((line, index) => {
      const offset = Number(line.slice(0, 10));
      expect(content.slice(offset).startsWith(`${index + 1} 0 obj`)).toBe(true);
    });
  });

  it('fits each page inside the A4 box and centres it', () => {
    const pdf = ascii(buildPdf([{ bytes: fakeJpeg(64, 1), width: 1600, height: 1200 }]));
    const draw = /q\n([\d.]+) 0 0 ([\d.]+) ([\d.]+) ([\d.]+) cm\n\/Im0 Do/.exec(pdf);
    expect(draw).not.toBeNull();
    const [, width, height, x, y] = draw!.map(Number) as unknown as [string, number, number, number, number];
    expect(width).toBeLessThanOrEqual(595.28 - 48 + 0.01);
    expect(height).toBeLessThanOrEqual(841.89 - 48 + 0.01);
    expect(x + width / 2).toBeCloseTo(595.28 / 2, 1);
    expect(y + height / 2).toBeCloseTo(841.89 / 2, 1);
  });

  it('refuses empty documents and empty pages', () => {
    expect(() => buildPdf([])).toThrow(/at least one page/i);
    expect(() => buildPdf([{ bytes: new Uint8Array(0), width: 10, height: 10 }])).toThrow(/no image bytes/i);
  });

  it('produces one page object trio per image', () => {
    const pdf = ascii(
      buildPdf([
        { bytes: fakeJpeg(32, 1), width: 100, height: 100 },
        { bytes: fakeJpeg(32, 2), width: 100, height: 100 },
        { bytes: fakeJpeg(32, 3), width: 100, height: 100 },
      ]),
    );
    expect(pdf.match(/\/Type \/Page /g)).toHaveLength(3);
    expect(pdf.match(/\/Subtype \/Image/g)).toHaveLength(3);
    expect(pdf).toContain('/Kids [3 0 R 6 0 R 9 0 R]');
    expect(pdf).toContain('/Size 12');
  });
});
