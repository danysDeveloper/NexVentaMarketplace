import type { SearchIndexEntry } from './types.ts';

/** Minúsculas, sin diacríticos y con espacios colapsados. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeCode(value: string): string {
  return normalizeSearchText(value).replace(/[^a-z0-9]/g, '');
}

/**
 * Busca por título o código, sin distinguir mayúsculas ni acentos.
 * La categoría filtra antes de evaluar la consulta; sin consulta devuelve todo.
 */
export function searchListings(
  index: readonly SearchIndexEntry[],
  query: string,
  categorySlug?: string,
): SearchIndexEntry[] {
  const normalizedQuery = normalizeSearchText(query);
  const codeQuery = normalizeCode(query);

  return index.filter((entry) => {
    if (categorySlug && entry.category_slug !== categorySlug) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const title = normalizeSearchText(entry.title);
    const code = normalizeCode(entry.reference_code);
    return title.includes(normalizedQuery) || (codeQuery.length > 0 && code.includes(codeQuery));
  });
}
