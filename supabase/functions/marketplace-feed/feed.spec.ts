import { describe, expect, it, vi } from 'vitest';
import { buildFeed, FeedError, safeEqual, type FeedSource } from './feed';

const OWNER_ID = '2fad9c8c-0a5d-4cd6-92ad-a851dd7c7bc3';

const SITE_DEFAULTS = {
  store_name: 'NexVenta',
  hero_title: 'Electrodomésticos y hogar, directo por WhatsApp.',
  hero_subtitle: 'Un catálogo ordenado, con precios en USD y compra directa por WhatsApp.',
  seo_title: 'Electrodomésticos y hogar, directo por WhatsApp',
  seo_description:
    'Compra electrodomésticos y artículos para el hogar en NexVenta. Precios en USD y compra coordinada por WhatsApp.',
};

function listing(
  overrides: Partial<FeedSource['listings'][number]> = {},
): FeedSource['listings'][number] {
  return {
    id: 'listing-nevera',
    title: 'Nevera Mabe',
    slug: 'nevera-mabe',
    reference_code: 'NV-0001',
    description: 'Nevera de 9 pies.',
    price_usd: '440.00',
    category_id: 'cat-hogar',
    status: 'published',
    published_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

function source(overrides: Partial<FeedSource> = {}): FeedSource {
  return {
    settings: {
      store_name: 'NexVenta',
      whatsapp_number: '5355648133',
      hero_title: 'Electrodomésticos y hogar, directo por WhatsApp.',
      hero_subtitle: 'Un catálogo ordenado, con precios en USD y compra directa por WhatsApp.',
      seo_title: 'Electrodomésticos y hogar, directo por WhatsApp',
      seo_description:
        'Compra electrodomésticos y artículos para el hogar en NexVenta. Precios en USD y compra coordinada por WhatsApp.',
    },
    categories: [
      {
        id: 'cat-electro',
        name: 'Electrodomésticos',
        slug: 'electrodomesticos',
        sort_order: 0,
      },
      {
        id: 'cat-hogar',
        name: 'Hogar',
        slug: 'hogar',
        sort_order: 1,
      },
      {
        id: 'cat-otros',
        name: 'Otros',
        slug: 'otros',
        sort_order: 2,
      },
    ],
    listings: [
      listing(),
      listing({
        id: 'listing-cafetera',
        title: 'Cafetera',
        slug: 'cafetera',
        reference_code: 'NV-0002',
        description: '',
        price_usd: 120.5,
        category_id: 'cat-electro',
        published_at: '2026-12-03T10:00:00.000Z',
        updated_at: '2026-12-03T10:00:00.000Z',
      }),
    ],
    images: [
      {
        listing_id: 'listing-nevera',
        storage_path: 'listing-nevera/b.webp',
        alt_text: 'Lado',
        sort_order: 1,
      },
      {
        listing_id: 'listing-nevera',
        storage_path: 'listing-nevera/a.webp',
        alt_text: 'Frente',
        sort_order: 0,
      },
      {
        listing_id: 'listing-cafetera',
        storage_path: 'listing-cafetera/a.webp',
        alt_text: '',
        sort_order: 0,
      },
    ],
    homeBlocks: [],
    homeBlockListings: [],
    signImage: vi.fn(async (path: string) => `https://signed.example/${path}?token=abc`),
    ...overrides,
  };
}

function homeBlock(
  overrides: Partial<FeedSource['homeBlocks'][number]> = {},
): FeedSource['homeBlocks'][number] {
  return {
    id: 'block-seccion',
    kind: 'section',
    sort_order: 0,
    is_active: true,
    title: 'Destacados',
    subtitle: 'Lo mejor de la tienda',
    brand: null,
    headline: null,
    description: '',
    affiliate_url: null,
    image_path: null,
    image_alt: '',
    ...overrides,
  };
}

function bannerBlock(
  overrides: Partial<FeedSource['homeBlocks'][number]> = {},
): FeedSource['homeBlocks'][number] {
  return homeBlock({
    id: 'block-banner',
    kind: 'banner',
    title: null,
    subtitle: '',
    brand: 'Mabe',
    headline: 'Hasta 30% en línea blanca',
    description: 'Oferta válida por tiempo limitado.',
    affiliate_url: 'https://example.com/oferta',
    image_path: 'owner/home-banners/oferta.webp',
    image_alt: 'Banner de Mabe',
    ...overrides,
  });
}

function blockListing(
  overrides: Partial<FeedSource['homeBlockListings'][number]> = {},
): FeedSource['homeBlockListings'][number] {
  return {
    block_id: 'block-seccion',
    listing_id: 'listing-nevera',
    sort_order: 0,
    ...overrides,
  };
}

describe('buildFeed', () => {
  it('devuelve un feed vacío con defaults y sin WhatsApp', async () => {
    const feed = await buildFeed(
      source({ settings: null, categories: [], listings: [], images: [] }),
    );

    expect(feed.listings).toEqual([]);
    expect(feed.categories).toEqual([]);
    expect(feed.home).toEqual({ blocks: [] });
    expect(feed.whatsapp).toBeNull();
    expect(feed.site).toEqual(SITE_DEFAULTS);
    expect(Number.isNaN(Date.parse(feed.generated_at))).toBe(false);
  });

  it('incluye solo publicadas y excluye borradores y despublicadas', async () => {
    const base = source();
    const draft = listing({
      id: 'listing-draft',
      title: 'Borrador',
      slug: null,
      reference_code: null,
      price_usd: null,
      status: 'draft',
      published_at: null,
    });
    const unpublished = listing({
      id: 'listing-unpublished',
      title: 'Despublicada',
      slug: 'despublicada',
      reference_code: 'NV-0003',
      status: 'unpublished',
      published_at: '2026-12-04T10:00:00.000Z',
    });

    const feed = await buildFeed(source({ listings: [...base.listings, draft, unpublished] }));

    expect(feed.listings.map((item) => item.slug)).toEqual(['cafetera', 'nevera-mabe']);
  });

  it('cuenta solo publicadas por categoría e incluye categorías vacías', async () => {
    const feed = await buildFeed(source());

    expect(feed.categories).toEqual([
      { slug: 'electrodomesticos', name: 'Electrodomésticos', sort_order: 0, count: 1 },
      { slug: 'hogar', name: 'Hogar', sort_order: 1, count: 1 },
      { slug: 'otros', name: 'Otros', sort_order: 2, count: 0 },
    ]);
  });

  it('ordena categorías por sort_order y publicaciones por published_at descendente', async () => {
    const base = source();
    const feed = await buildFeed(
      source({
        categories: [...base.categories].reverse(),
        listings: [...base.listings].reverse(),
      }),
    );

    expect(feed.categories.map((category) => category.slug)).toEqual([
      'electrodomesticos',
      'hogar',
      'otros',
    ]);
    expect(feed.listings.map((item) => item.slug)).toEqual(['cafetera', 'nevera-mabe']);
  });

  it('firma las imágenes y las ordena por sort_order', async () => {
    const signImage = vi.fn(async (path: string) => `https://signed.example/${path}`);
    const feed = await buildFeed(source({ signImage }));

    const nevera = feed.listings.find((item) => item.slug === 'nevera-mabe');
    expect(nevera?.images).toEqual([
      {
        url: 'https://signed.example/listing-nevera/a.webp',
        alt: 'Frente',
        sort_order: 0,
      },
      {
        url: 'https://signed.example/listing-nevera/b.webp',
        alt: 'Lado',
        sort_order: 1,
      },
    ]);
    expect(signImage).toHaveBeenCalledWith('listing-nevera/a.webp');
    expect(signImage).toHaveBeenCalledWith('listing-nevera/b.webp');
    expect(signImage).toHaveBeenCalledWith('listing-cafetera/a.webp');
  });

  it('usa los valores de site de marketplace_settings', async () => {
    const feed = await buildFeed(
      source({
        settings: {
          ...source().settings!,
          store_name: 'Mi Tienda',
          hero_title: 'Título propio',
          hero_subtitle: 'Subtítulo propio',
          seo_title: 'SEO propio',
          seo_description: 'Descripción propia',
        },
      }),
    );

    expect(feed.site).toEqual({
      store_name: 'Mi Tienda',
      hero_title: 'Título propio',
      hero_subtitle: 'Subtítulo propio',
      seo_title: 'SEO propio',
      seo_description: 'Descripción propia',
    });
  });

  it('falla con 409 si hay publicaciones y falta WhatsApp', async () => {
    await expect(
      buildFeed(source({ settings: { ...source().settings!, whatsapp_number: null } })),
    ).rejects.toMatchObject({
      code: 'whatsapp_missing',
      status: 409,
    });
  });

  it('rechaza claves privadas en la raíz del feed', async () => {
    const base = source();

    await expect(
      buildFeed({ ...base, user_id: OWNER_ID } as unknown as FeedSource),
    ).rejects.toMatchObject({ code: 'private_field', status: 500 });
  });

  it('rechaza claves privadas anidadas en una publicación', async () => {
    const base = source();
    const privateListing = {
      ...base.listings[0],
      supplier: 'Proveedor',
      offer: { commission: 12 },
    };

    await expect(
      buildFeed({
        ...base,
        listings: [privateListing] as unknown as FeedSource['listings'],
      }),
    ).rejects.toMatchObject({ code: 'private_field', status: 500 });
  });

  it('rechaza precios nulos, no numéricos o no positivos', async () => {
    const base = source();

    for (const price_usd of [null, 0, -1, 'no-es-un-precio']) {
      await expect(
        buildFeed({
          ...base,
          listings: [listing({ price_usd })],
        }),
      ).rejects.toMatchObject({ code: 'price_invalid', status: 409 });
    }
  });

  it('rechaza slugs inválidos en publicaciones publicadas', async () => {
    const base = source();

    for (const slug of [null, '', 'Nevera Mabe', 'nevera--mabe']) {
      await expect(
        buildFeed({
          ...base,
          listings: [listing({ slug })],
        }),
      ).rejects.toMatchObject({ code: 'slug_invalid', status: 409 });
    }
  });

  it('rechaza códigos de referencia inválidos en publicaciones publicadas', async () => {
    const base = source();

    for (const reference_code of [null, '', 'NV-1', 'ABC-0001']) {
      await expect(
        buildFeed({
          ...base,
          listings: [listing({ reference_code })],
        }),
      ).rejects.toMatchObject({ code: 'reference_invalid', status: 409 });
    }
  });

  it('falla con 409 si una publicación apunta a una categoría inexistente', async () => {
    await expect(
      buildFeed(source({ listings: [listing({ category_id: 'cat-missing' })] })),
    ).rejects.toMatchObject({ code: 'category_missing', status: 409 });
  });

  it('falla con 409 si una publicación tiene seis imágenes', async () => {
    const images = Array.from({ length: 6 }, (_, index) => ({
      listing_id: 'listing-nevera',
      storage_path: `listing-nevera/${index}.webp`,
      alt_text: '',
      sort_order: index,
    }));

    await expect(
      buildFeed(source({ listings: [listing()], images })),
    ).rejects.toMatchObject({ code: 'too_many_images', status: 409 });
  });

  it('falla con 500 si no se puede firmar una foto', async () => {
    const signImage = vi.fn(async () => {
      throw new Error('sin firma');
    });

    await expect(buildFeed(source({ signImage }))).rejects.toMatchObject({
      code: 'image_sign_failed',
      status: 500,
    });
  });

  it('lanza FeedError con el código y el estado indicados', () => {
    const error = new FeedError('price_invalid', 409);

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('FeedError');
    expect(error.code).toBe('price_invalid');
    expect(error.status).toBe(409);
  });
});

describe('buildFeed home', () => {
  it('devuelve home vacío cuando no hay bloques', async () => {
    const feed = await buildFeed(source());

    expect(feed.home).toEqual({ blocks: [] });
  });

  it('construye una sección activa con los publicados en orden', async () => {
    const feed = await buildFeed(
      source({
        homeBlocks: [homeBlock()],
        homeBlockListings: [
          blockListing({ listing_id: 'listing-cafetera', sort_order: 1 }),
          blockListing({ listing_id: 'listing-nevera', sort_order: 0 }),
        ],
      }),
    );

    expect(feed.home.blocks).toEqual([
      {
        kind: 'section',
        title: 'Destacados',
        subtitle: 'Lo mejor de la tienda',
        listings: ['NV-0001', 'NV-0002'],
      },
    ]);
  });

  it('ordena bloques por sort_order y desempata por id', async () => {
    const feed = await buildFeed(
      source({
        homeBlocks: [
          homeBlock({ id: 'block-b', sort_order: 1, title: 'Bloque B' }),
          homeBlock({ id: 'block-z', sort_order: 0, title: 'Bloque Z' }),
          homeBlock({ id: 'block-a', sort_order: 0, title: 'Bloque A' }),
        ],
        homeBlockListings: [
          blockListing({ block_id: 'block-b' }),
          blockListing({ block_id: 'block-z', listing_id: 'listing-cafetera' }),
          blockListing({ block_id: 'block-a' }),
        ],
      }),
    );

    expect(feed.home.blocks.map((block) => (block.kind === 'section' ? block.title : block.brand)))
      .toEqual(['Bloque A', 'Bloque Z', 'Bloque B']);
  });

  it('excluye productos no publicados y omite secciones sin publicados', async () => {
    const base = source();
    const unpublished = listing({
      id: 'listing-despublicada',
      title: 'Despublicada',
      slug: 'despublicada',
      reference_code: 'NV-0003',
      status: 'unpublished',
      published_at: '2026-12-05T10:00:00.000Z',
    });

    const feed = await buildFeed(
      source({
        listings: [...base.listings, unpublished],
        homeBlocks: [
          homeBlock({ id: 'block-mixta', sort_order: 0 }),
          homeBlock({ id: 'block-vacia', sort_order: 1, title: 'Vacía' }),
        ],
        homeBlockListings: [
          blockListing({ block_id: 'block-mixta', listing_id: 'listing-nevera', sort_order: 0 }),
          blockListing({
            block_id: 'block-mixta',
            listing_id: 'listing-despublicada',
            sort_order: 1,
          }),
          blockListing({
            block_id: 'block-vacia',
            listing_id: 'listing-despublicada',
            sort_order: 0,
          }),
        ],
      }),
    );

    expect(feed.home.blocks).toEqual([
      {
        kind: 'section',
        title: 'Destacados',
        subtitle: 'Lo mejor de la tienda',
        listings: ['NV-0001'],
      },
    ]);
  });

  it('construye un banner activo con todos sus campos', async () => {
    const feed = await buildFeed(
      source({
        homeBlocks: [bannerBlock()],
      }),
    );

    expect(feed.home.blocks).toEqual([
      {
        kind: 'banner',
        brand: 'Mabe',
        headline: 'Hasta 30% en línea blanca',
        description: 'Oferta válida por tiempo limitado.',
        url: 'https://example.com/oferta',
        image_url: 'https://signed.example/owner/home-banners/oferta.webp?token=abc',
        image_alt: 'Banner de Mabe',
      },
    ]);
  });

  it('omite bloques inactivos sin validarlos', async () => {
    const feed = await buildFeed(
      source({
        homeBlocks: [
          homeBlock({ is_active: false }),
          bannerBlock({ is_active: false, affiliate_url: null, image_path: null }),
        ],
        homeBlockListings: [blockListing()],
      }),
    );

    expect(feed.home.blocks).toEqual([]);
  });

  it('no publica image_path ni commission_usd en el JSON', async () => {
    const feed = await buildFeed(
      source({
        homeBlocks: [bannerBlock()],
      }),
    );

    const serialized = JSON.stringify(feed);
    expect(serialized).not.toContain('image_path');
    expect(serialized).not.toContain('commission_usd');
  });

  it('rechaza URLs que no son https', async () => {
    for (const affiliate_url of ['http://example.com/oferta', 'no-es-una-url', null]) {
      await expect(
        buildFeed(source({ homeBlocks: [bannerBlock({ affiliate_url })] })),
      ).rejects.toMatchObject({ code: 'home_url_invalid', status: 409 });
    }
  });

  it('rechaza un banner activo sin imagen', async () => {
    await expect(
      buildFeed(source({ homeBlocks: [bannerBlock({ image_path: null })] })),
    ).rejects.toMatchObject({ code: 'home_image_missing', status: 409 });
  });

  it('falla con 500 si no se puede firmar la imagen del banner', async () => {
    const signImage = vi.fn(async (path: string) => {
      if (path.includes('home-banners')) {
        throw new Error('sin firma');
      }
      return `https://signed.example/${path}`;
    });

    await expect(
      buildFeed(source({ homeBlocks: [bannerBlock()], signImage })),
    ).rejects.toMatchObject({ code: 'image_sign_failed', status: 500 });
  });

  it('rechaza más de 40 bloques activos', async () => {
    const homeBlocks = Array.from({ length: 41 }, (_, index) =>
      homeBlock({ id: `block-${index}`, sort_order: index }),
    );

    await expect(buildFeed(source({ homeBlocks }))).rejects.toMatchObject({
      code: 'too_many_blocks',
      status: 409,
    });
  });

  it('rechaza bloques activos con forma inválida', async () => {
    await expect(
      buildFeed(source({ homeBlocks: [homeBlock({ title: '   ' })] })),
    ).rejects.toMatchObject({ code: 'home_block_invalid', status: 409 });

    await expect(
      buildFeed(source({ homeBlocks: [bannerBlock({ brand: null })] })),
    ).rejects.toMatchObject({ code: 'home_block_invalid', status: 409 });

    await expect(
      buildFeed(source({ homeBlocks: [bannerBlock({ headline: '' })] })),
    ).rejects.toMatchObject({ code: 'home_block_invalid', status: 409 });
  });

  it('rechaza commission_usd en el origen', async () => {
    const base = source();

    await expect(
      buildFeed({
        ...base,
        homeBlocks: [
          { ...bannerBlock(), commission_usd: 25 },
        ] as unknown as FeedSource['homeBlocks'],
      }),
    ).rejects.toMatchObject({ code: 'private_field', status: 500 });
  });
});

describe('safeEqual', () => {
  it('acepta claves iguales', async () => {
    await expect(safeEqual('clave-secreta', 'clave-secreta')).resolves.toBe(true);
  });

  it('rechaza claves distintas de la misma longitud', async () => {
    await expect(safeEqual('clave-secreta', 'clave-secretb')).resolves.toBe(false);
  });

  it('rechaza claves de longitud distinta', async () => {
    await expect(safeEqual('clave', 'clave-secreta')).resolves.toBe(false);
  });

  it('rechaza una clave vacía contra una no vacía', async () => {
    await expect(safeEqual('', 'clave-secreta')).resolves.toBe(false);
  });

  it('acepta dos claves vacías', async () => {
    await expect(safeEqual('', '')).resolves.toBe(true);
  });
});
