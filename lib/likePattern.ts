/**
 * Escapes LIKE/ILIKE wildcards so `.ilike(col, exactLike(name))` is a
 * case-insensitive EXACT match: a name containing % or _ (e.g. "שוקולד 70%")
 * must not match other names.
 */
export function exactLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => '\\' + c);
}
