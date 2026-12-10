import type { APIRoute } from 'astro';

import { categoryPath, publicPath } from '../lib/paths';
import { categories, listings } from '../lib/site';

const FALLBACK_SITE = 'https://nexventamarketplace.danyswebdeve.workers.dev';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const GET: APIRoute = ({ site }) => {
  const base = site ?? new URL(FALLBACK_SITE);
  const paths = [
    '/',
    '/productos',
    ...categories.map((category) => categoryPath(category.slug)),
    ...listings.map((listing) => publicPath(listing.slug, listing.reference_code)),
  ];

  const urls = paths
    .map((path) => `  <url><loc>${escapeXml(new URL(path, base).href)}</loc></url>`)
    .join('\n');

  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    `${urls}\n` +
    '</urlset>\n';

  return new Response(xml, {
    headers: { 'content-type': 'application/xml; charset=utf-8' },
  });
};
