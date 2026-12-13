import type { SiteFeed, SiteHomeBanner, SiteListing } from './types.ts';

export interface ResolvedHomeSection {
  readonly kind: 'section';
  readonly title: string;
  readonly subtitle: string;
  readonly listings: readonly SiteListing[];
}

export type ResolvedHomeBanner = SiteHomeBanner;

export type ResolvedHomeBlock = ResolvedHomeSection | ResolvedHomeBanner;

/**
 * Resuelve las referencias de cada sección contra el catálogo publicado.
 * Un código desconocido se descarta; una sección sin productos se omite.
 */
export function resolveHomeBlocks(feed: SiteFeed): readonly ResolvedHomeBlock[] {
  const byReference = new Map(
    feed.listings.map((listing) => [listing.reference_code, listing] as const),
  );
  const resolved: ResolvedHomeBlock[] = [];

  for (const block of feed.home.blocks) {
    if (block.kind === 'banner') {
      resolved.push(block);
      continue;
    }

    const listings: SiteListing[] = [];
    for (const reference of block.listings) {
      const listing = byReference.get(reference);
      if (listing) {
        listings.push(listing);
      }
    }

    if (listings.length > 0) {
      resolved.push({
        kind: 'section',
        title: block.title,
        subtitle: block.subtitle,
        listings,
      });
    }
  }

  return resolved;
}
