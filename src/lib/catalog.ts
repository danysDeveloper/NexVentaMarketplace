export const CATALOG_ORDERS = ['relevancia', 'precio-asc', 'precio-desc', 'nombre'] as const;

export type CatalogOrder = (typeof CATALOG_ORDERS)[number];

export interface CatalogItem {
  readonly id: string;
  readonly title: string;
  readonly referenceCode: string;
  readonly priceUsd: number;
}

export interface CatalogFilters {
  readonly query?: string;
  readonly minPrice?: number | null;
  readonly maxPrice?: number | null;
  readonly order?: CatalogOrder;
}

const SPANISH_COLLATOR = new Intl.Collator('es', { sensitivity: 'base' });

/** Minúsculas y sin diacríticos, para comparar búsquedas. */
export function normalizeCatalogText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function parseCatalogOrder(value: string | null | undefined): CatalogOrder {
  return CATALOG_ORDERS.find((order) => order === value) ?? 'relevancia';
}

/**
 * Filtra por título o código (sin acentos ni mayúsculas) y por rango de precio
 * en USD, con mínimo y máximo inclusivos. Conserva el orden recibido.
 */
export function filterCatalog<T extends CatalogItem>(
  items: readonly T[],
  filters: CatalogFilters,
): readonly T[] {
  const query = normalizeCatalogText((filters.query ?? '').trim());
  const minPrice = filters.minPrice ?? null;
  const maxPrice = filters.maxPrice ?? null;

  return items.filter((item) => {
    if (query) {
      const matches =
        normalizeCatalogText(item.title).includes(query) ||
        normalizeCatalogText(item.referenceCode).includes(query);
      if (!matches) {
        return false;
      }
    }

    if (minPrice !== null && item.priceUsd < minPrice) {
      return false;
    }

    if (maxPrice !== null && item.priceUsd > maxPrice) {
      return false;
    }

    return true;
  });
}

/** Ordena una copia de la lista; «relevancia» conserva el orden original. */
export function sortCatalog<T extends CatalogItem>(
  items: readonly T[],
  order: CatalogOrder = 'relevancia',
): readonly T[] {
  if (order === 'relevancia') {
    return items;
  }

  const sorted = [...items];

  switch (order) {
    case 'precio-asc':
      sorted.sort(
        (left, right) => left.priceUsd - right.priceUsd || compareTitles(left, right),
      );
      break;
    case 'precio-desc':
      sorted.sort(
        (left, right) => right.priceUsd - left.priceUsd || compareTitles(left, right),
      );
      break;
    case 'nombre':
      sorted.sort(compareTitles);
      break;
  }

  return sorted;
}

function compareTitles(left: CatalogItem, right: CatalogItem): number {
  return (
    SPANISH_COLLATOR.compare(left.title, right.title) ||
    SPANISH_COLLATOR.compare(left.referenceCode, right.referenceCode)
  );
}
