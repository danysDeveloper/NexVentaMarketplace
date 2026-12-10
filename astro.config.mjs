import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  site: process.env.PUBLIC_SITE_URL ?? 'https://nexventamarketplace.danyswebdeve.workers.dev',
  build: { format: 'file' },
  trailingSlash: 'never',
  vite: {
    server: {
      fs: {
        allow: ['..'],
      },
    },
  },
});
