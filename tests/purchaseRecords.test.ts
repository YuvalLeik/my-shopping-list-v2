import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Minimal chainable stand-in for the Supabase query builder. Each awaited
 * query resolves with the next queued result for its table; every call is
 * recorded so the test can see what was written or deleted.
 */
const results: Record<string, Array<{ data: unknown; error: { message: string } | null }>> = {};
const ops: Array<{ table: string; op: string; args: unknown[] }> = [];

function builder(table: string) {
  const b: Record<string, unknown> = {};
  for (const op of ['insert', 'select', 'single', 'delete', 'eq', 'update', 'in', 'order']) {
    b[op] = (...args: unknown[]) => {
      ops.push({ table, op, args });
      return b;
    };
  }
  b.then = (resolve: (v: unknown) => void) => resolve(results[table]?.shift() ?? { data: null, error: null });
  return b;
}

vi.mock('@/lib/supabase', () => ({ supabase: { from: (t: string) => builder(t) } }));
vi.mock('@/lib/shoppingItems', () => ({ upsertShoppingItemToCatalog: vi.fn(() => Promise.resolve()) }));

const { createPurchaseRecord } = await import('@/lib/purchaseRecords');

const input = {
  userId: 'user-1',
  source: 'photo_ocr' as const,
  items: [{ name: 'חלב', quantity: 1, unitPrice: 6.9 }],
};

beforeEach(() => {
  ops.length = 0;
  for (const k of Object.keys(results)) delete results[k];
});

describe('createPurchaseRecord', () => {
  it('removes the new record when its items fail to save (no duplicate on retry)', async () => {
    results.purchase_records = [
      { data: { id: 'rec-1' }, error: null }, // insert record
      { data: null, error: null }, // cleanup delete
    ];
    results.purchase_items = [{ data: null, error: { message: 'insert failed' } }];

    await expect(createPurchaseRecord(input)).rejects.toThrow('insert failed');

    const deleted = ops.filter((o) => o.table === 'purchase_records' && o.op === 'delete');
    expect(deleted).toHaveLength(1);
    expect(ops).toContainEqual({ table: 'purchase_records', op: 'eq', args: ['id', 'rec-1'] });
  });

  it('keeps the record when everything saves', async () => {
    results.purchase_records = [{ data: { id: 'rec-2' }, error: null }];
    results.purchase_items = [{ data: [{ id: 'pi-1', name: 'חלב' }], error: null }];

    const rec = await createPurchaseRecord(input);
    expect(rec.id).toBe('rec-2');
    expect(ops.some((o) => o.op === 'delete')).toBe(false);
  });
});
