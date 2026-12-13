import { describe, expect, it } from 'vitest';

import { resolveHomeBlocks } from './home';
import type { SiteFeed, SiteHomeBanner, SiteHomeBlock, SiteListing } from './types.ts';

const CATALOG: readonly SiteListing[] = [
  listing('NV-0001', 'Nevera Mabe'),
  listing('NV-0002', 'Cafetera'),
  listing('NV-0003', 'Juego de sábanas'),
];

const BANNER: SiteHomeBanner = {
  kind: 'banner',
  brand: 'Tienda aliada',
  headline: 'Equipa tu cocina con descuento',
  description: 'Beneficio exclusivo para clientes de NexVenta.',
  url: 'https://tienda.example/oferta',
  image: {
    local_path: '/media/banners/b2bbe763.png',
    alt: 'Cocina equipada de la tienda aliada',
    width: 800,
    height: 500,
  },
  qr_path: '/media/banners/qr-5cf47fc0.svg',
};

function listing(referenceCode: string, title: string): SiteListing {
  return {
    title,
    slug: title.toLowerCase().replace(/\s+/g, '-'),
    reference_code: referenceCode,
    description: 'Descripción de prueba.',
    price_usd: 10,
    category_slug: 'hogar',
    category_name: 'Hogar',
    published_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-01T10:00:00.000Z',
    images: [],
  };
}

function feedWith(blocks: readonly SiteHomeBlock[]): SiteFeed {
  return {
    generated_at: '2026-12-12T00:00:00.000Z',
    whatsapp: '5355551234',
    site: {
      store_name: 'NexVenta',
      hero_title: 'Todo lo que buscas para tu casa y tu día.',
      hero_subtitle: 'Productos seleccionados, precios en USD y compra por WhatsApp.',
      seo_title: 'NexVenta',
      seo_description: 'Marketplace de productos para el hogar.',
    },
    categories: [{ slug: 'hogar', name: 'Hogar', sort_order: 0, count: 3 }],
    listings: CATALOG,
    home: { blocks },
  };
}

describe('resolveHomeBlocks', () => {
  it('resuelve una sección con los productos en el orden de sus referencias', () => {
    const blocks = resolveHomeBlocks(
      feedWith([
        {
          kind: 'section',
          title: 'Más vendidos',
          subtitle: 'Los favoritos de la casa.',
          listings: ['NV-0003', 'NV-0001'],
        },
      ]),
    );

    expect(blocks).toHaveLength(1);
    const section = blocks[0];
    expect(section?.kind).toBe('section');
    if (section?.kind !== 'section') {
      throw new Error('Se esperaba una sección.');
    }
    expect(section.listings.map((item) => item.reference_code)).toEqual(['NV-0003', 'NV-0001']);
  });

  it('descarta un código desconocido sin romper la sección', () => {
    const blocks = resolveHomeBlocks(
      feedWith([
        {
          kind: 'section',
          title: 'Selección',
          subtitle: '',
          listings: ['NV-0001', 'NV-9999'],
        },
      ]),
    );

    expect(blocks).toHaveLength(1);
    const section = blocks[0];
    if (section?.kind !== 'section') {
      throw new Error('Se esperaba una sección.');
    }
    expect(section.listings.map((item) => item.reference_code)).toEqual(['NV-0001']);
  });

  it('omite una sección sin productos resueltos', () => {
    const blocks = resolveHomeBlocks(
      feedWith([
        {
          kind: 'section',
          title: 'Vacía',
          subtitle: '',
          listings: ['NV-9999'],
        },
      ]),
    );

    expect(blocks).toEqual([]);
  });

  it('conserva el banner con su imagen y su QR', () => {
    const blocks = resolveHomeBlocks(feedWith([BANNER]));

    expect(blocks).toEqual([BANNER]);
  });

  it('conserva el orden de los bloques', () => {
    const blocks = resolveHomeBlocks(
      feedWith([
        { kind: 'section', title: 'Primera', subtitle: '', listings: ['NV-0001'] },
        BANNER,
        { kind: 'section', title: 'Segunda', subtitle: '', listings: ['NV-0002'] },
      ]),
    );

    expect(blocks.map((block) => block.kind)).toEqual(['section', 'banner', 'section']);
    expect(blocks.map((block) => (block.kind === 'section' ? block.title : block.brand))).toEqual([
      'Primera',
      'Tienda aliada',
      'Segunda',
    ]);
  });
});
