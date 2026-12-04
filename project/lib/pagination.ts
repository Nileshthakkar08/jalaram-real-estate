export interface NormalizedPage<T> {
  data: T[];
  meta: { current_page: number; last_page: number; per_page: number; total: number };
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function positiveInteger(value: unknown, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/** Normalize Laravel's raw paginator, a resource-wrapped paginator, or a plain collection. */
export function normalizePaginatedResponse<T>(response: unknown, fallbackPerPage = 20): NormalizedPage<T> {
  const root = record(response) ?? {};
  const nested = record(root.data);
  const data = Array.isArray(root.data) ? root.data : nested && Array.isArray(nested.data) ? nested.data : [];
  const meta = record(root.meta) ?? root;
  const currentPage = positiveInteger(meta.current_page, 1);
  const perPage = positiveInteger(meta.per_page, positiveInteger(fallbackPerPage, 20));
  const total = Math.max(0, Number.isFinite(Number(meta.total)) ? Number(meta.total) : data.length);
  const calculatedLastPage = Math.max(1, Math.ceil(total / perPage));
  const lastPage = Math.max(1, positiveInteger(meta.last_page, calculatedLastPage));

  return {
    data: data as T[],
    meta: {
      current_page: Math.min(currentPage, lastPage),
      last_page: lastPage,
      per_page: perPage,
      total,
    },
  };
}
