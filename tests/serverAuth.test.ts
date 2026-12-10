import { describe, expect, it } from 'vitest';
import { NextResponse } from 'next/server';
import { publicError, requireFamily } from '@/lib/serverAuth';

describe('requireFamily', () => {
  it('rejects a request with no token (401)', async () => {
    const res = await requireFamily(new Request('http://localhost/api/receipt-parse', { method: 'POST' }));
    expect(res).toBeInstanceOf(NextResponse);
    expect((res as NextResponse).status).toBe(401);
  });

  it('rejects a non-Bearer authorization header (401)', async () => {
    const res = await requireFamily(
      new Request('http://localhost/api/x', { headers: { authorization: 'Basic abc' } }),
    );
    expect((res as NextResponse).status).toBe(401);
  });
});

describe('publicError', () => {
  it('passes our own Hebrew messages through', () => {
    expect(publicError(new Error('הקובץ גדול מדי'), 'fallback')).toBe('הקובץ גדול מדי');
  });

  it('hides technical errors', () => {
    expect(publicError(new Error('relation "purchase_items" violates row-level security'), 'fallback')).toBe('fallback');
    expect(publicError('not an error', 'fallback')).toBe('fallback');
  });
});
