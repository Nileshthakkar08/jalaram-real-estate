import { describe, expect, it } from 'vitest';
import { normalizePaginatedResponse } from '@/lib/pagination';

describe('normalizePaginatedResponse', () => {
  it('normalizes Laravel’s raw paginator response', () => {
    expect(normalizePaginatedResponse({ current_page: 2, last_page: 4, per_page: 20, total: 61, data: ['order'] })).toEqual({
      data: ['order'], meta: { current_page: 2, last_page: 4, per_page: 20, total: 61 },
    });
  });

  it('accepts resource-wrapped pagination metadata', () => {
    expect(normalizePaginatedResponse({ data: { data: ['order'], current_page: 3, last_page: 3, per_page: 10, total: 25 }, meta: { current_page: 3, last_page: 3, per_page: 10, total: 25 } }).meta.current_page).toBe(3);
  });

  it('treats a plain collection as a single non-paginated page', () => {
    expect(normalizePaginatedResponse({ data: ['a', 'b'] })).toEqual({
      data: ['a', 'b'], meta: { current_page: 1, last_page: 1, per_page: 20, total: 2 },
    });
  });

  it('uses safe defaults for missing, invalid and inconsistent pagination fields', () => {
    expect(normalizePaginatedResponse({ data: ['a'], current_page: 0, last_page: null, total: 'invalid' }, 5)).toEqual({
      data: ['a'], meta: { current_page: 1, last_page: 1, per_page: 5, total: 1 },
    });
  });
});
