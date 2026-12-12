/** Contrato exacto del feed público que produce `marketplace-feed`. */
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

export interface FeedSite {
  readonly store_name: string;
  readonly hero_title: string;
  readonly hero_subtitle: string;
  readonly seo_title: string;
  readonly seo_description: string;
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

export interface FeedHomeSection {
  readonly kind: 'section';
  readonly title: string;
  readonly subtitle: string;
  readonly listings: readonly string[];
}

export interface FeedHomeBanner {
  readonly kind: 'banner';
  readonly brand: string;
  readonly headline: string;
  readonly description: string;
  readonly url: string;
  readonly image_url: string;
  readonly image_alt: string;
}

export type FeedHomeBlock = FeedHomeSection | FeedHomeBanner;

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

/** Imagen ya descargada y medida por el build. */
export interface SiteImage {
  readonly local_path: string;
  readonly alt: string;
  readonly sort_order: number;
  readonly width: number;
  readonly height: number;
}

/** Publicación que consume el sitio estático. */
export interface SiteListing {
  readonly title: string;
  readonly slug: string;
  readonly reference_code: string;
  readonly description: string;
  readonly price_usd: number;
  readonly category_slug: string;
  readonly category_name: string;
  readonly published_at: string;
  readonly updated_at: string;
  readonly images: readonly SiteImage[];
}

export interface SiteBannerImage {
  readonly local_path: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
}

export interface SiteHomeSection {
  readonly kind: 'section';
  readonly title: string;
  readonly subtitle: string;
  readonly listings: readonly string[];
}

export interface SiteHomeBanner {
  readonly kind: 'banner';
  readonly brand: string;
  readonly headline: string;
  readonly description: string;
  readonly url: string;
  readonly image: SiteBannerImage;
  readonly qr_path: string;
}

export type SiteHomeBlock = SiteHomeSection | SiteHomeBanner;

export interface SiteHome {
  readonly blocks: readonly SiteHomeBlock[];
}

/** Feed local escrito en `src/data/feed.json`, sin URLs firmadas. */
export interface SiteFeed {
  readonly generated_at: string;
  readonly whatsapp: string | null;
  readonly site: FeedSite;
  readonly categories: readonly FeedCategory[];
  readonly listings: readonly SiteListing[];
  readonly home: SiteHome;
}

/** Entrada mínima del índice de búsqueda client-side. */
export interface SearchIndexEntry {
  readonly title: string;
  readonly reference_code: string;
  readonly category_slug: string;
  readonly category_name: string;
  readonly path: string;
  readonly price_usd: number;
  readonly image: string;
  readonly width: number;
  readonly height: number;
  readonly alt: string;
}
