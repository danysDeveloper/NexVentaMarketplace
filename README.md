# NexVenta Marketplace

Storefront público de NexVenta: catálogo estático construido con Astro y alimentado por el feed de Supabase. La compra se coordina por WhatsApp; el backoffice vive en un repositorio aparte.

La operación completa (admin, migraciones, RLS, funciones, despliegue, rollback y limpieza de imágenes) está documentada en [docs/OPERATIONS.md](docs/OPERATIONS.md).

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

## Migraciones, RLS y Edge Functions

La migración base es `supabase/migrations/0001_marketplace.sql` (idempotente) y crea las tablas `marketplace_*`, los triggers, las RPCs, las políticas RLS y el bucket privado `marketplace-images`.

```powershell
npx supabase link --project-ref $env:SUPABASE_PROJECT_REF --password $env:SUPABASE_DB_PASSWORD
npx supabase db push
npx supabase db lint --linked
```

El test de aislamiento RLS se ejecuta con la Management API y debe devolver `marketplace RLS OK`:

```powershell
$mgmt = @{ Authorization = "Bearer $env:SUPABASE_ACCESS_TOKEN"; 'Content-Type' = 'application/json' }
$sql = Get-Content 'supabase/tests/marketplace_rls.sql' -Raw
Invoke-RestMethod -Method Post `
  -Uri "https://api.supabase.com/v1/projects/$env:SUPABASE_PROJECT_REF/database/query" `
  -Headers $mgmt -Body (@{ query = $sql } | ConvertTo-Json -Depth 3)
```

Despliegue de funciones (los secretos viven en `supabase/.env.functions`, ignorado):

```powershell
npx supabase secrets set --project-ref $env:SUPABASE_PROJECT_REF --env-file supabase/.env.functions
npx supabase functions deploy marketplace-feed --project-ref $env:SUPABASE_PROJECT_REF --no-verify-jwt
npx supabase functions deploy marketplace-rebuild --project-ref $env:SUPABASE_PROJECT_REF
```

`marketplace-feed` exige `x-marketplace-build-key`; `marketplace-rebuild` exige JWT, comprueba que el usuario es el owner y limita a una solicitud cada 60 segundos. El detalle y la verificación están en [docs/OPERATIONS.md](docs/OPERATIONS.md).

## Rollback

- **Código:** `git revert <commit>` en el repo afectado y push autorizado; Workers Builds reconstruye `main`.
- **Cloudflare Workers:** revierte al despliegue anterior desde **Deployments** del Worker o con `npx wrangler rollback`. Si un build falla, se conserva el último despliegue bueno.
- **Supabase:** `0001_marketplace.down.sql` borra tablas, políticas, el bucket y sus objetos; es irreversible y solo se ejecuta con autorización explícita. Las funciones y secretos se pueden volver a desplegar o fijar.
- **Datos:** cualquier borrado manual requiere alcance exacto, copia previa y autorización explícita.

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
