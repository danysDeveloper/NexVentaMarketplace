import { describe, expect, it } from 'vitest';

import { searchListings } from './search';

const index = [
  {
    title: 'Nevera Mabe',
    reference_code: 'NV-0001',
    category_slug: 'electrodomesticos',
    category_name: 'Electrodomésticos',
    path: '/p/nevera-mabe-nv-0001',
    price_usd: 440,
    image: '/media/nv-0001/0-abc12345.png',
    width: 400,
    height: 500,
    alt: 'Nevera Mabe',
  },
  {
    title: 'Café molido',
    reference_code: 'NV-0002',
    category_slug: 'hogar',
    category_name: 'Hogar',
    path: '/p/cafe-molido-nv-0002',
    price_usd: 8.5,
    image: '/placeholder.svg',
    width: 800,
    height: 1000,
    alt: '',
  },
  {
    title: 'Juego de sábanas',
    reference_code: 'NV-0003',
    category_slug: 'hogar',
    category_name: 'Hogar',
    path: '/p/juego-de-sabanas-nv-0003',
    price_usd: 22,
    image: '/placeholder.svg',
    width: 800,
    height: 1000,
    alt: '',
  },
];

describe('searchListings', () => {
  it('encuentra por título sin distinguir mayúsculas', () => {
    expect(searchListings(index, 'nevera').map((entry) => entry.reference_code)).toEqual([
      'NV-0001',
    ]);
  });

  it('encuentra por código de referencia', () => {
    expect(searchListings(index, 'nv-0001').map((entry) => entry.reference_code)).toEqual([
      'NV-0001',
    ]);
  });

  it('ignora acentos en la consulta y en el título', () => {
    expect(searchListings(index, 'cafe').map((entry) => entry.title)).toEqual(['Café molido']);
    expect(searchListings(index, 'CAFÉ').map((entry) => entry.title)).toEqual(['Café molido']);
  });

  it('filtra por categoría', () => {
    expect(searchListings(index, '', 'hogar').map((entry) => entry.reference_code)).toEqual([
      'NV-0002',
      'NV-0003',
    ]);
  });

  it('combina consulta y categoría', () => {
    expect(searchListings(index, 'sabanas', 'hogar').map((entry) => entry.reference_code)).toEqual([
      'NV-0003',
    ]);
    expect(searchListings(index, 'nevera', 'hogar')).toEqual([]);
  });

  it('devuelve una lista vacía sin resultados', () => {
    expect(searchListings(index, 'licuadora')).toEqual([]);
  });

  it('devuelve todo el índice sin consulta ni categoría', () => {
    expect(searchListings(index, '')).toHaveLength(3);
  });
});
