import { describe, expect, it } from 'vitest';

import {
  filterCatalog,
  parseCatalogOrder,
  sortCatalog,
  type CatalogItem,
} from './catalog';

const ITEMS: readonly CatalogItem[] = [
  item('NV-0001', 'Nevera Mabe', 450),
  item('NV-0002', 'Cafetera eléctrica', 25),
  item('NV-0003', 'Juego de sábanas', 18.5),
  item('NV-0004', 'Ámbar lámpara', 60),
];

function item(referenceCode: string, title: string, priceUsd: number): CatalogItem {
  return { id: referenceCode, referenceCode, title, priceUsd };
}

function codes(items: readonly CatalogItem[]): string[] {
  return items.map((entry) => entry.referenceCode);
}

describe('filterCatalog', () => {
  it('busca por título sin distinguir mayúsculas ni acentos', () => {
    const matches = filterCatalog(ITEMS, { query: 'CAFETERA ELECTRICA' });

    expect(codes(matches)).toEqual(['NV-0002']);
  });

  it('busca por título con acentos escritos sin acento', () => {
    const matches = filterCatalog(ITEMS, { query: 'sabanas' });

    expect(codes(matches)).toEqual(['NV-0003']);
  });

  it('busca por código sin distinguir mayúsculas', () => {
    const matches = filterCatalog(ITEMS, { query: 'nv-0004' });

    expect(codes(matches)).toEqual(['NV-0004']);
  });

  it('aplica el precio mínimo de forma inclusiva', () => {
    const matches = filterCatalog(ITEMS, { minPrice: 60 });

    expect(codes(matches)).toEqual(['NV-0001', 'NV-0004']);
  });

  it('aplica el precio máximo de forma inclusiva', () => {
    const matches = filterCatalog(ITEMS, { maxPrice: 25 });

    expect(codes(matches)).toEqual(['NV-0002', 'NV-0003']);
  });

  it('combina búsqueda y rango de precio', () => {
    const matches = filterCatalog(ITEMS, { query: 'a', minPrice: 20, maxPrice: 100 });

    expect(codes(matches)).toEqual(['NV-0002', 'NV-0004']);
  });

  it('devuelve una lista vacía cuando la combinación no tiene resultados', () => {
    const matches = filterCatalog(ITEMS, { query: 'nevera', maxPrice: 100 });

    expect(matches).toEqual([]);
  });
});

describe('sortCatalog', () => {
  it('ordena por precio ascendente', () => {
    const sorted = sortCatalog(ITEMS, 'precio-asc');

    expect(codes(sorted)).toEqual(['NV-0003', 'NV-0002', 'NV-0004', 'NV-0001']);
  });

  it('ordena por precio descendente', () => {
    const sorted = sortCatalog(ITEMS, 'precio-desc');

    expect(codes(sorted)).toEqual(['NV-0001', 'NV-0004', 'NV-0002', 'NV-0003']);
  });

  it('ordena por nombre A–Z respetando los acentos del español', () => {
    const sorted = sortCatalog(ITEMS, 'nombre');

    expect(codes(sorted)).toEqual(['NV-0004', 'NV-0002', 'NV-0003', 'NV-0001']);
  });

  it('conserva el orden original en relevancia', () => {
    const sorted = sortCatalog(ITEMS, 'relevancia');

    expect(codes(sorted)).toEqual(['NV-0001', 'NV-0002', 'NV-0003', 'NV-0004']);
  });
});

describe('parseCatalogOrder', () => {
  it('acepta los valores conocidos', () => {
    expect(parseCatalogOrder('precio-asc')).toBe('precio-asc');
    expect(parseCatalogOrder('precio-desc')).toBe('precio-desc');
    expect(parseCatalogOrder('nombre')).toBe('nombre');
    expect(parseCatalogOrder('relevancia')).toBe('relevancia');
  });

  it('cae en relevancia con valores ausentes o desconocidos', () => {
    expect(parseCatalogOrder(null)).toBe('relevancia');
    expect(parseCatalogOrder('')).toBe('relevancia');
    expect(parseCatalogOrder('precio')).toBe('relevancia');
  });
});
