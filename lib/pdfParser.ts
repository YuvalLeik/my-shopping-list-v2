import { PDFParse } from 'pdf-parse';

/**
 * Server-side PDF text extraction (pdf-parse 2.x, on a current pdf.js; 1.x
 * bundled a 2018 pdf.js). Receipts can come from arbitrary links, so the
 * parser must be maintained.
 */
export async function extractTextFromPdf(buffer: Buffer): Promise<string> {
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    // 2.x adds "-- 1 of 2 --" page markers; 1.x didn't, and the receipt parser expects plain text.
    return result.text.replace(/\n*-- \d+ of \d+ --\n*/g, '\n').trim();
  } finally {
    await parser.destroy();
  }
}
