import { describe, expect, it } from 'vitest';
import { fetchAllRows, fetchAllRowsIn } from '@/lib/queryAll';

/** Fake table of n rows served like Supabase: max 1000 per request. */
function fakeTable(n: number) {
  const rows = Array.from({ length: n }, (_, i) => ({ id: i }));
  const calls: Array<[number, number]> = [];
  const page = (from: number, to: number) => {
    calls.push([from, to]);
    return Promise.resolve({ data: rows.slice(from, Math.min(to + 1, from + 1000)), error: null });
  };
  return { page, calls };
}

describe('fetchAllRows', () => {
  it('reads past the 1000-row cap', async () => {
    const t = fakeTable(2500);
    const rows = await fetchAllRows(t.page);
    expect(rows).toHaveLength(2500);
    expect(t.calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it('stops after one request for small results', async () => {
    const t = fakeTable(3);
    expect(await fetchAllRows(t.page)).toHaveLength(3);
    expect(t.calls).toHaveLength(1);
  });

  it('makes exactly one extra request when the total is a multiple of 1000', async () => {
    const t = fakeTable(1000);
    expect(await fetchAllRows(t.page)).toHaveLength(1000);
    expect(t.calls).toHaveLength(2);
  });

  it('throws on a database error instead of returning partial data', async () => {
    await expect(
      fetchAllRows(() => Promise.resolve({ data: null, error: { message: 'permission denied' } })),
    ).rejects.toThrow('permission denied');
  });
});

describe('fetchAllRowsIn', () => {
  it('splits long id lists into chunks of 200', async () => {
    const ids = Array.from({ length: 450 }, (_, i) => `id${i}`);
    const chunkSizes: number[] = [];
    const rows = await fetchAllRowsIn(ids, (chunk) => {
      chunkSizes.push(chunk.length);
      return Promise.resolve({ data: chunk.map((id) => ({ id })), error: null });
    });
    expect(chunkSizes).toEqual([200, 200, 50]);
    expect(rows).toHaveLength(450);
  });
});
