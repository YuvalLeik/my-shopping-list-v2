import { NextRequest, NextResponse } from 'next/server';
import { parseReceiptWithAI, parseReceiptMultimodal, findDateInText, ParseOptions, PARSE_BUDGET_MS } from '@/lib/geminiReceiptParser';
import { parsePdfBuffer } from '@/lib/receiptIngest';
import { requireFamily, publicError } from '@/lib/serverAuth';

// Long digital receipts (100+ lines) take Gemini ~30s; a hung call is
// retried on a fallback model within PARSE_BUDGET_MS.
export const maxDuration = 120;

const IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
]);

function isImageMime(mime: string): boolean {
  return IMAGE_MIME_TYPES.has(mime) || mime.startsWith('image/');
}

function isPdfFile(f: File): boolean {
  return f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_BYTES = 25 * 1024 * 1024;
const MAX_RAW_TEXT = 60_000;
const MAX_CANDIDATES = 500;

function cleanCandidates(names: unknown): string[] {
  return Array.isArray(names)
    ? names.filter((n): n is string => typeof n === 'string').map((n) => n.slice(0, 80)).slice(0, MAX_CANDIDATES)
    : [];
}

function readOptions(raw: unknown): ParseOptions {
  if (typeof raw !== 'string' || !raw) return {};
  try {
    return { candidateNames: cleanCandidates(JSON.parse(raw)) };
  } catch {
    return {};
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireFamily(request);
  if (auth instanceof NextResponse) return auth;
  const deadline = Date.now() + PARSE_BUDGET_MS;
  try {
    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const opts = { ...readOptions(formData.get('candidates')), deadline };
      const files = formData
        .getAll('file')
        .filter((f): f is File => f instanceof File);
      if (files.length === 0) {
        return NextResponse.json(
          { success: false, error: 'file is required' },
          { status: 400 }
        );
      }
      if (files.length > 6) {
        return NextResponse.json(
          { success: false, error: 'Maximum 6 receipt segments per request' },
          { status: 400 }
        );
      }
      const total = files.reduce((s, f) => s + f.size, 0);
      if (files.some((f) => f.size > MAX_FILE_BYTES) || total > MAX_TOTAL_BYTES) {
        return NextResponse.json(
          { success: false, error: 'הקובץ גדול מדי (עד 10MB לקובץ)' },
          { status: 413 }
        );
      }

      const pdf = files.find(isPdfFile);
      if (pdf) {
        const data = await parsePdfBuffer(Buffer.from(await pdf.arrayBuffer()), opts);
        return NextResponse.json({ success: true, data });
      }

      if (files.every((f) => isImageMime(f.type))) {
        // One or more photos; multiple = overlapping segments of one long
        // receipt, merged by Gemini in a single multimodal request.
        const images = await Promise.all(
          files.map(async (f) => ({
            base64: Buffer.from(await f.arrayBuffer()).toString('base64'),
            mimeType: f.type,
          }))
        );
        const parsed = await parseReceiptMultimodal(images, opts);
        return NextResponse.json({ success: true, data: { ...parsed, rawText: '' } });
      }

      // Plain text files (.txt, .csv, .html)
      const rawText = (await files[0].text()).slice(0, MAX_RAW_TEXT);
      if (!rawText) {
        return NextResponse.json(
          { success: false, error: 'No text content found in file' },
          { status: 400 }
        );
      }
      const parsed = await parseReceiptWithAI(rawText, opts);
      if (!parsed.purchaseDate) parsed.purchaseDate = findDateInText(rawText);
      return NextResponse.json({ success: true, data: { ...parsed, rawText } });
    }

    // JSON body with rawText (paste flow)
    const body = await request.json();
    if (!body.rawText || typeof body.rawText !== 'string') {
      return NextResponse.json(
        { success: false, error: 'No text content found' },
        { status: 400 }
      );
    }
    const rawText: string = body.rawText.slice(0, MAX_RAW_TEXT);
    const opts: ParseOptions = Array.isArray(body.candidates) ? { candidateNames: cleanCandidates(body.candidates), deadline } : { deadline };
    const parsed = await parseReceiptWithAI(rawText, opts);
    if (!parsed.purchaseDate) parsed.purchaseDate = findDateInText(rawText);
    return NextResponse.json({ success: true, data: { ...parsed, rawText } });
  } catch (error) {
    console.error('receipt-parse failed', error);
    return NextResponse.json(
      { success: false, error: publicError(error, 'קריאת הקבלה נכשלה. נסו שוב.') },
      { status: 500 }
    );
  }
}
