import type { APIRoute } from 'astro';

const FALLBACK_SITE = 'https://nexventamarketplace.danyswebdeve.workers.dev';

export const GET: APIRoute = ({ site }) => {
  const base = site ?? new URL(FALLBACK_SITE);
  const sitemap = new URL('/sitemap.xml', base).href;
  const body = `User-agent: *\nAllow: /\n\nSitemap: ${sitemap}\n`;

  return new Response(body, {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
};
