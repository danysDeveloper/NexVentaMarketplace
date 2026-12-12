import { describe, expect, it } from 'vitest';

import { assertNoPrivateKeys, parseFeed } from './feed';

interface FixtureImage {
  url: string;
  alt: string;
  sort_order: number;
}

interface FixtureListing {
  title: string;
  slug: string;
  reference_code: string;
  description: string;
  price_usd: number;
  category_slug: string;
  category_name: string;
  published_at: string;
  updated_at: string;
  images: FixtureImage[];
}

interface FixtureCategory {
  slug: string;
  name: string;
  sort_order: number;
  count: number;
}

interface FixtureSite {
  store_name: string;
  hero_title: string;
  hero_subtitle: string;
  seo_title: string;
  seo_description: string;
}

interface FixtureFeed {
  generated_at: string;
  whatsapp: string | null;
  site: FixtureSite;
  categories: FixtureCategory[];
  listings: FixtureListing[];
}

interface FixtureHomeSection {
  kind: 'section';
  title: string;
  subtitle: string;
  listings: string[];
}

interface FixtureHomeBanner {
  kind: 'banner';
  brand: string;
  headline: string;
  description: string;
  url: string;
  image_url: string;
  image_alt: string;
}

type FixtureHomeBlock = FixtureHomeSection | FixtureHomeBanner;

interface FixtureHome {
  blocks: FixtureHomeBlock[];
}

function makeFeed(): FixtureFeed {
  return {
    generated_at: '2026-12-05T00:00:00.000Z',
    whatsapp: '5355551234',
    site: {
      store_name: 'NexVenta',
      hero_title: 'Electrodomésticos y hogar, directo por WhatsApp.',
      hero_subtitle: 'Un catálogo ordenado, con precios en USD y compra directa por WhatsApp.',
      seo_title: 'Electrodomésticos y hogar, directo por WhatsApp',
      seo_description:
        'Compra electrodomésticos y artículos para el hogar en NexVenta. Precios en USD y compra coordinada por WhatsApp.',
    },
    categories: [
      { slug: 'electrodomesticos', name: 'Electrodomésticos', sort_order: 0, count: 2 },
      { slug: 'hogar', name: 'Hogar', sort_order: 1, count: 1 },
      { slug: 'otros', name: 'Otros', sort_order: 2, count: 0 },
    ],
    listings: [
      {
        title: 'Nevera Mabe',
        slug: 'nevera-mabe',
        reference_code: 'NV-0001',
        description: 'Nevera de 9 pies cúbicos.',
        price_usd: 440,
        category_slug: 'electrodomesticos',
        category_name: 'Electrodomésticos',
        published_at: '2026-12-01T10:00:00.000Z',
        updated_at: '2026-12-01T10:00:00.000Z',
        images: [
          { url: 'https://example.test/nevera.png', alt: 'Nevera Mabe', sort_order: 0 },
        ],
      },
      {
        title: 'Cafetera',
        slug: 'cafetera',
        reference_code: 'NV-0002',
        description: 'Cafetera de filtro.',
        price_usd: 35.5,
        category_slug: 'electrodomesticos',
        category_name: 'Electrodomésticos',
        published_at: '2026-11-30T10:00:00.000Z',
        updated_at: '2026-11-30T10:00:00.000Z',
        images: [],
      },
      {
        title: 'Juego de sábanas',
        slug: 'juego-de-sabanas',
        reference_code: 'NV-0003',
        description: 'Juego de sábanas de algodón.',
        price_usd: 22,
        category_slug: 'hogar',
        category_name: 'Hogar',
        published_at: '2026-11-29T10:00:00.000Z',
        updated_at: '2026-11-29T10:00:00.000Z',
        images: [],
      },
    ],
  };
}

function cloneFeed(): FixtureFeed {
  return structuredClone(makeFeed());
}

function firstListing(feed: FixtureFeed): FixtureListing {
  const listing = feed.listings[0];
  if (!listing) {
    throw new Error('Falta la primera publicación del fixture.');
  }
  return listing;
}

const BANNER_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function makeSection(overrides: Partial<FixtureHomeSection> = {}): FixtureHomeSection {
  return {
    kind: 'section',
    title: 'Más vendidos',
    subtitle: 'Los favoritos de la casa.',
    listings: ['NV-0001', 'NV-0003'],
    ...overrides,
  };
}

function makeBanner(overrides: Partial<FixtureHomeBanner> = {}): FixtureHomeBanner {
  return {
    kind: 'banner',
    brand: 'Tienda aliada',
    headline: 'Equipa tu cocina con descuento',
    description: 'Beneficio exclusivo para clientes de NexVenta.',
    url: 'https://tienda.example/oferta',
    image_url: BANNER_DATA_URL,
    image_alt: 'Cocina equipada de la tienda aliada',
    ...overrides,
  };
}

function feedWithHome(blocks: FixtureHomeBlock[]): FixtureFeed & { home: FixtureHome } {
  return { ...makeFeed(), home: { blocks } };
}

describe('parseFeed', () => {
  it('acepta el feed válido', () => {
    const feed = parseFeed(makeFeed());

    expect(feed.listings).toHaveLength(3);
    expect(feed.categories).toHaveLength(3);
    expect(feed.whatsapp).toBe('5355551234');
  });

  it('acepta un feed vacío sin WhatsApp', () => {
    const raw = cloneFeed();
    raw.whatsapp = null;
    raw.listings = [];
    for (const category of raw.categories) {
      category.count = 0;
    }

    const feed = parseFeed(raw);

    expect(feed.listings).toEqual([]);
    expect(feed.whatsapp).toBeNull();
  });

  it('rechaza WhatsApp ausente cuando hay publicaciones', () => {
    const raw = cloneFeed();
    raw.whatsapp = null;

    expect(() => parseFeed(raw)).toThrow(/whatsapp/i);
  });

  it('rechaza un WhatsApp fuera del rango 8 a 15 dígitos', () => {
    const raw = cloneFeed();
    raw.whatsapp = '123';

    expect(() => parseFeed(raw)).toThrow(/whatsapp/i);
  });

  it('exige el objeto site', () => {
    const raw = cloneFeed() as Partial<FixtureFeed>;
    delete raw.site;

    expect(() => parseFeed(raw)).toThrow(/site/i);
  });

  it('rechaza un store_name vacío', () => {
    const raw = cloneFeed();
    raw.site.store_name = '   ';

    expect(() => parseFeed(raw)).toThrow(/store_name/i);
  });

  it('rechaza un seo_description de más de 200 caracteres', () => {
    const raw = cloneFeed();
    raw.site.seo_description = 'a'.repeat(201);

    expect(() => parseFeed(raw)).toThrow(/seo_description/i);
  });

  it('copia un site válido tal cual', () => {
    const raw = cloneFeed();
    raw.site.store_name = 'Mi Tienda';

    expect(parseFeed(raw).site).toEqual(raw.site);
  });

  it('rechaza un precio de cero', () => {
    const raw = cloneFeed();
    firstListing(raw).price_usd = 0;

    expect(() => parseFeed(raw)).toThrow(/price_usd/i);
  });

  it('rechaza un precio que redondea a cero', () => {
    for (const price of [0.001, 0.004]) {
      const raw = cloneFeed();
      firstListing(raw).price_usd = price;

      expect(() => parseFeed(raw)).toThrow(/price_usd/i);
    }
  });

  it('redondea un precio positivo al centavo', () => {
    const raw = cloneFeed();
    firstListing(raw).price_usd = 0.006;

    expect(parseFeed(raw).listings[0]?.price_usd).toBe(0.01);
  });

  it('valida la longitud máxima del título', () => {
    const ok = cloneFeed();
    firstListing(ok).title = 'a'.repeat(120);
    expect(() => parseFeed(ok)).not.toThrow();

    const bad = cloneFeed();
    firstListing(bad).title = 'a'.repeat(121);
    expect(() => parseFeed(bad)).toThrow(/title/i);
  });

  it('valida la longitud máxima de la descripción', () => {
    const ok = cloneFeed();
    firstListing(ok).description = 'a'.repeat(2000);
    expect(() => parseFeed(ok)).not.toThrow();

    const bad = cloneFeed();
    firstListing(bad).description = 'a'.repeat(2001);
    expect(() => parseFeed(bad)).toThrow(/description/i);
  });

  it('valida la longitud máxima del nombre de categoría', () => {
    const ok = cloneFeed();
    const name = 'a'.repeat(60);
    ok.categories[0]!.name = name;
    for (const listing of ok.listings) {
      if (listing.category_slug === 'electrodomesticos') {
        listing.category_name = name;
      }
    }
    expect(() => parseFeed(ok)).not.toThrow();

    const bad = cloneFeed();
    const badName = 'a'.repeat(61);
    bad.categories[0]!.name = badName;
    for (const listing of bad.listings) {
      if (listing.category_slug === 'electrodomesticos') {
        listing.category_name = badName;
      }
    }
    expect(() => parseFeed(bad)).toThrow(/categories\[0\]\.name/i);
  });

  it('valida la longitud máxima del alt de una imagen', () => {
    const ok = cloneFeed();
    firstListing(ok).images[0]!.alt = 'a'.repeat(200);
    expect(() => parseFeed(ok)).not.toThrow();

    const bad = cloneFeed();
    firstListing(bad).images[0]!.alt = 'a'.repeat(201);
    expect(() => parseFeed(bad)).toThrow(/alt/i);
  });

  it('rechaza slugs duplicados', () => {
    const raw = cloneFeed();
    const second = raw.listings[1];
    if (!second) {
      throw new Error('Falta la segunda publicación del fixture.');
    }
    second.slug = firstListing(raw).slug;

    expect(() => parseFeed(raw)).toThrow(/slug/i);
  });

  it('rechaza códigos de referencia duplicados', () => {
    const raw = cloneFeed();
    const second = raw.listings[1];
    if (!second) {
      throw new Error('Falta la segunda publicación del fixture.');
    }
    second.reference_code = firstListing(raw).reference_code.toLowerCase();

    expect(() => parseFeed(raw)).toThrow(/reference_code/i);
  });

  it('rechaza una categoría inexistente', () => {
    const raw = cloneFeed();
    firstListing(raw).category_slug = 'no-existe';

    expect(() => parseFeed(raw)).toThrow(/category/i);
  });

  it('rechaza más de cinco imágenes', () => {
    const raw = cloneFeed();
    firstListing(raw).images = Array.from({ length: 6 }, (_, index) => ({
      url: `https://example.test/foto-${index}.png`,
      alt: `Foto ${index}`,
      sort_order: index,
    }));

    expect(() => parseFeed(raw)).toThrow(/images/i);
  });

  it('rechaza claves privadas en la raíz y en las publicaciones', () => {
    const root = cloneFeed() as FixtureFeed & { user_id?: string };
    root.user_id = 'uuid-privado';
    expect(() => parseFeed(root)).toThrow(/user_id/i);

    const nested = cloneFeed() as FixtureFeed & {
      listings: Array<FixtureListing & { supplier?: string }>;
    };
    const listing = nested.listings[0];
    if (!listing) {
      throw new Error('Falta la primera publicación del fixture.');
    }
    listing.supplier = 'Proveedor';

    expect(() => parseFeed(nested)).toThrow(/supplier/i);
  });

  it('rechaza comisiones, ofertas y datos de contacto privados', () => {
    for (const key of ['offer', 'offers', 'commission', 'commission_usd', 'email']) {
      const raw = cloneFeed() as FixtureFeed & Record<string, unknown>;
      raw[key] = 'privado';

      expect(() => parseFeed(raw)).toThrow(new RegExp(key, 'i'));
    }
  });

  it('rechaza un valor que no es un objeto', () => {
    expect(() => parseFeed(null)).toThrow(/objeto/i);
    expect(() => parseFeed([])).toThrow(/objeto/i);
  });
});

describe('parseFeed home', () => {
  it('devuelve home vacío cuando el feed no incluye home', () => {
    expect(parseFeed(makeFeed()).home).toEqual({ blocks: [] });
  });

  it('conserva el orden y los campos de una sección y un banner válidos', () => {
    const raw = feedWithHome([
      makeSection({ listings: ['nv-0003', 'NV-0001'] }),
      makeBanner(),
    ]);

    expect(parseFeed(raw).home.blocks).toEqual([
      {
        kind: 'section',
        title: 'Más vendidos',
        subtitle: 'Los favoritos de la casa.',
        listings: ['NV-0003', 'NV-0001'],
      },
      {
        kind: 'banner',
        brand: 'Tienda aliada',
        headline: 'Equipa tu cocina con descuento',
        description: 'Beneficio exclusivo para clientes de NexVenta.',
        url: 'https://tienda.example/oferta',
        image_url: BANNER_DATA_URL,
        image_alt: 'Cocina equipada de la tienda aliada',
      },
    ]);
  });

  it('acepta subtítulo, descripción y alt vacíos', () => {
    const raw = feedWithHome([
      makeSection({ subtitle: '' }),
      makeBanner({ description: '', image_alt: '' }),
    ]);

    expect(parseFeed(raw).home.blocks).toMatchObject([
      { kind: 'section', subtitle: '' },
      { kind: 'banner', description: '', image_alt: '' },
    ]);
  });

  it('normaliza la URL https del banner', () => {
    const raw = feedWithHome([
      makeBanner({ url: 'https://Tienda.Example/oferta' }),
    ]);

    expect(parseFeed(raw).home.blocks[0]).toMatchObject({
      url: 'https://tienda.example/oferta',
    });
  });

  it('acepta una data URL de imagen en el banner', () => {
    const raw = feedWithHome([makeBanner({ image_url: BANNER_DATA_URL })]);

    expect(parseFeed(raw).home.blocks[0]).toMatchObject({ image_url: BANNER_DATA_URL });
  });

  it('rechaza una referencia desconocida en una sección', () => {
    const raw = feedWithHome([makeSection({ listings: ['NV-9999'] })]);

    expect(() => parseFeed(raw)).toThrow(/home\.blocks\[0\]\.listings/i);
  });

  it('rechaza una referencia con formato inválido', () => {
    const raw = feedWithHome([makeSection({ listings: ['NV-12'] })]);

    expect(() => parseFeed(raw)).toThrow(/formato NV-0000/i);
  });

  it('rechaza referencias duplicadas sin distinguir mayúsculas', () => {
    for (const listings of [
      ['NV-0001', 'NV-0001'],
      ['NV-0001', 'nv-0001'],
    ]) {
      const raw = feedWithHome([makeSection({ listings })]);

      expect(() => parseFeed(raw)).toThrow(/duplicad/i);
    }
  });

  it('rechaza una sección con más de ocho referencias', () => {
    const listings = Array.from({ length: 9 }, (_, index) => `NV-000${index + 1}`);
    const raw = feedWithHome([makeSection({ listings })]);

    expect(() => parseFeed(raw)).toThrow(/no puede tener más de 8 referencias/i);
  });

  it('rechaza más de cuarenta bloques', () => {
    const blocks = Array.from({ length: 41 }, (_, index) =>
      makeSection({ title: `Bloque ${index}` }),
    );

    expect(() => parseFeed(feedWithHome(blocks))).toThrow(/40 bloques/i);
  });

  it('rechaza una URL http en el banner', () => {
    const raw = feedWithHome([makeBanner({ url: 'http://tienda.example/oferta' })]);

    expect(() => parseFeed(raw)).toThrow(/\.url/i);
  });

  it('rechaza una URL no parseable en el banner', () => {
    const raw = feedWithHome([makeBanner({ url: 'no-es-una-url' })]);

    expect(() => parseFeed(raw)).toThrow(/\.url/i);
  });

  it('rechaza una imagen de banner inválida', () => {
    const raw = feedWithHome([makeBanner({ image_url: 'http://example.test/banner.png' })]);

    expect(() => parseFeed(raw)).toThrow(/image_url/i);
  });

  it('rechaza un alt de banner de más de 200 caracteres', () => {
    const raw = feedWithHome([makeBanner({ image_alt: 'a'.repeat(201) })]);

    expect(() => parseFeed(raw)).toThrow(/image_alt/i);
  });

  it('rechaza textos que superan sus límites', () => {
    const cases: Array<[FixtureHomeBlock, RegExp]> = [
      [makeSection({ title: 'a'.repeat(81) }), /title/i],
      [makeSection({ subtitle: 'a'.repeat(201) }), /subtitle/i],
      [makeBanner({ brand: 'a'.repeat(61) }), /brand/i],
      [makeBanner({ headline: 'a'.repeat(121) }), /headline/i],
      [makeBanner({ description: 'a'.repeat(241) }), /description/i],
    ];

    for (const [block, pattern] of cases) {
      expect(() => parseFeed(feedWithHome([block]))).toThrow(pattern);
    }
  });

  it('rechaza home nulo', () => {
    const raw = { ...makeFeed(), home: null };

    expect(() => parseFeed(raw)).toThrow(/home/i);
  });

  it('rechaza home sin blocks', () => {
    const raw = { ...makeFeed(), home: {} } as unknown as FixtureFeed;

    expect(() => parseFeed(raw)).toThrow(/home\.blocks/i);
  });

  it('rechaza blocks que no es un arreglo', () => {
    const raw = { ...makeFeed(), home: { blocks: 'sección' } } as unknown as FixtureFeed;

    expect(() => parseFeed(raw)).toThrow(/home\.blocks/i);
  });

  it('rechaza un bloque con kind desconocido', () => {
    const raw = feedWithHome([
      { kind: 'otro', title: 'Bloque' } as unknown as FixtureHomeBlock,
    ]);

    expect(() => parseFeed(raw)).toThrow(/kind/i);
  });

  it('rechaza las claves privadas commission, commission_usd, image_path y storage_path', () => {
    for (const key of ['commission', 'commission_usd', 'image_path', 'storage_path']) {
      const raw = { ...makeFeed(), [key]: 'privado' } as unknown as FixtureFeed;

      expect(() => parseFeed(raw)).toThrow(new RegExp(key, 'i'));
    }
  });
});

describe('assertNoPrivateKeys', () => {
  it('recorre objetos y arreglos anidados', () => {
    const value = {
      listings: [
        {
          images: [{ rate_used: 410 }],
        },
      ],
    };

    expect(() => assertNoPrivateKeys(value)).toThrow(/rate_used/i);
  });

  it('acepta un objeto público sin claves privadas', () => {
    expect(() =>
      assertNoPrivateKeys({ '@type': 'Product', name: 'Nevera', price_usd: 440 }),
    ).not.toThrow();
  });
});
