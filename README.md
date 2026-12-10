# NexVenta Marketplace

Storefront público de NexVenta: catálogo estático construido con Astro y alimentado por el feed de Supabase. La compra se coordina por WhatsApp; el backoffice vive en un repositorio aparte.

## Estructura

- `src/` — páginas, componentes, layouts, estilos y lógica pura del storefront.
- `public/` — assets estáticos. `public/media/` y `public/search-index.json` se generan en cada build.
- `fixtures/` — feeds de prueba para builds locales y E2E.
- `scripts/` — preparación del feed, verificación del build y assets de marca.
- `supabase/` — migraciones, pruebas RLS y Edge Functions (`marketplace-feed`, `marketplace-rebuild`).
- `e2e/` — pruebas Playwright del storefront público.

## Requisitos

- Node.js >= 24
- npm 11

## Comandos

```powershell
npm install          # instala dependencias
npm run dev          # servidor local con el feed de prueba
npm test             # tests unitarios del storefront
npm run check        # astro check con el feed de prueba
npm run build:fixture # build estático con el feed de prueba
npm run preview      # sirve dist/ localmente
npm run verify:build # comprueba que dist/ no filtre claves privadas
npm run e2e:marketplace # E2E públicos y AXE
npm run test:functions  # tests de las Edge Functions
npm run typecheck:functions # typecheck de las Edge Functions
```

## Variables de entorno

Copia `.env.example` a `.env` para desarrollo local. Los archivos `.env.*` están ignorados por Git.

- `PUBLIC_SITE_URL` — URL pública usada en canonical, Open Graph y sitemap. Por defecto `https://nexventamarketplace.danyswebdeve.workers.dev`.
- `MARKETPLACE_FEED_URL` — URL de `marketplace-feed`. Solo se usa durante el build.
- `MARKETPLACE_BUILD_KEY` — clave de build que autoriza el feed. Solo se usa durante el build; nunca llega al navegador.

Las Edge Functions usan secretos configurados en Supabase (`MARKETPLACE_OWNER_ID`, `MARKETPLACE_BUILD_KEY`, `BACKOFFICE_ORIGINS` y `CLOUDFLARE_DEPLOY_HOOK_URL`). No se guardan en el repositorio.

## Despliegue en Cloudflare Workers

El storefront se publica como Worker con assets estáticos. `wrangler.jsonc` sube `dist/`, sirve `404.html` para rutas desconocidas y aplica `public/_headers` (CSP y cabeceras de seguridad).

- Worker: `nexventamarketplace`, conectado por Workers Builds a `danysDeveloper/NexVentaMarketplace`, rama `main`.
- Build command: `npm run build` (Workers Builds instala dependencias antes).
- Deploy command: `npx wrangler deploy`.
- Build variables: `MARKETPLACE_FEED_URL`, `MARKETPLACE_BUILD_KEY` (secreta) y `PUBLIC_SITE_URL`.
- URL: `https://nexventamarketplace.danyswebdeve.workers.dev`.
- El deploy hook de producción lo dispara `marketplace-rebuild`; su URL vive solo en `.secrets/deploy.env` y en los secretos de Supabase.

Despliegue manual autorizado:

```powershell
npm run build
npx wrangler deploy
```

`wrangler` lee `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID` del entorno; no se guardan en el repositorio.

## Seguridad

- No se commitean secretos ni archivos `.env.*`.
- `verify:build` falla si `dist/` contiene claves privadas o referencias a Supabase.
- El feed público solo expone publicaciones con `status = 'published'`.
