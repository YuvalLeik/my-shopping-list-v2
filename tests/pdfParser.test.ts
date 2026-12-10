import { describe, expect, it } from 'vitest';
import { extractTextFromPdf } from '@/lib/pdfParser';

/** Builds a minimal one-page PDF with the given text lines (Helvetica). */
function makePdf(lines: string[]): Buffer {
  const content = `BT /F1 12 Tf 20 150 Td ${lines.map((l, i) => `${i ? '0 -20 Td ' : ''}(${l}) Tj`).join(' ')} ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

describe('extractTextFromPdf', () => {
  it('extracts receipt lines without page markers', async () => {
    const text = await extractTextFromPdf(makePdf(['MILK 3%  6.90', 'TOTAL 6.90']));
    expect(text).toContain('MILK 3%');
    expect(text).toContain('TOTAL 6.90');
    expect(text).not.toMatch(/-- \d+ of \d+ --/);
  });

  it('rejects something that is not a PDF', async () => {
    await expect(extractTextFromPdf(Buffer.from('<html>not a pdf</html>'))).rejects.toThrow();
  });
});
