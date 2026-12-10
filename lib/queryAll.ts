/**
 * Supabase returns at most 1000 rows per request (the project's max-rows
 * setting), silently cutting off the rest. These helpers read everything.
 */

type PageResult<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

const PAGE_SIZE = 1000;
/** Ids per `.in()` filter: keeps the request URL well under server limits. */
const IN_CHUNK = 200;

/**
 * Reads every row of a query, page by page. `build(from, to)` must return the
 * query with `.range(from, to)` applied and a stable `.order(...)`.
 */
export async function fetchAllRows<T>(build: (from: number, to: number) => PageResult<T>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await build(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const page = data ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

/** Runs `build(chunk, from, to)` for each slice of `ids`, every page of each, and concatenates. */
export async function fetchAllRowsIn<T>(
  ids: string[],
  build: (chunk: string[], from: number, to: number) => PageResult<T>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let i = 0; i < ids.length; i += IN_CHUNK) {
    const chunk = ids.slice(i, i + IN_CHUNK);
    rows.push(...(await fetchAllRows<T>((from, to) => build(chunk, from, to))));
  }
  return rows;
}
