import {
  filterCatalog,
  parseCatalogOrder,
  sortCatalog,
  type CatalogItem,
  type CatalogOrder,
} from '../lib/catalog';

interface CatalogNode extends CatalogItem {
  readonly node: HTMLLIElement;
}

interface ActiveFilters {
  readonly query: string;
  readonly minPrice: number | null;
  readonly maxPrice: number | null;
  readonly order: CatalogOrder;
}

const form = document.querySelector<HTMLFormElement>('[data-catalog-filters]');
const queryInput = form?.querySelector<HTMLInputElement>('[name="q"]') ?? null;
const minInput = form?.querySelector<HTMLInputElement>('[name="min"]') ?? null;
const maxInput = form?.querySelector<HTMLInputElement>('[name="max"]') ?? null;
const orderSelect = form?.querySelector<HTMLSelectElement>('[name="orden"]') ?? null;
const grid = document.querySelector<HTMLElement>('[data-catalog-grid]');
const count = document.querySelector<HTMLElement>('[data-catalog-count]');
const empty = document.querySelector<HTMLElement>('[data-catalog-empty]');

if (
  form &&
  queryInput &&
  minInput &&
  maxInput &&
  orderSelect &&
  grid &&
  count &&
  empty
) {
  const items: readonly CatalogNode[] = Array.from(
    grid.querySelectorAll<HTMLLIElement>('[data-catalog-item]'),
  ).map((node) => {
    const price = Number(node.dataset['price']);
    return {
      id: node.dataset['catalogId'] ?? '',
      title: node.dataset['title'] ?? '',
      referenceCode: node.dataset['code'] ?? '',
      priceUsd: Number.isFinite(price) ? price : 0,
      node,
    };
  });

  const countLabel = (value: number): string =>
    `${value} ${value === 1 ? 'producto' : 'productos'}`;

  const readPrice = (input: HTMLInputElement): number | null => {
    const raw = input.value.trim().replace(',', '.');
    if (!raw) {
      return null;
    }

    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
  };

  const readFilters = (): ActiveFilters => ({
    query: queryInput.value,
    minPrice: readPrice(minInput),
    maxPrice: readPrice(maxInput),
    order: parseCatalogOrder(orderSelect.value),
  });

  const writeUrl = (filters: ActiveFilters): void => {
    const url = new URL(window.location.href);
    const params = url.searchParams;

    const put = (key: string, value: string | null): void => {
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
    };

    put('q', filters.query.trim());
    put('min', filters.minPrice === null ? null : String(filters.minPrice));
    put('max', filters.maxPrice === null ? null : String(filters.maxPrice));
    put('orden', filters.order === 'relevancia' ? null : filters.order);

    window.history.replaceState(null, '', url);
  };

  const apply = (updateUrl: boolean): void => {
    const filters = readFilters();
    const visible = sortCatalog(filterCatalog(items, filters), filters.order);
    const visibleIds = new Set(visible.map((entry) => entry.id));

    for (const entry of items) {
      entry.node.hidden = !visibleIds.has(entry.id);
    }

    for (const entry of visible) {
      grid.append(entry.node);
    }

    count.textContent = visible.length === 0 ? 'Sin resultados' : countLabel(visible.length);
    empty.hidden = visible.length > 0;

    if (updateUrl) {
      writeUrl(filters);
    }
  };

  const params = new URLSearchParams(window.location.search);
  queryInput.value = params.get('q') ?? '';
  minInput.value = params.get('min') ?? '';
  maxInput.value = params.get('max') ?? '';
  orderSelect.value = parseCatalogOrder(params.get('orden'));
  apply(false);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    apply(true);
  });

  for (const input of [queryInput, minInput, maxInput]) {
    input.addEventListener('input', () => {
      apply(true);
    });
  }

  orderSelect.addEventListener('change', () => {
    apply(true);
  });

  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-catalog-clear]')) {
    button.addEventListener('click', () => {
      form.reset();
      orderSelect.value = 'relevancia';
      apply(true);
      queryInput.focus();
    });
  }
}
