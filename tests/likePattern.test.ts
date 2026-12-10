import { describe, expect, it } from 'vitest';
import { exactLike } from '@/lib/likePattern';

describe('exactLike', () => {
  it('leaves normal names unchanged', () => {
    expect(exactLike('חלב 3')).toBe('חלב 3');
  });

  it('escapes LIKE wildcards so they match literally', () => {
    expect(exactLike('שוקולד 70%')).toBe('שוקולד 70\\%');
    expect(exactLike('a_b')).toBe('a\\_b');
    expect(exactLike('back\\slash')).toBe('back\\\\slash');
  });
});
