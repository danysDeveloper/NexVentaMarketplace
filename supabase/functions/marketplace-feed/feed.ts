export interface FeedSettingsRow {
  readonly store_name: string;
  readonly whatsapp_number: string | null;
  readonly hero_title: string;
  readonly hero_subtitle: string;
  readonly seo_title: string;
  readonly seo_description: string;
}

export interface FeedCategoryRow {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly sort_order: number;
}

export interface FeedListingRow {
  readonly id: string;
  readonly title: string;
  readonly slug: string | null;
  readonly reference_code: string | null;
  readonly description: string;
  readonly price_usd: string | number | null;
  readonly category_id: string;
  readonly status: 'draft' | 'published' | 'unpublished';
  readonly published_at: string | null;
  readonly updated_at: string;
}

export interface FeedImageRow {
  readonly listing_id: string;
  readonly storage_path: string;
  readonly alt_text: string;
  readonly sort_order: number;
}

export interface FeedHomeBlockRow {
  readonly id: string;
  readonly kind: 'section' | 'banner';
  readonly sort_order: number;
  readonly is_active: boolean;
  readonly title: string | null;
  readonly subtitle: string;
  readonly brand: string | null;
  readonly headline: string | null;
  readonly description: string;
  readonly affiliate_url: string | null;
  readonly image_path: string | null;
  readonly image_alt: string;
}

export interface FeedHomeBlockListingRow {
  readonly block_id: string;
  readonly listing_id: string;
  readonly sort_order: number;
}

export interface FeedSource {
  readonly settings: FeedSettingsRow | null;
  readonly categories: readonly FeedCategoryRow[];
  readonly listings: readonly FeedListingRow[];
  readonly images: readonly FeedImageRow[];
  readonly homeBlocks: readonly FeedHomeBlockRow[];
  readonly homeBlockListings: readonly FeedHomeBlockListingRow[];
  signImage(path: string): Promise<string>;
}

export interface FeedSite {
  readonly store_name: string;
  readonly hero_title: string;
  readonly hero_subtitle: string;
  readonly seo_title: string;
  readonly seo_description: string;
}

export interface FeedCategory {
  readonly slug: string;
  readonly name: string;
  readonly sort_order: number;
  readonly count: number;
}

export interface FeedImage {
  readonly url: string;
  readonly alt: string;
  readonly sort_order: number;
}

export interface FeedListing {
  readonly title: string;
  readonly slug: string;
  readonly reference_code: string;
  readonly description: string;
  readonly price_usd: number;
  readonly category_slug: string;
  readonly category_name: string;
  readonly published_at: string;
  readonly updated_at: string;
  readonly images: readonly FeedImage[];
}

export type FeedHomeBlock =
  | {
      readonly kind: 'section';
      readonly title: string;
      readonly subtitle: string;
      readonly listings: readonly string[];
    }
  | {
      readonly kind: 'banner';
      readonly brand: string;
      readonly headline: string;
      readonly description: string;
      readonly url: string;
      readonly image_url: string;
      readonly image_alt: string;
    };

export interface FeedHome {
  readonly blocks: readonly FeedHomeBlock[];
}

export interface PublicFeed {
  readonly generated_at: string;
  readonly whatsapp: string | null;
  readonly site: FeedSite;
  readonly categories: readonly FeedCategory[];
  readonly listings: readonly FeedListing[];
  readonly home: FeedHome;
}

export class FeedError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status: number) {
    super(code);
    this.name = 'FeedError';
    this.code = code;
    this.status = status;
  }
}

type PublishedListingRow = FeedListingRow & {
  readonly slug: string;
  readonly reference_code: string;
  readonly published_at: string;
};

const MAX_IMAGES = 5;
const MAX_HOME_BLOCKS = 40;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REFERENCE_PATTERN = /^NV-[0-9]{4,}$/;

const SITE_DEFAULTS: FeedSite = {
  store_name: 'NexVenta',
  hero_title: 'Electrodomésticos y hogar, directo por WhatsApp.',
  hero_subtitle: 'Un catálogo ordenado, con precios en USD y compra directa por WhatsApp.',
  seo_title: 'Electrodomésticos y hogar, directo por WhatsApp',
  seo_description:
    'Compra electrodomésticos y artículos para el hogar en NexVenta. Precios en USD y compra coordinada por WhatsApp.',
};

/**
 * Claves que nunca deben llegar al feed público. Se revisan antes de
 * construir la salida para detectar un `select` demasiado amplio en el
 * handler en lugar de filtrarlas silenciosamente.
 */
const PRIVATE_KEYS = new Set([
  'user_id',
  'owner_id',
  'email',
  'supplier',
  'supplier_id',
  'offer',
  'offers',
  'commission',
  'commission_usd',
  'cost',
  'cost_usd',
  'margin',
  'profit',
  'password',
  'token',
  'secret',
  'api_key',
]);

export function assertNoPrivateKeys(value: unknown): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      assertNoPrivateKeys(item);
    }
    return;
  }

  if (value === null || typeof value !== 'object') {
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    if (PRIVATE_KEYS.has(key)) {
      throw new FeedError('private_field', 500);
    }
    assertNoPrivateKeys(child);
  }
}

/**
 * Construye el feed público. `source.listings` puede incluir borradores y
 * despublicados; aquí se filtra por `status` y se validan los campos que
 * el contrato público exige.
 */
export async function buildFeed(source: FeedSource): Promise<PublicFeed> {
  assertNoPrivateKeys(source);

  const whatsapp = normalizeWhatsapp(source.settings?.whatsapp_number ?? null);
  const published = source.listings
    .filter((listing) => listing.status === 'published')
    .map((listing) => {
      assertPublishedListing(listing);
      return listing;
    })
    .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at));

  if (published.length > 0 && !whatsapp) {
    throw new FeedError('whatsapp_missing', 409);
  }

  const categoriesById = new Map(source.categories.map((category) => [category.id, category]));
  const publishedIds = new Set(published.map((listing) => listing.id));

  const imagesByListing = new Map<string, FeedImageRow[]>();
  for (const image of source.images) {
    if (!publishedIds.has(image.listing_id)) {
      continue;
    }
    const current = imagesByListing.get(image.listing_id) ?? [];
    current.push(image);
    imagesByListing.set(image.listing_id, current);
  }

  const counts = new Map<string, number>();
  for (const listing of published) {
    counts.set(listing.category_id, (counts.get(listing.category_id) ?? 0) + 1);
  }

  const categories = [...source.categories]
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, 'es'))
    .map((category) => ({
      slug: category.slug,
      name: category.name,
      sort_order: category.sort_order,
      count: counts.get(category.id) ?? 0,
    }));

  const listings: FeedListing[] = [];
  for (const listing of published) {
    const category = categoriesById.get(listing.category_id);
    if (!category) {
      throw new FeedError('category_missing', 409);
    }

    const rawImages = imagesByListing.get(listing.id) ?? [];
    if (rawImages.length > MAX_IMAGES) {
      throw new FeedError('too_many_images', 409);
    }

    const sortedImages = [...rawImages].sort((a, b) => a.sort_order - b.sort_order);
    const images: FeedImage[] = [];
    for (const image of sortedImages) {
      let url: string;
      try {
        url = await source.signImage(image.storage_path);
      } catch {
        throw new FeedError('image_sign_failed', 500);
      }
      images.push({ url, alt: image.alt_text, sort_order: image.sort_order });
    }

    listings.push({
      title: listing.title,
      slug: listing.slug,
      reference_code: listing.reference_code,
      description: listing.description,
      price_usd: priceOf(listing.price_usd),
      category_slug: category.slug,
      category_name: category.name,
      published_at: listing.published_at,
      updated_at: listing.updated_at,
      images,
    });
  }

  const home = await buildHome(source, published);

  return {
    generated_at: new Date().toISOString(),
    whatsapp,
    site: siteFrom(source.settings),
    categories,
    listings,
    home,
  };
}

/**
 * Construye la portada editorial. Solo se publican bloques activos; las
 * secciones se resuelven contra las publicaciones publicadas y los banners
 * firman su imagen con la misma función que las fotos de producto.
 */
async function buildHome(
  source: FeedSource,
  published: readonly PublishedListingRow[],
): Promise<FeedHome> {
  const activeBlocks = source.homeBlocks
    .filter((block) => block.is_active)
    .sort(compareBlockOrder);

  if (activeBlocks.length > MAX_HOME_BLOCKS) {
    throw new FeedError('too_many_blocks', 409);
  }

  const referenceByListingId = new Map(
    published.map((listing) => [listing.id, listing.reference_code]),
  );

  const listingsByBlockId = new Map<string, FeedHomeBlockListingRow[]>();
  for (const row of source.homeBlockListings) {
    const current = listingsByBlockId.get(row.block_id) ?? [];
    current.push(row);
    listingsByBlockId.set(row.block_id, current);
  }

  const blocks: FeedHomeBlock[] = [];
  for (const block of activeBlocks) {
    if (block.kind === 'banner') {
      blocks.push(await bannerFrom(block, source.signImage));
      continue;
    }

    if (block.kind !== 'section') {
      throw new FeedError('home_block_invalid', 409);
    }

    const title = typeof block.title === 'string' ? block.title.trim() : '';
    if (title === '') {
      throw new FeedError('home_block_invalid', 409);
    }

    const rows = [...(listingsByBlockId.get(block.id) ?? [])].sort(
      (a, b) => a.sort_order - b.sort_order,
    );
    const listingCodes: string[] = [];
    for (const row of rows) {
      const referenceCode = referenceByListingId.get(row.listing_id);
      if (referenceCode) {
        listingCodes.push(referenceCode);
      }
    }

    if (listingCodes.length === 0) {
      continue;
    }

    blocks.push({
      kind: 'section',
      title,
      subtitle: block.subtitle,
      listings: listingCodes,
    });
  }

  return { blocks };
}

async function bannerFrom(
  block: FeedHomeBlockRow,
  signImage: (path: string) => Promise<string>,
): Promise<FeedHomeBlock> {
  const brand = typeof block.brand === 'string' ? block.brand.trim() : '';
  const headline = typeof block.headline === 'string' ? block.headline.trim() : '';
  if (brand === '' || headline === '') {
    throw new FeedError('home_block_invalid', 409);
  }

  const url = httpsUrl(block.affiliate_url);

  if (typeof block.image_path !== 'string' || block.image_path.trim() === '') {
    throw new FeedError('home_image_missing', 409);
  }

  let imageUrl: string;
  try {
    imageUrl = await signImage(block.image_path);
  } catch {
    throw new FeedError('image_sign_failed', 500);
  }

  return {
    kind: 'banner',
    brand,
    headline,
    description: block.description,
    url,
    image_url: imageUrl,
    image_alt: block.image_alt,
  };
}

function compareBlockOrder(a: FeedHomeBlockRow, b: FeedHomeBlockRow): number {
  const bySortOrder = a.sort_order - b.sort_order;
  if (bySortOrder !== 0) {
    return bySortOrder;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function httpsUrl(raw: string | null): string {
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw new FeedError('home_url_invalid', 409);
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new FeedError('home_url_invalid', 409);
  }

  if (parsed.protocol !== 'https:') {
    throw new FeedError('home_url_invalid', 409);
  }

  return raw;
}

function assertPublishedListing(
  listing: FeedListingRow,
): asserts listing is PublishedListingRow {
  if (typeof listing.slug !== 'string' || !SLUG_PATTERN.test(listing.slug)) {
    throw new FeedError('slug_invalid', 409);
  }

  if (
    typeof listing.reference_code !== 'string' ||
    !REFERENCE_PATTERN.test(listing.reference_code)
  ) {
    throw new FeedError('reference_invalid', 409);
  }

  if (
    typeof listing.published_at !== 'string' ||
    Number.isNaN(Date.parse(listing.published_at))
  ) {
    throw new FeedError('published_at_missing', 409);
  }

  priceOf(listing.price_usd);
}

function priceOf(raw: string | number | null): number {
  const value =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && raw.trim() !== ''
        ? Number(raw)
        : Number.NaN;

  if (!Number.isFinite(value) || value <= 0) {
    throw new FeedError('price_invalid', 409);
  }

  return Math.round(value * 100) / 100;
}

function normalizeWhatsapp(value: string | null): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function siteFrom(settings: FeedSettingsRow | null): FeedSite {
  return {
    store_name: settings?.store_name || SITE_DEFAULTS.store_name,
    hero_title: settings?.hero_title || SITE_DEFAULTS.hero_title,
    hero_subtitle: settings?.hero_subtitle || SITE_DEFAULTS.hero_subtitle,
    seo_title: settings?.seo_title || SITE_DEFAULTS.seo_title,
    seo_description: settings?.seo_description || SITE_DEFAULTS.seo_description,
  };
}

/**
 * Compara dos claves en tiempo constante. Primero se hashean ambas para
 * que la longitud original no altere el recorrido de la comparación.
 */
export async function safeEqual(actual: string, expected: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [leftDigest, rightDigest] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(actual)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ]);
  const left = new Uint8Array(leftDigest);
  const right = new Uint8Array(rightDigest);

  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}
