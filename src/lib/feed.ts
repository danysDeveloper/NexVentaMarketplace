import type {
  FeedCategory,
  FeedImage,
  FeedListing,
  FeedSite,
  PublicFeed,
} from './types.ts';

const MAX_IMAGES = 5;
const MAX_TITLE_LENGTH = 120;
const MAX_DESCRIPTION_LENGTH = 2000;
const MAX_CATEGORY_NAME_LENGTH = 60;
const MAX_ALT_LENGTH = 200;
const MAX_STORE_NAME_LENGTH = 80;
const MAX_HERO_TITLE_LENGTH = 120;
const MAX_HERO_SUBTITLE_LENGTH = 200;
const MAX_SEO_TITLE_LENGTH = 80;
const MAX_SEO_DESCRIPTION_LENGTH = 200;
const WHATSAPP_PATTERN = /^\d{8,15}$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REFERENCE_PATTERN = /^NV-\d{4,9}$/i;

const PRIVATE_KEYS = new Set([
  'user_id',
  'supplier',
  'supplier_id',
  'suppliers',
  'offer',
  'offers',
  'commission',
  'commission_usd',
  'commission_amount',
  'price_amount',
  'currency',
  'rate_used',
  'owner_id',
  'email',
]);

export class FeedValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FeedValidationError';
  }
}

/**
 * Recorre todo el feed y rechaza claves que solo pertenecen al dominio privado.
 * La clave `offers` se permite en JSON-LD, pero nunca en el feed de datos.
 */
export function assertNoPrivateKeys(value: unknown): void {
  walk(value, '');
}

/**
 * Valida el contrato público y devuelve una copia con solo los campos permitidos.
 * Las imágenes conservan su URL firmada; `prepare-feed` las sustituye por rutas locales.
 */
export function parseFeed(value: unknown): PublicFeed {
  assertNoPrivateKeys(value);

  if (!isRecord(value)) {
    throw new FeedValidationError('El feed debe ser un objeto.');
  }

  const generated_at = requireDate(value['generated_at'], 'generated_at');
  const whatsapp = parseWhatsapp(value['whatsapp']);
  const site = parseSite(value['site']);
  const categories = parseCategories(value['categories']);
  const listings = parseListings(value['listings'], categories);

  if (listings.length > 0 && whatsapp === null) {
    throw new FeedValidationError('whatsapp es obligatorio cuando hay publicaciones.');
  }

  return { generated_at, whatsapp, site, categories, listings };
}

function walk(value: unknown, path: string): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => walk(item, `${path}[${index}]`));
    return;
  }

  if (!isRecord(value)) {
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    if (PRIVATE_KEYS.has(key.toLowerCase())) {
      throw new FeedValidationError(
        `El feed contiene la clave privada "${key}" en ${path || 'la raíz'}.`,
      );
    }
    walk(child, path ? `${path}.${key}` : key);
  }
}

function parseWhatsapp(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value !== 'string' || !WHATSAPP_PATTERN.test(value)) {
    throw new FeedValidationError('whatsapp debe tener entre 8 y 15 dígitos.');
  }

  return value;
}

function parseSite(value: unknown): FeedSite {
  if (!isRecord(value)) {
    throw new FeedValidationError('site debe ser un objeto.');
  }

  return {
    store_name: requireNonEmptyString(
      value['store_name'],
      'site.store_name',
      MAX_STORE_NAME_LENGTH,
    ),
    hero_title: requireNonEmptyString(
      value['hero_title'],
      'site.hero_title',
      MAX_HERO_TITLE_LENGTH,
    ),
    hero_subtitle: requireNonEmptyString(
      value['hero_subtitle'],
      'site.hero_subtitle',
      MAX_HERO_SUBTITLE_LENGTH,
    ),
    seo_title: requireNonEmptyString(
      value['seo_title'],
      'site.seo_title',
      MAX_SEO_TITLE_LENGTH,
    ),
    seo_description: requireNonEmptyString(
      value['seo_description'],
      'site.seo_description',
      MAX_SEO_DESCRIPTION_LENGTH,
    ),
  };
}

function parseCategories(value: unknown): readonly FeedCategory[] {
  if (!Array.isArray(value)) {
    throw new FeedValidationError('categories debe ser un arreglo.');
  }

  const seen = new Set<string>();
  return value.map((item, index) => {
    const path = `categories[${index}]`;
    if (!isRecord(item)) {
      throw new FeedValidationError(`${path} debe ser un objeto.`);
    }

    const slug = requireSlug(item['slug'], `${path}.slug`);
    if (seen.has(slug)) {
      throw new FeedValidationError(`El slug de categoría "${slug}" está duplicado.`);
    }
    seen.add(slug);

    const count = requireInteger(item['count'], `${path}.count`);
    if (count < 0) {
      throw new FeedValidationError(`${path}.count no puede ser negativo.`);
    }

    return {
      slug,
      name: requireNonEmptyString(item['name'], `${path}.name`, MAX_CATEGORY_NAME_LENGTH),
      sort_order: requireInteger(item['sort_order'], `${path}.sort_order`),
      count,
    };
  });
}

function parseListings(
  value: unknown,
  categories: readonly FeedCategory[],
): readonly FeedListing[] {
  if (!Array.isArray(value)) {
    throw new FeedValidationError('listings debe ser un arreglo.');
  }

  const categoryBySlug = new Map(categories.map((category) => [category.slug, category]));
  const seenSlugs = new Set<string>();
  const seenCodes = new Set<string>();

  return value.map((item, index) => {
    const path = `listings[${index}]`;
    if (!isRecord(item)) {
      throw new FeedValidationError(`${path} debe ser un objeto.`);
    }

    const slug = requireSlug(item['slug'], `${path}.slug`);
    if (seenSlugs.has(slug)) {
      throw new FeedValidationError(`El slug de publicación "${slug}" está duplicado.`);
    }
    seenSlugs.add(slug);

    const reference_code = requireReferenceCode(item['reference_code'], `${path}.reference_code`);
    const codeKey = reference_code.toUpperCase();
    if (seenCodes.has(codeKey)) {
      throw new FeedValidationError(
        `El reference_code "${reference_code}" está duplicado.`,
      );
    }
    seenCodes.add(codeKey);

    const category_slug = requireSlug(item['category_slug'], `${path}.category_slug`);
    const category = categoryBySlug.get(category_slug);
    if (!category) {
      throw new FeedValidationError(
        `${path}.category_slug "${category_slug}" no existe en categories.`,
      );
    }

    const category_name = requireNonEmptyString(
      item['category_name'],
      `${path}.category_name`,
      MAX_CATEGORY_NAME_LENGTH,
    );
    if (category_name !== category.name) {
      throw new FeedValidationError(
        `${path}.category_name no coincide con la categoría "${category_slug}".`,
      );
    }

    return {
      title: requireNonEmptyString(item['title'], `${path}.title`, MAX_TITLE_LENGTH),
      slug,
      reference_code,
      description: requireString(
        item['description'],
        `${path}.description`,
        MAX_DESCRIPTION_LENGTH,
      ),
      price_usd: requirePrice(item['price_usd'], `${path}.price_usd`),
      category_slug,
      category_name,
      published_at: requireDate(item['published_at'], `${path}.published_at`),
      updated_at: requireDate(item['updated_at'], `${path}.updated_at`),
      images: parseImages(item['images'], `${path}.images`),
    };
  });
}

function parseImages(value: unknown, path: string): readonly FeedImage[] {
  if (!Array.isArray(value)) {
    throw new FeedValidationError(`${path} debe ser un arreglo.`);
  }

  if (value.length > MAX_IMAGES) {
    throw new FeedValidationError(`${path} no puede tener más de ${MAX_IMAGES} imágenes.`);
  }

  return value.map((item, index) => {
    const itemPath = `${path}[${index}]`;
    if (!isRecord(item)) {
      throw new FeedValidationError(`${itemPath} debe ser un objeto.`);
    }

    return {
      url: requireImageUrl(item['url'], `${itemPath}.url`),
      alt: requireString(item['alt'], `${itemPath}.alt`, MAX_ALT_LENGTH),
      sort_order: requireInteger(item['sort_order'], `${itemPath}.sort_order`),
    };
  });
}

function requireImageUrl(value: unknown, path: string): string {
  const raw = requireNonEmptyString(value, path);
  if (raw.startsWith('data:image/')) {
    return raw;
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new FeedValidationError(`${path} no es una URL válida.`);
  }

  if (parsed.protocol !== 'https:') {
    throw new FeedValidationError(`${path} debe usar https o una data URL de imagen.`);
  }

  return raw;
}

function requirePrice(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new FeedValidationError(`${path} debe ser un número mayor que cero.`);
  }

  const rounded = Math.round(value * 100) / 100;
  if (rounded <= 0) {
    throw new FeedValidationError(`${path} debe ser un número mayor que cero.`);
  }

  return rounded;
}

function requireDate(value: unknown, path: string): string {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
    throw new FeedValidationError(`${path} debe ser una fecha válida.`);
  }

  return value;
}

function requireReferenceCode(value: unknown, path: string): string {
  if (typeof value !== 'string' || !REFERENCE_PATTERN.test(value)) {
    throw new FeedValidationError(`${path} debe tener el formato NV-0000.`);
  }

  return value;
}

function requireSlug(value: unknown, path: string): string {
  if (typeof value !== 'string' || !SLUG_PATTERN.test(value)) {
    throw new FeedValidationError(`${path} debe ser un slug en minúsculas.`);
  }

  return value;
}

function requireString(value: unknown, path: string, maxLength?: number): string {
  if (typeof value !== 'string') {
    throw new FeedValidationError(`${path} debe ser un texto.`);
  }

  if (maxLength !== undefined && value.length > maxLength) {
    throw new FeedValidationError(`${path} no puede superar los ${maxLength} caracteres.`);
  }

  return value;
}

function requireNonEmptyString(
  value: unknown,
  path: string,
  maxLength?: number,
): string {
  const raw = requireString(value, path);
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new FeedValidationError(`${path} no puede estar vacío.`);
  }

  if (maxLength !== undefined && trimmed.length > maxLength) {
    throw new FeedValidationError(`${path} no puede superar los ${maxLength} caracteres.`);
  }

  return trimmed;
}

function requireInteger(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new FeedValidationError(`${path} debe ser un entero.`);
  }

  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
