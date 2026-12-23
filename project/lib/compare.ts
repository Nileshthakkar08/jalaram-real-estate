/**
 * Homes the visitor wants to compare (two or three), kept only in this browser by public slug.
 * Changes are broadcast so every open compare tray and button stays in step.
 */

export const COMPARE_KEY = 'aapnu-compare-slugs';
export const COMPARE_MAX = 3;
export const COMPARE_EVENT = 'aapnu:compare-change';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function readCompare(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(COMPARE_KEY) || '[]');
    return Array.isArray(parsed) ? Array.from(new Set(parsed.filter((s): s is string => typeof s === 'string' && SLUG.test(s)))).slice(0, COMPARE_MAX) : [];
  } catch {
    return [];
  }
}

function write(slugs: string[]): boolean {
  try {
    localStorage.setItem(COMPARE_KEY, JSON.stringify(slugs.slice(0, COMPARE_MAX)));
    window.dispatchEvent(new CustomEvent(COMPARE_EVENT));
    return true;
  } catch {
    return false;
  }
}

/** Adds or removes a home. Returns 'added', 'removed', 'full' (already three) or 'failed'. */
export function toggleCompare(slug: string): 'added' | 'removed' | 'full' | 'failed' {
  const current = readCompare();
  if (current.includes(slug)) return write(current.filter((s) => s !== slug)) ? 'removed' : 'failed';
  if (current.length >= COMPARE_MAX) return 'full';
  return write([...current, slug]) ? 'added' : 'failed';
}

export function removeFromCompare(slug: string) {
  write(readCompare().filter((s) => s !== slug));
}

export function clearCompare() {
  write([]);
}
