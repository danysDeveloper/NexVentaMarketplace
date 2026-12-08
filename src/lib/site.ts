import type { FeedCategory, SiteFeed, SiteListing } from './types.ts';

// `prepare-feed` valida y escribe este archivo antes de cada build.
import rawFeed from '../data/feed.json';

export const feed = rawFeed as SiteFeed;

export const site = feed.site;

export const categories: readonly FeedCategory[] = [...feed.categories].sort(
  (left, right) => left.sort_order - right.sort_order,
);

export const listings: readonly SiteListing[] = [...feed.listings].sort(
  (left, right) => Date.parse(right.published_at) - Date.parse(left.published_at),
);

export function categoryBySlug(slug: string): FeedCategory | undefined {
  return categories.find((category) => category.slug === slug);
}

export function listingsByCategory(slug: string): readonly SiteListing[] {
  return listings.filter((listing) => listing.category_slug === slug);
}

export function latestListings(limit: number): readonly SiteListing[] {
  return listings.slice(0, Math.max(0, limit));
}

export function productCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'producto' : 'productos'}`;
}
