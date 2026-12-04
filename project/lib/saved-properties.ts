export const SAVED_PROPERTIES_KEY = 'aapnu-saved-property-slugs';

export function readSavedPropertySlugs(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SAVED_PROPERTIES_KEY) || '[]');
    return Array.isArray(parsed) ? Array.from(new Set(parsed.filter((item): item is string => typeof item === 'string'))) : [];
  } catch {
    return [];
  }
}

export function writeSavedPropertySlugs(slugs: string[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(SAVED_PROPERTIES_KEY, JSON.stringify(Array.from(new Set(slugs))));
    return true;
  } catch {
    return false;
  }
}
