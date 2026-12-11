# Feature: NexVenta Marketplace independiente + Backoffice

**Status:** design approved (2026-12-08) — execution plan approved (G0); implemented, deployed and handed off (2026-12-11); deployment amended to Cloudflare Workers (2026-12-10)
**Risk:** critical (auth, RLS, datos públicos, Storage, despliegue en producción)
**Rollback:** `git revert` en cada repo; Cloudflare Workers conserva el despliegue anterior; el proyecto Supabase es nuevo y aislado, y sus migraciones `down` no se ejecutan sin autorización explícita. El sistema privado actual no se toca.

## Design

### 1. Intención y por qué

El marketplace público deja de depender del sistema privado. Pasa a ser un producto independiente con su propio Supabase, su propio catálogo y un backoffice donde el dueño crea, edita y publica todo lo que se ve en la tienda. El sistema privado (Angular + su Supabase) queda pausado y no participa en el marketplace.

El dueño es una sola persona y el negocio es uno solo. No hay multi-tenant, compradores registrados, carrito, pagos ni pedidos. El contacto sigue siendo por WhatsApp.

### 2. Decisiones confirmadas

- Precio único por producto; sin ofertas ni proveedores en el marketplace.
- Catálogo inicial vacío; no se migran datos del sistema privado.
- Primera versión: catálogo, categorías, imágenes, WhatsApp y textos principales. Logo, colores y tipografías quedan para una fase posterior.
- Backoffice con estilos Hallmark, tema **Cobalt** (deal 3/3, seed `backoffice-marketplace-whatsapp-first-solo-d28d·c7da70bc·2026-12-07·r0`).
- El sistema privado queda pausado; el trabajo se centra en los repos 2 y 3.

#### Enmienda de despliegue (2026-12-10)

El usuario autorizó expresamente pivotar de **Cloudflare Pages** a **Cloudflare Workers con assets estáticos + Workers Builds**. Motivo: la cuenta de Cloudflare ya no ofrece Pages en el dashboard (solo Workers) y la API rechaza crear proyectos Pages con GitHub porque falta el vínculo de la instalación de GitHub a nivel de cuenta (`8000011`). Los proyectos Pages Direct Upload no se pueden convertir a Git (`8000069`).

Cambios respecto al plan original, limitados al mecanismo de despliegue:

- Workers: `nexventamarketplace` y `nexventa-backoffice`, con Git conectado por Workers Builds (rama `main`), build command `npm run build` (Workers Builds instala dependencias antes) y deploy command `npx wrangler deploy`. Se conserva el nombre `nexventamarketplace` porque el usuario ya conectó ese Worker desde el dashboard y el nombre de un Worker no se puede renombrar sin crear otro.
- URLs: `https://nexventamarketplace.danyswebdeve.workers.dev` y `https://nexventa-backoffice.danyswebdeve.workers.dev`.
- La configuración de assets vive en `wrangler.jsonc` en cada repo. El storefront usa `not_found_handling: "404-page"`; el backoffice usa `not_found_handling: "single-page-application"`.
- Workers static assets soporta `_headers` y `_redirects`, pero aplica `_redirects` **antes** de servir assets. Por eso el backoffice no usa `/* /index.html 200`; el fallback SPA se configura en `wrangler.jsonc`.
- El deploy hook de Workers Builds sustituye al de Pages y se sigue guardando solo como secreto de `marketplace-rebuild`.
- El resto del diseño, datos, seguridad, pantallas, pruebas y gates no cambia.

### 3. Objetivos

- Dos repos independientes: `danysDeveloper/NexVentaMarketplace` (storefront Astro, público) y `danysDeveloper/NexVentaBackoffice` (Angular, privado).
- Un proyecto Supabase nuevo y exclusivo del marketplace.
- Backoffice con login de un solo dueño, CRUD de categorías, productos/publicaciones, imágenes y ajustes.
- Publicación controlada: el backoffice valida, publica y dispara el rebuild del storefront.
- Storefront estático en Cloudflare Workers, sin claves de Supabase en el navegador, con el diseño actual conservado.
- Seguridad por RLS, bucket privado y secretos solo en servidor.
- Accesibilidad WCAG AA, AXE 0 y responsive sin overflow.
- Documentación suficiente para operar y desplegar sin depender de esta conversación.

### 4. No objetivos

- Multi-tenant, varias tiendas, varios dueños o roles.
- Carrito, checkout, pagos, envíos, cupones, reseñas o cuentas de comprador.
- Pedidos o gestión de ventas.
- Varias ofertas o proveedores por producto.
- Branding avanzado (logo, colores, tipografías editables) en esta fase.
- Importación de datos del sistema privado.
- Edición del marketplace desde el sistema privado.
- Analítica, cookies de terceros, píxeles o trackers.
- Borrado duro de productos publicados o categorías con productos.

### 5. Anti-objetivos

- Que el marketplace lea tablas del sistema privado o su Supabase.
- Que el backoffice exponga `service_role` o el deploy hook en el navegador.
- Que una publicación despublicada siga visible tras el siguiente build.
- Publicar sin precio, sin categoría o sin WhatsApp configurado.
- Que un fallo del backoffice tumbe el storefront.
- Que un cambio en el sistema privado afecte al marketplace.
- Depender de un proveedor que prohíba el uso comercial en su plan gratuito.

### 6. Enfoques considerados

| Enfoque                                           | Qué ofrece                                                                       | Decisión                                                                                       |
| ------------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **A. Backoffice propio + Supabase exclusivo**     | Control total, datos y login independientes, sin dependencia del sistema privado | **Elegido.** Más trabajo inicial, pero cumple exactamente el requisito.                        |
| B. CMS headless como backoffice                   | Puesta en marcha rápida, edición de imágenes resuelta                            | Descartado: dependencia externa y menos control sobre la lógica de publicación.                |
| C. Marketplace y backoffice en una sola app Astro | Un solo despliegue, menos piezas                                                 | Descartado: mezcla público y administración; el backoffice merece su propio repo y despliegue. |

### 7. Arquitectura

```
┌──────────────────────────────┐        ┌──────────────────────────────┐
│ NexVentaBackoffice (Angular) │        │ NexVentaMarketplace (Astro)  │
│ login, catálogo, ajustes     │        │ tienda pública estática      │
└──────────────┬───────────────┘        └──────────────┬───────────────┘
               │ escribe (RLS owner-only)              │ build: feed + fotos
               ▼                                       ▼
┌─────────────────────────────────────────────────────────────────────┐
│ Supabase nuevo — solo marketplace                                   │
│ marketplace_categories, marketplace_listings, marketplace_images   │
│ marketplace_settings, Storage privado, Edge Functions              │
└──────────────┬──────────────────────────────────────────────────────┘
               │ marketplace-feed (service role + build key)
               ▼
┌──────────────────────────────┐        ┌──────────────────────────────┐
│ Cloudflare Workers           │        │ Cloudflare Workers           │
│ nexventamarketplace           │        │ nexventa-backoffice          │
│ HTML/CSS/JS/fotos estáticas  │        │ SPA Angular                  │
└──────────────────────────────┘        └──────────────────────────────┘
```

- **Storefront:** Astro estático. En cada build llama a `marketplace-feed`, descarga las imágenes firmadas, genera `src/data/feed.json`, el índice de búsqueda, el sitemap y las páginas. No lleva claves de Supabase al navegador.
- **Backoffice:** SPA Angular estática. Usa `SUPABASE_URL` y `SUPABASE_ANON_KEY` con la sesión del dueño; toda la autorización vive en RLS.
- **Publicación:** el backoffice escribe en Supabase y, cuando el dueño pulsa “Publicar cambios”, invoca `marketplace-rebuild`. Esa función valida el JWT y el owner, aplica un límite de frecuencia y llama al deploy hook de Cloudflare Workers. El build del storefront toma el feed actualizado.
- **Aislamiento:** el sistema privado y su Supabase no se leen, no se escriben y no se despliegan desde este proyecto.

### 8. Repositorios

**`danysDeveloper/NexVentaMarketplace`** (público, vacío)

- Storefront Astro, copiado del `marketplace/` actual y adaptado.
- `package.json`, `package-lock.json`, `astro.config.mjs`, `tsconfig.json`, `src/`, `public/`, `fixtures/`.
- Tests Vitest y Playwright/AXE del storefront.
- README con build, variables y despliegue.

**`danysDeveloper/NexVentaBackoffice`** (privado, vacío)

- App Angular 22 standalone, signals, router, Supabase JS.
- Hallmark Cobalt con `tokens.css` y `base.css` generados, stamp y sloplint `--scope app`.
- Tests unitarios y Playwright/AXE.
- README con login, variables y despliegue.

El repo `DanysDev/nexVenta_marketplace` y el sistema privado quedan pausados. No se borra nada del repo actual.

### 9. Modelo de datos del nuevo Supabase

Todas las tablas llevan `user_id uuid not null references auth.users(id) on delete cascade`, RLS `auth.uid() = user_id`, grants solo a `authenticated` y `revoke all from anon`.

**`marketplace_categories`**

- `id uuid pk`, `user_id`, `name` (1–60), `slug` (`^[a-z0-9]+(?:-[a-z0-9]+)*$`), `sort_order`, `created_at`, `updated_at`.
- Unique `(user_id, lower(name))`, unique `(user_id, slug)`.
- El slug se genera al crear y queda estable; el nombre se puede editar.
- Sin borrado desde la UI; si tiene publicaciones, la FK lo impide.

**`marketplace_listings`**

- `id uuid pk`, `user_id`, `category_id`, `title` (1–120), `slug`, `reference_code` (`^NV-[0-9]{4,}$`), `description` (≤ 2000), `price_usd numeric(12,2)` (> 0 cuando no es null), `status` (`draft`, `published`, `unpublished`), `published_at`, `created_at`, `updated_at`.
- Una publicación por producto; no hay tabla `products` separada.
- Slug y `reference_code` se congelan al publicar. Los borradores pueden tener slug null.
- Publicar exige precio > 0, categoría y WhatsApp configurado.
- El precio es único y manual; no hay `price_mode` ni `best_price_usd`.

**`marketplace_images`**

- `id uuid pk`, `user_id`, `listing_id`, `storage_path`, `alt_text` (≤ 200), `sort_order` (0–4), `created_at`.
- Unique deferrable `(listing_id, sort_order)`; máximo 5 por publicación.
- Bucket privado `marketplace-images`, MIME `image/jpeg`, `image/png`, `image/webp`, límite 8 MB.

**`marketplace_settings`**

- `user_id uuid pk`, `store_name`, `whatsapp_number` (`^[0-9]{8,15}$`), `hero_title`, `hero_subtitle`, `seo_title`, `seo_description`, `last_rebuild_requested_at`, `updated_at`.
- Una fila por dueño. El WhatsApp no se puede vaciar si hay publicaciones publicadas.

**Funciones y triggers**

- `next_marketplace_reference_code()`.
- `reorder_marketplace_images(uuid, uuid[])`.
- `reorder_marketplace_categories(uuid[])`.
- `touch_updated_at`, congelación de identidad, validación de publicación, máximo de imágenes y WhatsApp requerido.
- Secuencia de códigos de referencia.

### 10. Backoffice

**Stack:** Angular 22 standalone, signals, router, `@supabase/supabase-js`, Signal Forms si están disponibles; si no, Reactive Forms. Sin SSR.

**Pantallas**

- `/login`: email y contraseña, error, loading, sin registro público.
- `/productos`: tabla con búsqueda y filtros por estado/categoría; columnas título, categoría, precio, estado y actualizado; acción “Nuevo producto”; estados loading, empty, error y full.
- `/productos/nuevo` y `/productos/:id`: título, categoría, precio, descripción, imágenes (hasta 5, reordenar, alt), estado, guardar, publicar/despublicar y vista previa de la ficha.
- `/categorias`: lista ordenable, crear y renombrar; slug visible y no editable; sin borrado si tiene productos.
- `/ajustes`: WhatsApp, nombre de la tienda, título y subtítulo de la home, título y descripción SEO; guardar y validar.

**Shell**

- Barra superior con marca, tabs Productos/Categorías/Ajustes, estado de publicación (“Cambios sin publicar” / “Publicado”), botón “Publicar cambios” y cerrar sesión.
- Sin sidebar: son tres destinos.
- La tabla de publicaciones es la firma visual: estado, precio, categoría, última actualización y acción de publicar.

**Estados**

- Toda región que carga datos tiene loading, empty, error y full.
- Las acciones destructivas o irreversibles se confirman.
- Los errores de Supabase se muestran en lenguaje claro.

**Hallmark Cobalt**

- Papel frío casi blanco, tinta azul-gris, Familjen Grotesk + IBM Plex Sans, JetBrains Mono para precios y códigos, cobalto eléctrico como única señal, keycaps y paneles con esquinas cortadas.
- Sin sidebar, sin tarjetas apiladas genéricas, sin métricas inventadas.
- `tokens.css` y `base.css` con el stamp Hallmark; sloplint `--scope app` sin FAIL.

**Auth**

- Un solo usuario administrador creado en Supabase Auth.
- Email y contraseña; sin registro público; recuperación de contraseña fuera del MVP (se restablece desde Supabase).
- Sesión persistente y refresh token gestionados por Supabase JS.
- Guard de rutas que espera la sesión.

### 11. Storefront

- Copia del marketplace actual: home, productos, categorías, ficha, búsqueda, 404, sitemap, robots y diseño NexVenta existente.
- El contrato del feed añade `site` con `store_name`, `hero_title`, `hero_subtitle`, `seo_title` y `seo_description`; `whatsapp`, categorías y publicaciones se mantienen.
- `prepare-feed.mjs` descarga las imágenes firmadas, genera `src/data/feed.json` y `search-index.json`, y falla si una imagen publicada no se puede descargar.
- Los textos de la home y del layout salen de `marketplace_settings`, con fallback a los textos actuales.
- El diseño visual del storefront no se rediseña en esta fase; se conserva el tema NexVenta.
- El feed solo incluye publicaciones `published`; nunca borradores, `user_id` ni datos privados.

### 12. Seguridad

- RLS owner-only en las cuatro tablas; sin acceso `anon`.
- Bucket privado y URLs firmadas de 1 hora; el build las descarga y sirve copias locales.
- `service_role` solo en las Edge Functions; nunca en el backoffice ni en el storefront.
- `marketplace-feed` exige `x-marketplace-build-key`; no se expone al navegador.
- `marketplace-rebuild` exige JWT, comprueba que el usuario es el owner, restringe CORS al origen del backoffice y limita a una solicitud cada 60 s.
- El deploy hook de Cloudflare solo vive como secreto de la Edge Function.
- Validación en cliente y constraints SQL; nada de `innerHTML` con datos del usuario.
- CSP y cabeceras de seguridad en Cloudflare Workers para ambos sitios.
- Sin secretos en los repos; `.secrets/` ignorado.

### 13. Publicación y rebuild

- El backoffice guarda cambios en Supabase.
- “Publicar cambios” solo está disponible si hay cambios pendientes.
- Si hay publicaciones publicadas, el rebuild es necesario para que el storefront estático refleje cambios visibles.
- El estado “Cambios sin publicar” se calcula comparando `max(updated_at)` de categorías, publicaciones y ajustes con `last_rebuild_requested_at`.
- `marketplace-rebuild` responde 202, actualiza `last_rebuild_requested_at` y llama al deploy hook.
- Si el rebuild falla, Cloudflare conserva el último despliegue bueno y el backoffice muestra un error con reintento.
- El build del storefront es la única vía de publicación; no hay edición directa del HTML.

### 14. Entornos y secretos

**Backoffice (Cloudflare Workers)**

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`

**Storefront (Cloudflare Workers)**

- `MARKETPLACE_FEED_URL`
- `MARKETPLACE_BUILD_KEY`
- `PUBLIC_SITE_URL`

**Supabase Edge Functions**

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `MARKETPLACE_OWNER_ID`
- `MARKETPLACE_BUILD_KEY`
- `CLOUDFLARE_DEPLOY_HOOK_URL` (solo rebuild)

**Local**

- `.secrets/deploy.env` con `GITHUB_TOKEN`, `SUPABASE_ACCESS_TOKEN`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `E2E_EMAIL`, `E2E_PASSWORD`, `E2E_PUBLIC_ORIGIN`.
- Nunca se imprime ni se commitea.

### 15. Pruebas

- **Storefront:** Vitest para feed, media, búsqueda, paths y JSON-LD; build fixture; Playwright con los 8 tests públicos actuales adaptados; AXE 0; overflow 375/768/1024/1440.
- **Backoffice:** Vitest para slug, validaciones, estado de publicación y servicios con mocks; Playwright para login, categorías, producto, imágenes, publicación y ajustes; AXE 0.
- **Supabase/RLS:** tests de integración que verifican aislamiento entre usuarios y que `anon` no lee nada.
- **Build:** `prepare-feed` debe fallar de forma limpia si el feed o una imagen fallan.
- **E2E real:** contra el proyecto Supabase de test con un usuario de prueba y seed/teardown con service role local; nunca contra producción sin autorización.

### 16. Accesibilidad y rendimiento

- WCAG AA, AXE 0, foco visible, navegación por teclado, labels y contraste.
- Sin overflow horizontal en 375/768/1024/1440.
- Storefront estático y ligero; el backoffice no carga el catálogo completo en el login.
- Imágenes con dimensiones y `alt`; `NgOptimizedImage` en Angular para imágenes estáticas.

### 17. Despliegue

- **Cloudflare Workers `nexventamarketplace`:** repo público, root `/`, Workers Builds con build `npm run build`, deploy `npx wrangler deploy`, assets `dist`, variables del storefront, deploy hook para rebuild.
- **Cloudflare Workers `nexventa-backoffice`:** repo privado, root `/`, Workers Builds con build `npm run build`, deploy `npx wrangler deploy`, assets `dist/backoffice/browser`, fallback SPA en `wrangler.jsonc`, variables del backoffice.
- **Supabase:** migraciones, funciones y secretos.
- Los nombres de proyecto y subdominios son propuestas; se confirman antes de crear nada.
- Ningún push, migración o despliegue se ejecuta sin autorización explícita.

### 18. Traspaso del marketplace actual

- La carpeta `marketplace/` se copia al repo nuevo y se adapta; no se mueve la historia de Git.
- El marketplace del repo actual queda congelado y no se despliega.
- El catálogo nuevo empieza vacío; el fixture actual se conserva solo para tests.
- El sistema privado no se modifica.

### 19. Riesgos y rollback

| Riesgo                                 | Mitigación                                                                             |
| -------------------------------------- | -------------------------------------------------------------------------------------- |
| RLS mal configurado y fuga de datos    | Tests de aislamiento, revisión independiente, `service_role` solo en Edge Functions    |
| Pérdida de imágenes o datos            | Sin borrado duro de publicaciones; bucket privado; migraciones `down` con autorización |
| Rebuild no autorizado                  | JWT + owner + rate limit; deploy hook solo como secreto                                |
| Build roto por una imagen              | El build falla y Cloudflare conserva el despliegue anterior                            |
| Coste o límite de los planes gratuitos | Volumen inicial bajo; revisar límites antes de crecer                                  |
| Pérdida de acceso al backoffice        | Restablecer contraseña desde Supabase; documentar el procedimiento                     |
| Deriva entre repos y Supabase          | README, migraciones versionadas y variables documentadas                               |

**Rollback:** `git revert` por repo; rollback de Cloudflare Workers al despliegue anterior; el proyecto Supabase es nuevo y aislado, y eliminarlo o revertir migraciones requiere autorización explícita.

## Specs

S1. Existen dos repos independientes y ninguno importa código del sistema privado.
Acceptance: `NexVentaMarketplace` compila y `NexVentaBackoffice` compila sin rutas a `src/` del repo actual.

S2. El marketplace usa un proyecto Supabase nuevo, sin tablas del sistema privado.
Acceptance: las migraciones crean solo `marketplace_*` y Storage; ninguna consulta referencia `products`, `offers`, `suppliers`, `settings` ni `imports`.

S3. El backoffice solo permite entrar al usuario dueño; no hay registro público.
Acceptance: un usuario sin sesión no accede a rutas privadas; el registro está desactivado; RLS bloquea escrituras ajenas.

S4. El backoffice gestiona categorías con slug estable.
Acceptance: crear, renombrar y reordenar; el slug no cambia; una categoría con productos no se puede borrar.

S5. El backoffice gestiona publicaciones con precio único y hasta 5 imágenes.
Acceptance: crear borrador, editar, subir/reordenar imágenes, publicar y despublicar; el precio y el título se reflejan en el storefront tras el build.

S6. El backoffice edita WhatsApp, nombre de tienda, textos de home y SEO.
Acceptance: los cambios se guardan, validan y aparecen en el feed y en el storefront tras el build.

S7. Publicar exige precio, categoría y WhatsApp; el rebuild se solicita solo con cambios pendientes.
Acceptance: publicar sin precio o sin WhatsApp falla con un mensaje claro; “Publicar cambios” llama a `marketplace-rebuild` y actualiza el estado.

S8. El storefront conserva sus páginas, diseño, búsqueda, 404 y WhatsApp.
Acceptance: los 8 E2E públicos pasan contra el build fixture; AXE 0; sin overflow en 375/768/1024/1440.

S9. La seguridad no depende del cliente.
Acceptance: `anon` no lee tablas; un usuario ajeno no ve ni escribe datos; el bucket es privado; no hay `service_role` en ningún bundle.

S10. El backoffice cumple Hallmark Cobalt y accesibilidad.
Acceptance: stamp Hallmark, tokens Cobalt, sloplint `--scope app` sin FAIL, AXE 0 y foco visible.

S11. Los tests cubren la lógica y los flujos críticos.
Acceptance: Vitest, Playwright y tests de RLS pasan; el build falla limpio si el feed o una imagen fallan.

S12. El despliegue está documentado y es reproducible.
Acceptance: README con variables, migraciones, funciones, build y rollback; Cloudflare Workers y Supabase configurados según el documento.

S13. El marketplace actual queda aislado y el catálogo nuevo empieza vacío.
Acceptance: no hay datos del sistema privado en el nuevo Supabase; el marketplace del repo actual no se despliega.

## Tasks

- [x] T1 -> S1/S13: crear la estructura de los dos repos y copiar el storefront actual.
- [x] T2 -> S2/S9: escribir y aplicar las migraciones del Supabase nuevo (tablas, RLS, Storage, funciones).
- [x] T3 -> S2/S7/S9: implementar y desplegar `marketplace-feed` y `marketplace-rebuild` con sus secretos.
- [x] T4 -> S3/S10: crear el backoffice Angular y el sistema visual Cobalt.
- [x] T5 -> S4/S5/S6: implementar login, categorías, publicaciones, imágenes y ajustes.
- [x] T6 -> S7: implementar publicación, estado de cambios y rebuild.
- [x] T7 -> S8: adaptar el storefront al nuevo feed y a los textos configurables.
- [x] T8 -> S10/S11: tests unitarios, E2E, AXE y responsive.
- [x] T9 -> S11/S12: documentación, despliegue y verificación de extremo a extremo.
- [x] T10 -> S13: verificar aislamiento y cerrar el traspaso.

## Execution Plan

**Estado:** propuesto — pendiente de aprobación (2026-12-08)
**Objetivo:** entregar los dos repos, el Supabase exclusivo, las Edge Functions y el despliegue descritos en S1–S13, sin tocar el sistema privado ni desplegar el marketplace antiguo.
**Stack confirmado:** Node 24, Astro 7.4.13, Angular 22.3 standalone, TypeScript 6, Supabase (Postgres + Auth + Storage + Edge Functions), Vitest 5, Playwright 1.65, Cloudflare Workers (static assets + Workers Builds), Hallmark Cobalt.
**Repos locales:** `C:\Users\DanysDev\Projects\nexventa-marketplace` y `C:\Users\DanysDev\Projects\nexventa-backoffice`.
**Repos remotos:** `danysDeveloper/NexVentaMarketplace` (público) y `danysDeveloper/NexVentaBackoffice` (privado).
**Proyecto Supabase:** `nexventa-marketplace`, ref `lxiomidrlsyrsybwbjaq`, región `us-east-2`.
**Admin:** `nexventasagency@gmail.com`.

### Reglas de ejecución

1. **Idioma:** UI, documentación y mensajes de error en español.
2. **Secretos:** se cargan desde `.secrets/deploy.env`; nunca se imprimen, se commitean ni se incluyen en bundles. `.secrets/` debe estar ignorado antes del primer `git add`.
3. **Gates:** ninguna mutación remota (usuario Auth, configuración Auth, migración, secreto de función, deploy de función, push, Cloudflare, datos E2E) se ejecuta sin la autorización explícita indicada en el gate correspondiente. Las lecturas y los builds locales no requieren gate.
4. **Borrados:** no se borra ningún archivo, tabla, bucket, rama o dato sin autorización explícita. Las builds solo escriben/limpian rutas generadas (`dist/`, `public/media/`, `src/data/feed.json`, `.angular/`); no se borran fuentes.
5. **TDD:** las funciones puras y los flujos críticos se escriben con test primero. Los tests de integración/RLS se ejecutan después de aplicar la migración.
6. **Commits:** cada tarea termina en un commit local pequeño. El commit se ejecuta solo si G0 autoriza la implementación y los commits locales. El push es G4.
7. **Angular:** standalone, signals, `@Service`, `input()/output()/model()`, control flow nativo, sin `CommonModule`, sin `ngClass`/`ngStyle`, sin `standalone: true`, sin `OnPush` explícito. Signal Forms para formularios.
8. **Hallmark:** se respeta el Floor; tokens Cobalt; sloplint `--scope app` sin FAIL; plantillas externas para que sloplint las lea.
9. **Sin alcance extra:** no se agregan funciones, pantallas, campos ni dependencias fuera de este plan y de S1–S13.

### Gates

| Gate   | Alcance                                                             | Autorización necesaria                                           |
| ------ | ------------------------------------------------------------------- | ---------------------------------------------------------------- |
| **G0** | Aprobar este plan; autorizar implementación local y commits locales | «Apruebo el plan y autorizo la implementación local con commits» |
| **G1** | Crear el usuario admin en Supabase Auth y desactivar registro       | «Autorizo G1»                                                    |
| **G2** | Aplicar migraciones y ejecutar el test RLS en el proyecto nuevo     | «Autorizo G2»                                                    |
| **G3** | Desplegar Edge Functions y fijar secretos                           | «Autorizo G3»                                                    |
| **G4** | Crear remotos y hacer push a los dos repos de GitHub                | «Autorizo G4»                                                    |
| **G5** | Crear Workers de Cloudflare, deploy hook y desplegar                           | «Autorizo G5»                                                    |
| **G6** | Crear usuario E2E y limpiar sus datos en el proyecto nuevo          | «Autorizo G6»                                                    |
| **G7** | Smoke final con publicación real y rebuild                          | «Autorizo G7»                                                    |

Los gates son acumulables solo si el usuario los nombra expresamente. Aprobar G0 no autoriza G1–G7.

### Pendientes de entrada antes de ejecutar

| Dato                                                                                   | Necesario para                   | Estado    |
| -------------------------------------------------------------------------------------- | -------------------------------- | --------- |
| WhatsApp real del negocio (8–15 dígitos, con código de país)                           | Publicar el primer producto y G7 | Recibido: `+5355648133` |
| `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`                                       | T9.2–T9.5                        | Recibido  |
| Autorización expresa de G1–G7                                                          | Cada mutación remota             | Pendiente |
| Confirmación de las rutas locales propuestas (`C:\Users\DanysDev\Projects\...`)        | T0.2 y T4.1                      | Confirmado con G0 |
| Confirmación de que la contraseña inicial del admin se guarde en `.secrets/deploy.env` | G1                               | Confirmado con G0 |

### Variables y entornos

| Variable                     | Dónde vive                                                        | Pública     | Uso                                                       |
| ---------------------------- | ----------------------------------------------------------------- | ----------- | --------------------------------------------------------- |
| `SUPABASE_URL`               | `.secrets/deploy.env`, Cloudflare backoffice                      | Sí          | URL del proyecto nuevo                                    |
| `SUPABASE_ANON_KEY`          | `.secrets/deploy.env`, Cloudflare backoffice                      | Sí          | Publishable key (`sb_publishable_...`); RLS protege       |
| `SUPABASE_SERVICE_ROLE_KEY`  | `.secrets/deploy.env`, Supabase Functions                         | **No**      | Solo servidor y scripts locales                           |
| `SUPABASE_ACCESS_TOKEN`      | `.secrets/deploy.env`                                             | **No**      | Management API y CLI                                      |
| `SUPABASE_PROJECT_REF`       | `.secrets/deploy.env`                                             | Sí          | `lxiomidrlsyrsybwbjaq`                                    |
| `SUPABASE_DB_PASSWORD`       | `.secrets/deploy.env`                                             | **No**      | `supabase link` / `db push`                               |
| `MARKETPLACE_OWNER_ID`       | `.secrets/deploy.env`, Supabase Functions                         | No sensible | UUID del admin                                            |
| `MARKETPLACE_BUILD_KEY`      | `.secrets/deploy.env`, Supabase Functions, Cloudflare marketplace | **No**      | Header `x-marketplace-build-key`                          |
| `MARKETPLACE_FEED_URL`       | Cloudflare marketplace                                            | Sí          | `https://<ref>.supabase.co/functions/v1/marketplace-feed` |
| `PUBLIC_SITE_URL`            | Cloudflare Workers marketplace                                    | Sí          | `https://nexventamarketplace.danyswebdeve.workers.dev`    |
| `CLOUDFLARE_DEPLOY_HOOK_URL` | `.secrets/deploy.env`, Supabase Functions                         | **No**      | Dispara el build                                          |
| `CLOUDFLARE_API_TOKEN`       | `.secrets/deploy.env`                                             | **No**      | Cloudflare API                                            |
| `CLOUDFLARE_ACCOUNT_ID`      | `.secrets/deploy.env`                                             | No sensible | Cloudflare API                                            |
| `BACKOFFICE_ORIGINS`         | Supabase Functions                                                | No sensible | Orígenes CORS permitidos                                  |
| `BACKOFFICE_ADMIN_PASSWORD`  | `.secrets/deploy.env`                                             | **No**      | Contraseña inicial del admin                              |
| `E2E_EMAIL` / `E2E_PASSWORD` | `.secrets/deploy.env`                                             | **No**      | Usuario de pruebas                                        |
| `E2E_PUBLIC_ORIGIN`          | `.secrets/deploy.env`                                             | Sí          | Storefront desplegado                                     |
| `GITHUB_TOKEN`               | `.secrets/deploy.env`                                             | **No**      | Push y clone privado                                      |

Carga segura en PowerShell (no imprime valores):

```powershell
$envFile = 'C:\Users\DanysDev\.local\share\opencode\worktree\93e4a5\nexventa-marketplace\.secrets\deploy.env'
Get-Content $envFile | ForEach-Object {
  if ($_ -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)$') {
    [Environment]::SetEnvironmentVariable($matches[1], $matches[2].Trim('"'), 'Process')
  }
}
```

**Sincronización de secretos:** cada vez que T2.4, T3.4 o T9.2 añadan una clave al archivo canónico, copiar el archivo actualizado a `.secrets/deploy.env` de ambos repos nuevos (sin imprimirlo) y verificar que sigue ignorado. El archivo canónico es el del worktree actual hasta que el usuario autorice moverlo.

### Fase 0 — Preflight (sin mutaciones remotas)

#### T0.1 Verificar herramientas y estado remoto

**Archivos:** ninguno.
**Pasos:**

1. Verificar versiones:
   ```powershell
   node -v            # v24.x
   npm -v             # 11.x
   git --version      # 2.52.x
   npx --yes supabase@latest --version
   npx --yes playwright@1.65.2 --version
   ```
2. Cargar secretos con el bloque de PowerShell de arriba.
3. Verificar que las claves esperadas existen (solo nombres):
   ```powershell
   (Get-Content $envFile | Select-String '^[A-Z0-9_]+=').Line -replace '=.*',''
   ```
   Esperado: `GITHUB_TOKEN`, `SUPABASE_*`, sin `CLOUDFLARE_*` todavía.
4. Verificar el proyecto Supabase (lectura):
   ```powershell
   Invoke-RestMethod "https://api.supabase.com/v1/projects/$env:SUPABASE_PROJECT_REF" `
     -Headers @{ Authorization = "Bearer $env:SUPABASE_ACCESS_TOKEN" } |
     Select-Object name, status, region
   ```
   Esperado: `nexventa-marketplace`, `ACTIVE_HEALTHY`, `us-east-2`.
5. Verificar repos remotos vacíos:
   ```powershell
   git ls-remote https://github.com/danysDeveloper/NexVentaMarketplace.git
   git ls-remote https://github.com/danysDeveloper/NexVentaBackoffice.git
   ```
   Esperado: sin refs y sin error. Si el repo privado pide credenciales, ejecutar T0.2 primero.
6. Registrar Cloudflare:
   ```powershell
   if ($env:CLOUDFLARE_API_TOKEN -and $env:CLOUDFLARE_ACCOUNT_ID) { 'cloudflare=ready' } else { 'cloudflare=pending' }
   ```
   Esperado: `pending`. No bloquea las fases 1–6; bloquea T9.2–T9.5.

**Verificación:** los seis puntos anteriores producen los valores esperados.
**Commit:** no.

#### T0.2 Crear el repo local del marketplace y aislar secretos

**Archivos:** `.gitignore`, `.secrets/deploy.env`, `docs/plans/2026-12-08-nexventa-marketplace-standalone.md`.

**Pasos:**

1. Crear el directorio e inicializar Git:
   ```powershell
   $repo = 'C:\Users\DanysDev\Projects\nexventa-marketplace'
   New-Item -ItemType Directory -Force $repo | Out-Null
   git -C $repo init -b main
   git -C $repo remote add origin https://github.com/danysDeveloper/NexVentaMarketplace.git
   ```
2. Crear `.gitignore` con, como mínimo:
   ```gitignore
   node_modules/
   dist/
   .astro/
   .angular/
   .secrets/
   .env
   .env.*
   !.env.example
   src/data/feed.json
   public/media/
   public/search-index.json
   test-results/
   playwright-report/
   .hallmark/
   supabase/.temp/
   ```
3. Copiar el archivo de secretos (no se imprime):
   ```powershell
   New-Item -ItemType Directory -Force "$repo\.secrets" | Out-Null
   Copy-Item $envFile "$repo\.secrets\deploy.env"
   ```
4. Verificar el ignore antes de cualquier `git add`:
   ```powershell
   git -C $repo check-ignore -v .secrets/deploy.env
   ```
   Esperado: una línea que apunta a `.gitignore`.
5. Copiar este documento al repo nuevo:
   ```powershell
   New-Item -ItemType Directory -Force "$repo\docs\plans" | Out-Null
   Copy-Item 'C:\Users\DanysDev\.local\share\opencode\worktree\93e4a5\nexventa-marketplace\odd\tasks\nexventa-marketplace-standalone.md' `
     "$repo\docs\plans\2026-12-08-nexventa-marketplace-standalone.md"
   ```

**Verificación:** `git check-ignore` devuelve la regla; `git status --short` no muestra `.secrets/`.
**Commit:** `chore: initialize marketplace repository` (solo si G0 está autorizado).

### Fase 1 — Supabase (T2)

#### T2.1 Escribir la migración `0001_marketplace.sql`

**Archivo:** `supabase/migrations/0001_marketplace.sql`.
**Regla:** todo el SQL es idempotente (`if not exists`, `create or replace`, `drop policy if exists`). Todas las funciones usan `set search_path = ''` y nombres calificados.

**Contenido exacto:**

> Nota de idempotencia: el DDL siguiente se muestra sin `if not exists` por brevedad. Al escribir el archivo, usar `create table if not exists`, `create [unique] index if not exists`, `drop trigger if exists` antes de cada `create trigger`, `drop policy if exists` antes de cada `create policy`, y `create or replace function`. La secuencia ya usa `if not exists`.

1. Secuencia:
   ```sql
   create sequence if not exists public.marketplace_reference_seq start 1;
   revoke all on sequence public.marketplace_reference_seq from public;
   revoke all on sequence public.marketplace_reference_seq from anon;
   revoke all on sequence public.marketplace_reference_seq from authenticated;
   ```
2. Tablas:
   ```sql
   create table public.marketplace_categories (
     id uuid primary key default gen_random_uuid(),
     user_id uuid not null references auth.users (id) on delete cascade,
     name text not null check (char_length(btrim(name)) between 1 and 60),
     slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
     sort_order integer not null default 0,
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now()
   );
   create unique index marketplace_categories_user_name_unique
     on public.marketplace_categories (user_id, lower(name));
   create unique index marketplace_categories_user_slug_unique
     on public.marketplace_categories (user_id, slug);
   create unique index marketplace_categories_id_user_unique
     on public.marketplace_categories (id, user_id);

   create table public.marketplace_listings (
     id uuid primary key default gen_random_uuid(),
     user_id uuid not null references auth.users (id) on delete cascade,
     category_id uuid not null,
     title text not null check (char_length(btrim(title)) between 1 and 120),
     slug text check (slug is null or slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
     reference_code text check (reference_code is null or reference_code ~ '^NV-[0-9]{4,}$'),
     description text not null default '' check (char_length(description) <= 2000),
     price_usd numeric(12, 2) check (price_usd is null or price_usd > 0),
     status text not null default 'draft'
       check (status in ('draft', 'published', 'unpublished')),
     published_at timestamptz,
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now(),
     constraint marketplace_listings_category_fk
       foreign key (category_id, user_id)
       references public.marketplace_categories (id, user_id) on delete restrict
   );
   create unique index marketplace_listings_user_slug_unique
     on public.marketplace_listings (user_id, slug);
   create unique index marketplace_listings_user_reference_unique
     on public.marketplace_listings (user_id, reference_code);
   create unique index marketplace_listings_id_user_unique
     on public.marketplace_listings (id, user_id);
   create index marketplace_listings_user_status_updated_idx
     on public.marketplace_listings (user_id, status, updated_at desc);

   create table public.marketplace_images (
     id uuid primary key default gen_random_uuid(),
     user_id uuid not null references auth.users (id) on delete cascade,
     listing_id uuid not null,
     storage_path text not null unique,
     alt_text text not null default '' check (char_length(alt_text) <= 200),
     sort_order integer not null check (sort_order between 0 and 4),
     created_at timestamptz not null default now(),
     constraint marketplace_images_listing_fk
       foreign key (listing_id, user_id)
       references public.marketplace_listings (id, user_id) on delete cascade,
     constraint marketplace_images_sort_unique
       unique (listing_id, sort_order) deferrable initially deferred
   );

   create table public.marketplace_settings (
     user_id uuid primary key references auth.users (id) on delete cascade,
     store_name text not null default 'NexVenta'
       check (char_length(btrim(store_name)) between 1 and 80),
     whatsapp_number text
       check (whatsapp_number is null or whatsapp_number ~ '^[0-9]{8,15}$'),
     hero_title text not null
       default 'Electrodomésticos y hogar, directo por WhatsApp.'
       check (char_length(btrim(hero_title)) between 1 and 120),
     hero_subtitle text not null
       default 'Un catálogo ordenado, con precios en USD y compra directa por WhatsApp.'
       check (char_length(btrim(hero_subtitle)) between 1 and 200),
     seo_title text not null
       default 'Electrodomésticos y hogar, directo por WhatsApp'
       check (char_length(btrim(seo_title)) between 1 and 80),
     seo_description text not null
       default 'Compra electrodomésticos y artículos para el hogar en NexVenta. Precios en USD y compra coordinada por WhatsApp.'
       check (char_length(btrim(seo_description)) between 1 and 200),
     last_rebuild_requested_at timestamptz,
     updated_at timestamptz not null default now()
   );
   ```
3. Funciones y triggers (nombres exactos):
   - `public.touch_updated_at()` — trigger `before update`, `security invoker`; asigna `new.updated_at = now()`.
   - Triggers `marketplace_categories_touch_updated_at` y `marketplace_listings_touch_updated_at`; `marketplace_settings_touch_updated_at`.
   - `public.marketplace_categories_freeze_slug()` — trigger `before update`; si `new.slug is distinct from old.slug`, error `23514` «El slug de la categoría no se puede cambiar».
   - `public.marketplace_listings_freeze_identity()` — trigger `before update`; si `old.published_at is not null` y cambia `slug`, `reference_code` o `published_at`, error `23514`.
   - `public.next_marketplace_reference_code()` — `security definer`, exige `auth.uid()`, devuelve `'NV-' || lpad(nextval(...)::text, 4, '0')`, evita colisiones con códigos existentes del usuario. `revoke all` de `public`/`anon`; `grant execute` a `authenticated`.
   - `public.marketplace_listings_validate_publish()` — `security definer`, trigger `before insert or update`:
     - si `new.status <> 'published'`, no hace nada;
     - exige `new.slug is not null` (error «La publicación necesita un slug antes de publicar»);
     - exige `new.price_usd > 0` (error «La publicación necesita un precio mayor que cero»);
     - si `new.reference_code is null`, asigna `public.next_marketplace_reference_code()`;
     - lee `public.marketplace_settings.whatsapp_number` del `new.user_id`; si es null, error «Configura el WhatsApp antes de publicar»;
     - asigna `new.published_at := coalesce(new.published_at, now())`.
   - `public.marketplace_images_max_five()` — `security definer`, trigger `before insert`; cuenta imágenes del listing y falla si `>= 5` con error «Una publicación admite como máximo 5 imágenes».
   - `public.marketplace_settings_whatsapp_required()` — `security definer`, trigger `before insert or update or delete`; impide dejar `whatsapp_number` null o borrar la fila si hay publicaciones `published` del usuario.
   - `public.reorder_marketplace_images(p_listing_id uuid, p_image_ids uuid[])` — copiar el patrón del proyecto actual, adaptado a `marketplace_images`; `security invoker`; exige que el array contenga exactamente los ids de las imágenes del listing; actualiza `sort_order` con `unnest(...) with ordinality`.
   - `public.reorder_marketplace_categories(p_category_ids uuid[])` — copiar el patrón actual; exige todas las categorías del usuario.
   - `revoke all` de `public`/`anon` y `grant execute` a `authenticated` para las dos RPC de reordenamiento.
4. RLS:
   ```sql
   alter table public.marketplace_categories enable row level security;
   alter table public.marketplace_listings enable row level security;
   alter table public.marketplace_images enable row level security;
   alter table public.marketplace_settings enable row level security;

   create policy marketplace_categories_own on public.marketplace_categories
     for all to authenticated
     using ((select auth.uid()) = user_id)
     with check ((select auth.uid()) = user_id);
   -- Repetir el mismo patrón para listings, images y settings.
   ```
5. Grants:
   - `revoke all` de `anon` en las cuatro tablas.
   - `revoke all` de `authenticated` y luego `grant select, insert, update` en categories/listings/settings; `grant select, insert, update, delete` en images.
   - Sin `delete` en categories/listings/settings.
6. Storage:
   ```sql
   insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
   values ('marketplace-images', 'marketplace-images', false, 8388608,
     array['image/jpeg', 'image/png', 'image/webp'])
   on conflict (id) do update set
     public = excluded.public,
     file_size_limit = excluded.file_size_limit,
     allowed_mime_types = excluded.allowed_mime_types;

   create policy marketplace_storage_images_own on storage.objects
     for all to authenticated
     using (
       bucket_id = 'marketplace-images'
       and (storage.foldername(name))[1] = (select auth.uid())::text
     )
     with check (
       bucket_id = 'marketplace-images'
       and (storage.foldername(name))[1] = (select auth.uid())::text
     );
   ```
   Convención de ruta: `<user_id>/<listing_id>/<uuid>.<ext>`.
7. Comentarios en español en cada bloque; sin datos del sistema privado.

**Verificación:** revisión manual contra el diseño §9 y §12; `npx prettier --check` no aplica a SQL, pero el archivo debe terminar en salto de línea.
**Commit:** `feat(db): add marketplace schema, RLS and storage`.

#### T2.2 Escribir `0001_marketplace.down.sql`

**Archivo:** `supabase/migrations/0001_marketplace.down.sql`.
**Contenido:** en orden inverso, `drop policy if exists` de Storage, `delete from storage.objects where bucket_id = 'marketplace-images'`, `delete from storage.buckets where id = 'marketplace-images'`, `drop trigger if exists` de todas las tablas, `drop function if exists` de todas las funciones, `drop table if exists` de las cuatro tablas, `drop sequence if exists public.marketplace_reference_seq`.
**Regla:** no se ejecuta sin autorización explícita; el borrado de objetos de Storage es irreversible.
**Commit:** incluido en T2.1.

#### T2.3 Escribir el test RLS

**Archivo:** `supabase/tests/marketplace_rls.sql`.
**Estructura:** `begin;` → `select setval('public.marketplace_reference_seq', 1, false);` → dos usuarios de prueba (`...000a`, `...000b`) → `set local role authenticated` y `set_config('request.jwt.claim.sub', ...)` / `set_config('request.jwt.claims', ...)` → casos → `rollback;` → `select 'marketplace RLS OK' as result;`.

**Casos obligatorios:**

1. `anon` no puede leer ninguna de las cuatro tablas.
2. A crea categorías, settings, una publicación y cinco imágenes; B no ve ni modifica nada de A.
3. A no puede insertar una categoría con `user_id` de B.
4. `next_marketplace_reference_code()` emite `NV-0001` y `NV-0002` en secuencia.
5. Publicar sin precio falla con `23514`.
6. Publicar sin WhatsApp falla con `23514`.
7. Publicar con precio y WhatsApp asigna `reference_code` y `published_at`.
8. Cambiar `slug`, `reference_code` o `published_at` después de publicar falla.
9. La sexta imagen falla.
10. Borrar una categoría con publicaciones falla: primero por permiso denegado (no hay grant de delete) y, como segunda barrera, por FK `on delete restrict`.
11. `whatsapp_number = null` con publicaciones publicadas falla.
12. `reorder_marketplace_images` y `reorder_marketplace_categories` aceptan el orden completo y rechazan arrays parciales o ajenos.
13. El bucket `marketplace-images` tiene `public = false` y límite 8 MB.
14. Las políticas de `storage.objects` existen y usan el primer segmento de la ruta como `user_id`.

**Verificación:** el script termina sin excepción y devuelve `marketplace RLS OK`.
**Commit:** `test(db): add RLS acceptance suite`.

#### T2.4 G1 — Crear admin y desactivar registro

**Gate:** G1.
**Pasos:**

1. Cargar secretos (bloque de PowerShell).
2. Generar contraseña fuerte sin imprimirla y guardarla en `.secrets/deploy.env`:
   ```powershell
   $bytes = New-Object byte[] 24
   [Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
   $adminPassword = [Convert]::ToBase64String($bytes).Replace('+','-').Replace('/','_').TrimEnd('=')
   Add-Content $envFile "BACKOFFICE_ADMIN_PASSWORD=$adminPassword"
   [Environment]::SetEnvironmentVariable('BACKOFFICE_ADMIN_PASSWORD', $adminPassword, 'Process')
   ```
3. Crear el usuario confirmado con la Admin API:
   ```powershell
   $headers = @{
     apikey = $env:SUPABASE_SERVICE_ROLE_KEY
     Authorization = "Bearer $env:SUPABASE_SERVICE_ROLE_KEY"
     'Content-Type' = 'application/json'
   }
   $body = @{
     email = 'nexventasagency@gmail.com'
     password = $env:BACKOFFICE_ADMIN_PASSWORD
     email_confirm = $true
   } | ConvertTo-Json
   $user = Invoke-RestMethod -Method Post -Uri "$env:SUPABASE_URL/auth/v1/admin/users" -Headers $headers -Body $body
   Add-Content $envFile "MARKETPLACE_OWNER_ID=$($user.id)"
   [Environment]::SetEnvironmentVariable('MARKETPLACE_OWNER_ID', $user.id, 'Process')
   ```
4. Si el usuario ya existe, listar usuarios con la Admin API, localizar el email y guardar su `id`; no crear duplicados.
5. Verificar el usuario (sin imprimir la contraseña):
   ```powershell
   Invoke-RestMethod -Uri "$env:SUPABASE_URL/auth/v1/admin/users/$env:MARKETPLACE_OWNER_ID" -Headers $headers |
     Select-Object id, email, email_confirmed_at
   ```
6. Desactivar registro público:
   ```powershell
   $mgmt = @{ Authorization = "Bearer $env:SUPABASE_ACCESS_TOKEN"; 'Content-Type' = 'application/json' }
   Invoke-RestMethod -Method Patch -Uri "https://api.supabase.com/v1/projects/$env:SUPABASE_PROJECT_REF/config/auth" `
     -Headers $mgmt -Body (@{ disable_signup = $true } | ConvertTo-Json)
   Invoke-RestMethod -Uri "https://api.supabase.com/v1/projects/$env:SUPABASE_PROJECT_REF/config/auth" -Headers $mgmt |
     Select-Object disable_signup
   ```
   Esperado: `disable_signup = True`. Si la API rechaza el campo, hacerlo desde el dashboard y dejar constancia en el README.

**Verificación:** el usuario existe, está confirmado, el registro está desactivado y `MARKETPLACE_OWNER_ID` está en `.secrets/deploy.env`.
**Commit:** no (solo secretos locales).

#### T2.5 G2 — Aplicar la migración y ejecutar RLS

**Gate:** G2.
**Pasos:**

1. Cargar secretos.
2. Vincular y aplicar:
   ```powershell
   Set-Location 'C:\Users\DanysDev\Projects\nexventa-marketplace'
   npx supabase link --project-ref $env:SUPABASE_PROJECT_REF --password $env:SUPABASE_DB_PASSWORD
   npx supabase db push
   npx supabase db lint --linked
   ```
   Esperado: migración aplicada sin errores; lint sin errores. Si `db lint` falla por Docker, registrar el motivo y continuar con las verificaciones SQL. Si el endpoint de Management API rechaza múltiples sentencias, ejecutar el archivo con `psql` usando la cadena de conexión del proyecto, sin imprimir la contraseña.
3. Verificar esquema (Management API, solo lectura):
   ```powershell
   $mgmt = @{ Authorization = "Bearer $env:SUPABASE_ACCESS_TOKEN"; 'Content-Type' = 'application/json' }
   $sql = @'
   select table_name from information_schema.tables
   where table_schema = 'public' and table_name like 'marketplace_%'
   order by 1;
   select count(*) as policies from pg_policies
   where schemaname = 'public' and tablename like 'marketplace_%';
   select id, public, file_size_limit from storage.buckets where id = 'marketplace-images';
   '@
   Invoke-RestMethod -Method Post -Uri "https://api.supabase.com/v1/projects/$env:SUPABASE_PROJECT_REF/database/query" `
     -Headers $mgmt -Body (@{ query = $sql } | ConvertTo-Json -Depth 3)
   ```
   Esperado: cuatro tablas `marketplace_*`, al menos cuatro políticas, bucket `public = false`, `file_size_limit = 8388608`.
4. Verificar que `anon` no tiene grants:
   ```sql
   select grantee, table_name, privilege_type
   from information_schema.role_table_grants
   where table_schema = 'public' and table_name like 'marketplace_%'
     and grantee in ('anon', 'authenticated')
   order by 1, 2, 3;
   ```
   Esperado: cero filas de `anon`.
5. Ejecutar el test RLS:
   ```powershell
   $sql = Get-Content 'supabase/tests/marketplace_rls.sql' -Raw
   Invoke-RestMethod -Method Post -Uri "https://api.supabase.com/v1/projects/$env:SUPABASE_PROJECT_REF/database/query" `
     -Headers $mgmt -Body (@{ query = $sql } | ConvertTo-Json -Depth 3)
   ```
   Esperado: `marketplace RLS OK`; el `rollback` deja intactos los datos del admin.
6. Confirmar que sigue habiendo un solo usuario admin:
   ```powershell
   $headers = @{
     apikey = $env:SUPABASE_SERVICE_ROLE_KEY
     Authorization = "Bearer $env:SUPABASE_SERVICE_ROLE_KEY"
   }
   Invoke-RestMethod -Uri "$env:SUPABASE_URL/auth/v1/admin/users?per_page=50" -Headers $headers |
     Select-Object -ExpandProperty users | Select-Object id, email
   ```
   Esperado: solo `nexventasagency@gmail.com`.

**Verificación:** los seis puntos anteriores pasan.
**Commit:** no (la migración ya está commiteada en T2.1/T2.3).

### Fase 2 — Edge Functions (T3)

#### T3.1 `marketplace-feed`

**Archivos:**

- `supabase/functions/marketplace-feed/feed.ts` (lógica pura).
- `supabase/functions/marketplace-feed/feed.spec.ts`.
- `supabase/functions/marketplace-feed/index.ts` (handler HTTP).
- `supabase/functions/vitest.config.ts`.
- `supabase/functions/tsconfig.json`.

**Contrato de salida:**

```json
{
  "generated_at": "2026-12-08T00:00:00.000Z",
  "whatsapp": "5355555555",
  "site": {
    "store_name": "NexVenta",
    "hero_title": "Electrodomésticos y hogar, directo por WhatsApp.",
    "hero_subtitle": "Un catálogo ordenado, con precios en USD y compra directa por WhatsApp.",
    "seo_title": "Electrodomésticos y hogar, directo por WhatsApp",
    "seo_description": "Compra electrodomésticos y artículos para el hogar en NexVenta. Precios en USD y compra coordinada por WhatsApp."
  },
  "categories": [{ "slug": "hogar", "name": "Hogar", "sort_order": 0, "count": 1 }],
  "listings": [
    {
      "title": "Nevera Mabe",
      "slug": "nevera-mabe",
      "reference_code": "NV-0001",
      "description": "Nevera de 9 pies.",
      "price_usd": 440,
      "category_slug": "hogar",
      "category_name": "Hogar",
      "published_at": "2026-12-01T10:00:00.000Z",
      "updated_at": "2026-12-01T10:00:00.000Z",
      "images": [{ "url": "https://...signed...", "alt": "Nevera", "sort_order": 0 }]
    }
  ]
}
```

**Reglas:**

- Solo `status = 'published'`; nunca borradores ni despublicados.
- `site` sale de `marketplace_settings`; si no hay fila, usar los defaults del diseño.
- `whatsapp` es null si no está configurado; si hay publicaciones y es null, el feed falla con `FeedError` (no publicar un catálogo sin contacto).
- `categories` se ordena por `sort_order`; `count` cuenta solo publicaciones publicadas.
- `listings` se ordena por `published_at` descendente.
- Las imágenes se firman con `signImage(storage_path)` (TTL 3600 s) y se ordenan por `sort_order`.
- `assertNoPrivateKeys` rechaza `user_id`, `email`, `owner_id`, `supplier`, `offer`, `commission`, etc.
- `index.ts`: solo GET; exige `x-marketplace-build-key` con comparación timing-safe; usa `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`; devuelve `Cache-Control: no-store`; 401 si falta o no coincide la clave; 405 para otros métodos.

**Tests (`feed.spec.ts`):**

1. Feed vacío: `listings=[]`, `categories=[]`, `whatsapp=null`, `site` con defaults.
2. Solo publicadas: una borrador y una despublicada no aparecen.
3. `count` correcto por categoría.
4. Orden de categorías y publicaciones.
5. Firma de imágenes y orden.
6. Fallback de `site` sin fila de settings.
7. Falla si hay publicaciones y `whatsapp=null`.
8. Rechaza claves privadas en la raíz y anidadas.
9. Rechaza `price_usd <= 0`, slug inválido y `reference_code` inválido.

**Comandos:**

```powershell
npm run test:functions
npm run typecheck:functions
```

Esperado: todos los tests verdes; `tsc` sin errores.

**Commit:** `feat(feed): add public marketplace feed function`.

#### T3.2 `marketplace-rebuild`

**Archivos:**

- `supabase/functions/marketplace-rebuild/rebuild.ts`.
- `supabase/functions/marketplace-rebuild/rebuild.spec.ts`.
- `supabase/functions/marketplace-rebuild/index.ts`.

**Reglas:**

- `OPTIONS` devuelve 204 con CORS solo si el `Origin` está en `BACKOFFICE_ORIGINS` (lista separada por comas; por defecto `http://localhost:4200`).
- Solo `POST`.
- Lee `Authorization: Bearer <jwt>`; valida con `supabase.auth.getUser(token)` usando la anon key; si no hay usuario, 401.
- Compara `user.id` con `MARKETPLACE_OWNER_ID`; si no coincide, 403.
- Lee `marketplace_settings.last_rebuild_requested_at` con service role; si `now - last < 60 s`, 429 con `Retry-After`.
- Llama `CLOUDFLARE_DEPLOY_HOOK_URL` con `POST`; si falla, 502 y no actualiza el timestamp.
- Si el hook responde 2xx, actualiza `last_rebuild_requested_at = now()` y devuelve 202 `{ "status": "scheduled" }`.
- No expone el hook ni el service role en la respuesta.

**Funciones puras (`rebuild.ts`):**

```ts
export function isOwner(userId: string | null, ownerId: string | null): boolean;
export function rebuildAllowed(
  lastRequestedAt: string | null,
  now: Date,
  cooldownMs?: number,
): boolean;
export function corsHeaders(
  origin: string | null,
  allowedOrigins: readonly string[],
): Record<string, string>;
export function deployHookRequest(url: string): { url: string; init: { method: 'POST' } };
```

**Tests:**

1. `isOwner` acepta solo ids iguales no vacíos.
2. `rebuildAllowed` permite sin timestamp, bloquea dentro de 60 s y permite a los 60 s.
3. `corsHeaders` devuelve el origen permitido y no devuelve `*`.
4. `deployHookRequest` usa POST.
5. Rate limit y owner se combinan: usuario ajeno → 403 antes de mirar el rate limit.

**Comandos:** `npm run test:functions`, `npm run typecheck:functions`.
**Commit:** `feat(rebuild): add owner-only rebuild function`.

#### T3.3 Configuración local de funciones

**Archivos:**

- `supabase/config.toml`:
  ```toml
  project_id = "lxiomidrlsyrsybwbjaq"

  [functions.marketplace-feed]
  verify_jwt = false

  [functions.marketplace-rebuild]
  verify_jwt = true
  ```
- `supabase/functions/vitest.config.ts` (copiar del proyecto actual, `include: ['**/*.spec.ts']`).
- `supabase/functions/tsconfig.json` (copiar, incluir solo `feed.ts` y `rebuild.ts`).
- `package.json`: scripts `test:functions` y `typecheck:functions`.
- `supabase/.env.functions` (ignorado; se crea en T3.4).

**Verificación:** `npm run test:functions` y `npm run typecheck:functions` pasan desde la raíz del repo.
**Commit:** incluido en T3.1/T3.2.

#### T3.4 G3 — Desplegar `marketplace-feed` y fijar secretos

**Gate:** G3.
**Pasos:**

1. Generar `MARKETPLACE_BUILD_KEY` y guardarlo sin imprimirlo:
   ```powershell
   $bytes = New-Object byte[] 32
   [Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
   $buildKey = [Convert]::ToHexString($bytes).ToLower()
   Add-Content $envFile "MARKETPLACE_BUILD_KEY=$buildKey"
   [Environment]::SetEnvironmentVariable('MARKETPLACE_BUILD_KEY', $buildKey, 'Process')
   ```
2. Crear `supabase/.env.functions` (ignorado) con:
   ```
   MARKETPLACE_OWNER_ID=<uuid>
   MARKETPLACE_BUILD_KEY=<clave>
   BACKOFFICE_ORIGINS=http://localhost:4200
   ```
   Añadir `CLOUDFLARE_DEPLOY_HOOK_URL` en T9.4.
3. Verificar que `.env.functions` está ignorado:
   ```powershell
   git check-ignore -v supabase/.env.functions
   ```
4. Fijar secretos y desplegar el feed:
   ```powershell
   npx supabase secrets set --project-ref $env:SUPABASE_PROJECT_REF --env-file supabase/.env.functions
   npx supabase functions deploy marketplace-feed --project-ref $env:SUPABASE_PROJECT_REF --no-verify-jwt
   ```
5. Verificar el feed vacío (sin imprimir la clave):
   ```powershell
   Invoke-RestMethod -Uri "$env:SUPABASE_URL/functions/v1/marketplace-feed" `
     -Headers @{ 'x-marketplace-build-key' = $env:MARKETPLACE_BUILD_KEY }
   ```
   Esperado: `listings=[]`, `categories=[]`, `whatsapp=null`, `site` con defaults.
6. Verificar 401 sin clave y 405 con POST.

**Verificación:** los tres códigos esperados (200/401/405) y el feed vacío.
**Commit:** no (solo despliegue).

### Fase 3 — Storefront (T1 y T7)

#### T1.1 Copiar el storefront y adaptar imports

**Origen:** `C:\Users\DanysDev\.local\share\opencode\worktree\93e4a5\nexventa-marketplace\marketplace\`.
**Destino:** raíz de `C:\Users\DanysDev\Projects\nexventa-marketplace`.

**Pasos:**

1. Copiar el contenido de `marketplace/` a la raíz del repo nuevo, excluyendo `node_modules/`, `dist/`, `.astro/`, `src/data/feed.json`, `public/media/` y `public/search-index.json`.
2. Copiar `shared/marketplace/copy.ts` a `src/lib/copy.ts`, conservando solo lo que usa el storefront: `formatUsd`, `publicPath`, `publicSegment`, `whatsappMessage`, `whatsappUrl` y sus tipos. No copiar `buildSocialCopy` ni `buildWhatsappStatus` (pertenecen al sistema privado y no se usan aquí).
3. Actualizar todos los imports de `shared/marketplace/copy.ts`:
   - `src/pages/p/[slug].astro`: `../../../../shared/marketplace/copy.ts` → `../../lib/copy.ts`.
   - `src/lib/paths.ts`: `../../../shared/marketplace/copy.ts` → `./copy.ts`.
   - `src/components/EmptyState.astro`: `../../../shared/marketplace/copy.ts` → `../lib/copy.ts`.
   - `src/components/ProductCard.astro`: `../../../shared/marketplace/copy.ts` → `../lib/copy.ts`.
   - `src/components/SiteFooter.astro`: `../../../shared/marketplace/copy.ts` → `../lib/copy.ts`.
   - `src/components/WhatsAppCta.astro`: `../../../shared/marketplace/copy.ts` → `../lib/copy.ts`.
   - `scripts/prepare-feed.mjs`: `../../shared/marketplace/copy.ts` → `../src/lib/copy.ts`.
   - `tsconfig.json`: quitar `../shared/**/*.ts`.
   - Verificar con `rg "shared/marketplace"` que no queda ninguna referencia.
4. Ajustar `package.json`: nombre `nexventa-marketplace`; scripts `dev`, `build`, `build:fixture`, `preview`, `check`, `test`, `verify:build`, `e2e:marketplace`; engines Node `>=24`.
5. Añadir `src/lib/copy.spec.ts` con tests de `formatUsd`, `publicPath`, `publicSegment`, `whatsappUrl` y `whatsappMessage`.
6. Crear `README.md` con la estructura, comandos y variables (se completa en T9.1).
7. Instalar y verificar:
   ```powershell
   npm install
   npm test
   npm run check
   npm run build:fixture
   npm run verify:build
   ```
   Esperado: tests verdes, `astro check` sin errores, build fixture correcto, verificación sin claves privadas.

**Verificación:** `npm run build:fixture` genera `dist/` con home, productos, categorías, fichas, búsqueda, 404, sitemap y robots.
**Commit:** `feat(storefront): import NexVenta storefront`.

#### T1.2 Copiar los E2E públicos

**Archivos:** `e2e/marketplace.spec.ts`, `e2e/playwright.marketplace.config.ts`, `playwright` y `@axe-core/playwright` en `devDependencies`.

**Pasos:**

1. Copiar ambos archivos.
2. Ajustar el `webServer.command` a `npm run build:fixture && npm run preview -- --port 4321 --host 127.0.0.1`.
3. Añadir `test-results/`, `playwright-report/` y `e2e/shots/` al `.gitignore`.
4. Instalar Chromium:
   ```powershell
   npx playwright install chromium
   ```
5. Ejecutar:
   ```powershell
   npm run e2e:marketplace
   ```
   Esperado: 8/8 PASS; AXE 0; sin overflow en 375/768/1024/1440.

**Verificación:** el reporte muestra 8 tests verdes.
**Commit:** `test(storefront): add public E2E and accessibility checks`.

#### T7.1 Añadir `site` al contrato del feed

**Archivos:** `src/lib/types.ts`, `src/lib/feed.ts`, `src/lib/feed.spec.ts`, `fixtures/feed.json`, `src/lib/site.ts`.

**Pasos:**

1. En `types.ts` añadir:
   ```ts
   export interface FeedSite {
     readonly store_name: string;
     readonly hero_title: string;
     readonly hero_subtitle: string;
     readonly seo_title: string;
     readonly seo_description: string;
   }
   ```
   y `site: FeedSite` en `PublicFeed` y `SiteFeed`.
2. En `feed.ts` implementar `parseSite(value)`:
   - objeto obligatorio;
   - `store_name` 1–80;
   - `hero_title` 1–120;
   - `hero_subtitle` 1–200;
   - `seo_title` 1–80;
   - `seo_description` 1–200;
   - sin claves privadas.
     Incluir `site` en el retorno de `parseFeed`.
3. En `fixtures/feed.json` añadir el objeto `site` con los textos actuales de NexVenta (los mismos que hoy están en `index.astro`).
4. En `feed.spec.ts` añadir tests:
   - feed sin `site` falla;
   - `store_name` vacío falla;
   - `seo_description` > 200 falla;
   - un `site` válido se copia tal cual.
5. En `site.ts` exportar `export const site = feed.site;`.

**Verificación:** `npm test` verde.
**Commit:** `feat(feed): add configurable site copy to feed contract`.

#### T7.2 Propagar `site` en `prepare-feed`

**Archivo:** `scripts/prepare-feed.mjs`.
**Pasos:** en `siteFeed`, añadir `site: feed.site` antes de `categories`. No cambiar la descarga de imágenes ni la limpieza de media.
**Verificación:** `npm run build:fixture` y `npm test`.
**Commit:** incluido en T7.1.

#### T7.3 Usar los textos configurables en el storefront

**Archivos:** `src/pages/index.astro`, `src/components/SiteHeader.astro`, `src/layouts/BaseLayout.astro`.

**Pasos:**

1. `index.astro`:
   - `const { site } = feed;`
   - `title={site.seo_title}`
   - `description={site.seo_description}`
   - `<h1>{site.hero_title}</h1>`
   - `<p class="lede">{site.hero_subtitle}</p>`
2. `SiteHeader.astro`: `<span>{feed.site.store_name}</span>`.
3. `BaseLayout.astro`: `og:site_name` y el sufijo `· ${feed.site.store_name}` salen del feed. Mantener el fallback `NexVenta` si el feed no está disponible en build (no debería ocurrir).
4. `whatsappMessage` en `src/lib/copy.ts`: aceptar un `storeName` opcional y usarlo en «Lo vi en …»; `WhatsAppCta.astro` pasa `feed.site.store_name`. Fallback `NexVenta` para no romper tests existentes.
5. No cambiar el diseño, las clases ni los tokens NexVenta.

**Verificación:** `npm run build:fixture`; los 8 E2E siguen pasando porque el fixture conserva los textos actuales.
**Commit:** `feat(storefront): render store copy from feed settings`.

#### T7.4 Verificación del storefront

**Comandos:**

```powershell
npm test
npm run check
npm run build:fixture
npm run verify:build
npm run e2e:marketplace
```

**Esperado:** todo verde; AXE 0; sin overflow; `verify:build` no encuentra `supabase`, `service_role`, `apikey` ni claves privadas en `dist/`.
**Commit:** no (ya commiteado).

### Fase 4 — Backoffice: base (T4)

#### T4.1 Crear el repo y la app Angular

**Gate:** G0 (solo local).
**Pasos:**

1. Crear la app en el directorio del repo:
   ```powershell
   Set-Location 'C:\Users\DanysDev\Projects'
   npx --yes @angular/cli@22 new backoffice --directory nexventa-backoffice `
     --style=css --ssr=false --routing --skip-git --package-manager=npm
   ```
2. Inicializar Git y remoto:
   ```powershell
   $bo = 'C:\Users\DanysDev\Projects\nexventa-backoffice'
   git -C $bo init -b main
   git -C $bo remote add origin https://github.com/danysDeveloper/NexVentaBackoffice.git
   ```
3. Añadir al `.gitignore`: `.secrets/`, `.env`, `.env.*`, `src/environments/environment.ts`, `test-results/`, `playwright-report/`, `.hallmark/`, `.angular/`.
4. Copiar `.secrets/deploy.env` al repo (sin imprimir) y verificar `git check-ignore`.
5. Instalar dependencias:
   ```powershell
   Set-Location $bo
   npm install @supabase/supabase-js @fontsource/familjen-grotesk @fontsource/ibm-plex-sans @fontsource/jetbrains-mono
   npm install -D @playwright/test @axe-core/playwright prettier
   npx playwright install chromium
   ```
6. Añadir `src/environments/environment.example.ts` y `scripts/write-environment.mjs`:
   - lee `SUPABASE_URL` y `SUPABASE_ANON_KEY` del entorno o de `.env.local`;
   - escribe `src/environments/environment.ts` (ignorado);
   - con `--test` escribe valores dummy (`https://example.supabase.co`, `test-key`);
   - falla con mensaje claro si faltan variables en build.
7. `package.json`:
   ```json
   {
     "scripts": {
       "prestart": "node scripts/write-environment.mjs",
       "prebuild": "node scripts/write-environment.mjs",
       "test": "node scripts/write-environment.mjs --test && ng test --watch=false",
       "e2e": "playwright test --config e2e/playwright.config.ts",
       "format": "prettier --write .",
       "format:check": "prettier --check ."
     }
   }
   ```
8. Verificar `npm run build` y `npm test` con el environment dummy.

**Verificación:** la app compila y el test por defecto pasa.
**Commit:** `chore: scaffold Angular backoffice`.

#### T4.2 Hallmark Cobalt

**Archivos:** `src/tokens.css`, `src/base.css`, `src/styles.css`, `src/index.html`.

**Pasos:**

1. Ejecutar el scaffold de Hallmark:
   ```powershell
   node 'C:\Users\DanysDev\.config\opencode\skills\hallmark\scripts\theme.mjs' scaffold cobalt `
     --dealt "3/3, seed backoffice-marketplace-whatsapp-first-solo-d28d·c7da70bc·2026-12-07·r0" `
     --scope app --dir src
   ```
2. En `src/styles.css`, importar en este orden:
   ```css
   @import '@fontsource/familjen-grotesk/600.css';
   @import '@fontsource/familjen-grotesk/700.css';
   @import '@fontsource/ibm-plex-sans/400.css';
   @import '@fontsource/ibm-plex-sans/500.css';
   @import '@fontsource/ibm-plex-sans/600.css';
   @import '@fontsource/jetbrains-mono/400.css';
   @import '@fontsource/jetbrains-mono/500.css';
   @import './tokens.css';
   @import './base.css';
   ```
3. Escribir el stamp Hallmark completo en `styles.css`:
   - shape: app screen;
   - genre: modern-minimal;
   - theme: Cobalt (deal 3/3, seed indicada);
   - nav: barra superior con tres tabs, sin sidebar;
   - signature: la tabla de productos como ledger, con precio mono y estado;
   - states: loading, empty, error, full en cada pantalla;
   - axes: los del tema Cobalt;
   - contrast: pass; v2.0.0.
4. Ajustar `src/index.html`: `lang="es"`, `<title>NexVenta Backoffice</title>`, meta viewport, theme-color desde el token (si aplica).
5. Crear el shell mínimo con plantilla externa para que sloplint lo lea; sin colores ni fuentes literales fuera de tokens.
6. Ejecutar:
   ```powershell
   node 'C:\Users\DanysDev\.config\opencode\skills\hallmark\scripts\sloplint.mjs' src --scope app --genre modern-minimal
   ```
   Esperado: sin FAIL. Corregir cualquier violación del Floor antes de continuar.

**Verificación:** `npm run build`; sloplint sin FAIL.
**Commit:** `feat(ui): apply Hallmark Cobalt foundation`.

#### T4.3 Auth, Supabase y rutas

**Archivos:**

- `src/app/core/supabase/supabase.client.ts`
- `src/app/core/supabase/supabase.token.ts`
- `src/app/core/auth/auth.ts`
- `src/app/core/auth/auth.guard.ts`
- `src/app/app.routes.ts`
- `src/app/app.config.ts`
- `src/app/app.ts`
- `src/app/shared/layout/shell.ts|html|css`
- `src/app/features/auth/login.ts|html|css`

**Pasos:**

1. `supabase.client.ts`: crear el cliente con `environment.supabaseUrl` y `environment.supabaseKey`; `isSupabaseConfigured`; `auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }`.
2. `supabase.token.ts`: `export const SUPABASE_CLIENT = new InjectionToken<SupabaseClient | null>('SUPABASE_CLIENT');` y proveerlo en `app.config.ts` con `{ provide: SUPABASE_CLIENT, useValue: supabase }`.
3. `auth.ts`: copiar el patrón del proyecto actual (signals `session`, `ready`, `user`, `isAuthenticated`, `whenReady`, timeout de 5 s, `signIn`, `signOut`), inyectando `SUPABASE_CLIENT` para poder testear.
4. `auth.guard.ts`: `authGuard` espera `whenReady()` y redirige a `/login`; `guestGuard` redirige a `/productos`.
5. `app.routes.ts`:
   ```ts
   [
     {
       path: 'login',
       canActivate: [guestGuard],
       loadComponent: () => import('./features/auth/login').then((m) => m.Login),
       title: 'Entrar — NexVenta Backoffice',
     },
     {
       path: '',
       canActivate: [authGuard],
       loadComponent: () => import('./shared/layout/shell').then((m) => m.Shell),
       children: [
         { path: '', pathMatch: 'full', redirectTo: 'productos' },
         {
           path: 'productos',
           loadComponent: () =>
             import('./features/products/product-list').then((m) => m.ProductList),
           title: 'Productos — NexVenta Backoffice',
         },
         {
           path: 'productos/nuevo',
           loadComponent: () =>
             import('./features/products/product-editor').then((m) => m.ProductEditor),
           title: 'Nuevo producto — NexVenta Backoffice',
         },
         {
           path: 'productos/:id',
           loadComponent: () =>
             import('./features/products/product-editor').then((m) => m.ProductEditor),
           title: 'Editar producto — NexVenta Backoffice',
         },
         {
           path: 'categorias',
           loadComponent: () =>
             import('./features/categories/category-manager').then((m) => m.CategoryManager),
           title: 'Categorías — NexVenta Backoffice',
         },
         {
           path: 'ajustes',
           loadComponent: () => import('./features/settings/settings').then((m) => m.Settings),
           title: 'Ajustes — NexVenta Backoffice',
         },
       ],
     },
     { path: '**', redirectTo: 'productos' },
   ];
   ```
6. `app.config.ts`: `provideBrowserGlobalErrorListeners()`, `provideRouter(routes)`, `{ provide: SUPABASE_CLIENT, useValue: supabase }`. Sin service worker.
7. `app.ts`: solo `<router-outlet />`.
8. `shell`: barra superior con marca `NexVenta Backoffice`, tabs `Productos`, `Categorías`, `Ajustes` con `RouterLinkActive` y `aria-current`, zona de estado de publicación (placeholder hasta T6.1) y botón `Cerrar sesión`. Responsive sin sidebar.
9. `login`: Signal Forms con `email`, `required`; campos `Correo` y `Contraseña`; botón `Entrar`; estados loading/error; sin registro; h1 `Entra al backoffice`.
10. Tests: `auth.spec.ts` con un fake `SupabaseClient` que emite `INITIAL_SESSION` y `SIGNED_IN`; `auth.guard.spec.ts` con Router mockeado.

**Verificación:** `npm test`, `npm run build`; `npm start` muestra login y redirige tras autenticar (cuando G1/T3 estén listos).
**Commit:** `feat(auth): add Supabase session, guards and app shell`.

#### T4.4 Dominio puro del backoffice

**Archivo:** `src/app/core/domain/marketplace.ts` + `marketplace.spec.ts`.
**Contenido:**

- Tipos: `MarketplaceStatus`, `MarketplaceCategory`, `MarketplaceImage`, `MarketplaceListing`, `MarketplaceSettings`, `ListingDraft`, `ListingProblem`, `PublicationState`.
- `slugify(value)`: NFD, sin diacríticos, minúsculas, guiones, máximo 60, fallback `producto`.
- `uniqueSlug(base, existing)`.
- `listingProblems(draft, ctx)` con `mode: 'draft' | 'publish'`:
  - título 1–120;
  - categoría obligatoria;
  - precio > 0 solo al publicar;
  - WhatsApp 8–15 dígitos solo al publicar;
  - descripción ≤ 2000;
  - slug válido.
- `publicationState(maxUpdatedAt, lastRebuildAt)`: `'pending'` si `maxUpdatedAt > lastRebuildAt`, si no `'published'`; si no hay `lastRebuildAt` y hay datos, `'pending'`.
- `filterListings(listings, query, status, categoryId)`.
- `imageProblem(file)`: MIME `image/jpeg|image/png|image/webp`, tamaño ≤ 8 MB.
- `normalizeWhatsapp(value)`: solo dígitos, 8–15.
- `formatUsd`, `publicPath`, `publicSegment`.
- `maxUpdatedAt(categories, listings, settings)`.

**Tests:** cada función con casos límite (acentos, duplicados, precio 0, precio 0.004, WhatsApp corto, archivo 8 MB + 1, estado pending/published, filtros).
**Verificación:** `npm test`.
**Commit:** `feat(domain): add pure marketplace rules`.

### Fase 5 — Backoffice: pantallas (T5 y T6)

#### T5.1 Servicios de datos

**Archivos:**

- `src/app/core/data/marketplace.ts` + `marketplace.spec.ts`.
- `src/app/core/data/marketplace-rebuild.ts` + `marketplace-rebuild.spec.ts`.

**Pasos:**

1. `MarketplaceStore` con `@Service`, inyecta `SUPABASE_CLIENT` y `Auth`.
2. Signals: `categories`, `listings`, `settings`, `loading`, `error`, `loaded`.
3. `loadAll()`: consulta las cuatro tablas con `select` y relaciones; ordena por `sort_order`/`updated_at`; mapea a dominio; crea la fila de settings si falta (`insert ... on conflict do nothing` + `select`).
4. `createCategory(name)`, `renameCategory(id, name)`, `reorderCategories(ids)` (RPC).
5. `createListing(draft)`, `updateListing(id, draft)`, `publishListing(id)`, `unpublishListing(id)`.
6. `uploadImage(listingId, file)`: valida `imageProblem`, sube a `${user.id}/${listingId}/${crypto.randomUUID()}.${ext}`, inserta la fila; si la inserción falla, elimina el objeto subido.
7. `updateImageAlt`, `reorderImages(listingId, ids)` (RPC), `deleteImage(image)` (borra fila y objeto; confirmación en UI).
8. `saveSettings(input)`: upsert por `user_id`.
9. `mapError(error)`: `23505` → «Ya existe un registro con ese nombre o slug.»; `23514` → mensaje del trigger; `42501` → «No tienes permiso para esa acción.»; red/401 → «La sesión expiró. Vuelve a entrar.»; fallback «No se pudo guardar. Reintenta.».
10. `MarketplaceRebuild`: copiar la cola con debounce del proyecto actual, adaptada a `POST` de la Edge Function con el JWT de la sesión; estados `idle | sending | sent | error`; `request()`, `retry()`.
11. Tests con un fake de Supabase (respuestas y errores) para mapeo, validaciones y cola.

**Verificación:** `npm test`.
**Commit:** `feat(data): add marketplace data and rebuild services`.

#### T5.2 Login

**Archivo:** `src/app/features/auth/login.*`.
**Pasos:** completar la pantalla de T4.3 con el estilo Cobalt: panel con esquinas cortadas, keycaps, mono labels; estados loading/error; `autocomplete="email"` y `autocomplete="current-password"`; foco visible; sin registro. El guard redirige a `/productos`.
**Tests:** unitarios de validación; E2E en T8.2.
**Commit:** incluido en T5.1/T5.2.

#### T5.3 Categorías

**Archivos:** `src/app/features/categories/category-manager.*`, `category-draft.ts`, `category-draft.spec.ts`.
**Pasos:**

1. Lista ordenable con nombre, slug en mono y acciones `Subir`/`Bajar`.
2. Botón `Nueva categoría`; formulario con `Nombre` y slug generado en vivo; el slug queda bloqueado al crear.
3. Renombrar en un diálogo accesible (`role="dialog"`, `aria-modal`, foco inicial, Escape, retorno de foco).
4. Sin borrado; si hay publicaciones, el FK lo impide y se muestra el error.
5. Estados loading, empty (`Aún no hay categorías.`), error y full.
6. Tests de `category-draft`: nombre vacío, > 60, duplicado; slug duplicado; slug bloqueado.
   **Verificación:** `npm test`, `npm run build`.
   **Commit:** `feat(categories): add category management`.

#### T5.4 Lista de productos

**Archivos:** `src/app/features/products/product-list.*`.
**Pasos:**

1. Tabla/ledger con columnas `Producto`, `Categoría`, `Precio`, `Estado`, `Actualizado` y acción `Editar`.
2. Buscador por título o código; filtros por estado y categoría.
3. Botón `Nuevo producto`.
4. Estados loading, empty (`Aún no hay productos.`), error y full.
5. Responsive: en 375 px las filas se apilan con labels visibles; sin overflow.
6. Precio en JetBrains Mono; estado como pill con texto, no solo color.
7. Tests de filtros y orden.
   **Verificación:** `npm test`, `npm run build`; sin overflow en 375/1440.
   **Commit:** `feat(products): add product ledger`.

#### T5.5 Editor de producto e imágenes

**Archivos:** `src/app/features/products/product-editor.*`, `product-draft.ts`, `product-draft.spec.ts`.
**Pasos:**

1. Rutas `/productos/nuevo` y `/productos/:id`; si el id no existe, estado error con volver.
2. Campos: `Título`, `Categoría`, `Precio (USD)`, `Descripción`; `Estado` es solo lectura y se cambia con `Publicar`/`Despublicar`; botones `Guardar`, `Publicar`/`Despublicar`, `Volver`.
3. Slug: se calcula al crear; si la publicación nunca se publicó, se recalcula al cambiar el título; una vez publicada, no cambia.
4. Imágenes: máximo 5; `Añadir imagen` (input file), preview, `Texto alternativo`, `Subir`/`Bajar`, `Quitar` con confirmación; validar MIME y 8 MB; deshabilitar `Añadir` al llegar a 5.
5. Vista previa de la ficha con título, precio, categoría, descripción e imágenes; sin HTML crudo.
6. Publicar: valida `listingProblems(..., 'publish')`; muestra errores por campo; llama `publishListing`; al volver a cargar muestra `reference_code`.
7. Despublicar: confirmación; el producto deja de estar en el feed tras el rebuild.
8. Tests de `product-draft`: título/categoría/precio, slug antes/después de publicar, 5 imágenes, archivo inválido.
   **Verificación:** `npm test`, `npm run build`.
   **Commit:** `feat(products): add product editor and image management`.

#### T5.6 Ajustes

**Archivos:** `src/app/features/settings/settings.*`, `settings-draft.ts`, `settings-draft.spec.ts`.
**Pasos:**

1. Campos: `WhatsApp`, `Nombre de la tienda`, `Título de la home`, `Subtítulo de la home`, `Título SEO`, `Descripción SEO`.
2. WhatsApp: solo dígitos, 8–15; hint «Incluye el código de país, sin + ni espacios».
3. Validar longitudes (80/120/200/80/200) y no permitir vaciar WhatsApp si hay publicaciones publicadas; el trigger también lo impide.
4. Botón `Guardar ajustes`; estados saving/saved/error; `aria-live` para el resultado.
5. Tests de `settings-draft`.
   **Verificación:** `npm test`, `npm run build`.
   **Commit:** `feat(settings): add store settings`.

#### T6.1 Estado de publicación y rebuild

**Archivos:** `src/app/shared/layout/shell.*`, `src/app/core/data/marketplace-rebuild.ts`.
**Pasos:**

1. Calcular `maxUpdatedAt` de categorías, publicaciones y settings; comparar con `last_rebuild_requested_at`.
2. Mostrar `Cambios sin publicar` o `Publicado`; el botón `Publicar cambios` solo se habilita con cambios pendientes y sesión lista.
3. Al pulsar: `MarketplaceRebuild.request()`; estados `Publicando…`, éxito («Publicación solicitada. El sitio se actualizará en unos minutos.») y error con `Reintentar`.
4. Tras éxito, recargar settings para obtener el nuevo `last_rebuild_requested_at`.
5. Tests de la cola: debounce, éxito, error, reintento, no duplicar solicitudes.
   **Verificación:** `npm test`; el botón no llama a la función en tests.
   **Commit:** `feat(publish): add publication state and rebuild request`.

#### T6.2 Publicar/despublicar y errores SQL

**Pasos:**

1. Verificar que publicar sin precio, sin WhatsApp o sin slug muestra el mensaje del trigger en español.
2. Verificar que el estado `unpublished` no aparece en el feed tras el build.
3. Verificar que el código de referencia se asigna una sola vez y no cambia.
4. Tests unitarios de mapeo de errores; integración real en T8.2.
   **Commit:** incluido en T5.5/T6.1.

### Fase 6 — Pruebas y accesibilidad (T8)

#### T8.1 Configuración E2E del backoffice

**Archivos:** `e2e/playwright.config.ts`, `e2e/support/env.ts`, `e2e/support/admin.ts`, `e2e/global-setup.ts`, `e2e/global-teardown.ts`.

**Pasos:**

1. `env.ts`: leer `.secrets/deploy.env` sin imprimirlo; exportar `E2E_EMAIL`, `E2E_PASSWORD`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
2. `admin.ts`: crear/actualizar el usuario E2E con la Admin API (`email_confirm: true`); obtener su UUID; limpiar sus filas en orden `images → listings → categories → settings`; sembrar settings con WhatsApp `5355555555`.
3. `global-setup.ts`: asegurar usuario y limpiar datos; escribir el UUID en `test-results/.e2e-user` (ignorado).
4. `global-teardown.ts`: limpiar datos del usuario E2E; no borrar el usuario.
5. `playwright.config.ts`: `testDir: 'e2e'`, `workers: 1`, `baseURL: 'http://127.0.0.1:4200'`, `webServer.command: 'npm start -- --port 4200'`, `reuseExistingServer: !process.env.CI`, `trace: 'retain-on-failure'`.
6. Gate G6 antes de ejecutar: crea usuario y datos de prueba.

**Verificación:** `npm run e2e -- --list` muestra los specs; sin G6 no se ejecutan los que requieren Supabase.
**Commit:** `test(e2e): add backoffice test harness`.

#### T8.2 Specs E2E del backoffice

**Archivos:** `e2e/auth.spec.ts`, `e2e/categories.spec.ts`, `e2e/products.spec.ts`, `e2e/settings.spec.ts`, `e2e/publication.spec.ts`, `e2e/a11y.spec.ts`, `e2e/responsive.spec.ts`.

**Casos:**

1. **Auth:** sin sesión, `/productos` redirige a `/login`; credenciales incorrectas muestran error; login correcto llega a `/productos`; `Cerrar sesión` vuelve a `/login`.
2. **Categorías:** crear `Hogar E2E <timestamp>`; el slug aparece y no se edita; renombrar; subir/bajar; nombre duplicado muestra error.
3. **Productos:** crear borrador; guardar; recargar y verlo en la lista; editar título/precio/descripción; subir dos imágenes (PNG 1×1 y WebP), cambiar alt, reordenar, quitar una; publicar (con WhatsApp sembrado); ver el código `NV-`; despublicar.
4. **Ajustes:** guardar nombre/título/subtítulo/SEO; recargar y verificar; WhatsApp inválido muestra error; intentar vaciar WhatsApp con publicación publicada muestra error.
5. **Publicación:** tras guardar un cambio, `Cambios sin publicar` visible y botón habilitado; **no** pulsar `Publicar cambios` en E2E para no disparar un deploy real.
6. **A11y:** AXE 0 en login, productos, categorías, ajustes y editor.
7. **Responsive:** sin overflow horizontal en 375/768/1024/1440 en login, productos, categorías, ajustes y editor.

**Verificación:** `npm run e2e` con G6; todos los tests verdes; AXE 0.
**Commit:** `test(e2e): cover backoffice flows`.

#### T8.3 Verificación del storefront tras T7

**Comandos:**

```powershell
Set-Location 'C:\Users\DanysDev\Projects\nexventa-marketplace'
npm test
npm run check
npm run build:fixture
npm run verify:build
npm run e2e:marketplace
```

**Esperado:** 8/8 E2E, AXE 0, sin overflow, sin claves privadas en `dist/`.
**Commit:** no.

#### T8.4 Revisión de seguridad y bundles

**Pasos:**

1. Buscar secretos en los builds:
   ```powershell
   Get-ChildItem -Recurse -File dist | Select-String -Pattern 'service_role|sb_secret_|SUPABASE_SERVICE_ROLE_KEY|CLOUDFLARE_DEPLOY_HOOK|MARKETPLACE_BUILD_KEY'
   ```
   Esperado: sin coincidencias.
2. Buscar el proyecto privado antiguo:
   ```powershell
   Get-ChildItem -Recurse -File -Exclude node_modules | Select-String -Pattern 'bfvtnghhoduyzsqewebh'
   ```
   Esperado: sin coincidencias en los repos nuevos.
3. Verificar que `.secrets/` nunca se versionó:
   ```powershell
   git log --all --oneline -- .secrets
   ```
   Esperado: vacío.
4. Verificar que el backoffice solo lleva la publishable key:
   ```powershell
   Get-ChildItem -Recurse -File dist | Select-String -Pattern 'sb_publishable_'
   ```
   Esperado: presente solo en el bundle del backoffice (es pública); ningún `service_role`.
5. Revisar CSP y cabeceras en `dist/_headers` de ambos sitios.
6. Ejecutar `npm audit --omit=dev` en ambos repos y reportar; no aplicar `audit fix` automático.

**Verificación:** los cinco puntos anteriores pasan; cualquier hallazgo se corrige antes del commit.
**Commit:** `chore(security): harden headers and verify bundles`.

### Fase 7 — Documentación y despliegue (T9)

#### T9.1 READMEs y operación

**Archivos:** `nexventa-marketplace/README.md`, `nexventa-backoffice/README.md`, `nexventa-marketplace/docs/OPERATIONS.md`.

**Contenido mínimo:**

1. Arquitectura y separación del sistema privado.
2. Requisitos (Node 24, npm 11).
3. Variables de entorno por app y por función, con cuáles son públicas y cuáles secretas.
4. Cómo crear el usuario admin y restablecer su contraseña desde Supabase.
5. Cómo aplicar migraciones (`supabase link`, `db push`), ejecutar el test RLS y desplegar funciones.
6. Cómo crear el bucket y las políticas (ya van en la migración).
7. Cómo construir y probar en local (fixture, tests, E2E).
8. Configuración exacta de Cloudflare Workers para ambos proyectos (Workers Builds, build/deploy commands, assets, env, deploy hook, `_headers`, fallback SPA).
9. Rollback: `git revert`, rollback de Cloudflare Workers, migración `down` solo con autorización.
10. Operación: publicar cambios, qué hacer si el rebuild falla, cómo verificar el feed, cómo limpiar imágenes huérfanas (manual y autorizado).

**Verificación:** un lector sin esta conversación puede reproducir el despliegue.
**Commit:** `docs: document setup, deploy and operations`.

#### T9.2 G5 — Cloudflare Workers del marketplace

**Gate:** G5 (requiere `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` y el build token de Workers Builds).
**Pasos:**

1. Crear el Worker `nexventamarketplace` con assets estáticos y conectarlo mediante Workers Builds a `danysDeveloper/NexVentaMarketplace`, rama `main`.
2. `wrangler.jsonc`: assets `./dist`, `not_found_handling: "404-page"`. Build command `npm run build`; deploy command `npx wrangler deploy`.
3. Variables: `MARKETPLACE_FEED_URL`, `MARKETPLACE_BUILD_KEY` (secreta), `PUBLIC_SITE_URL`.
4. Crear el deploy hook del Worker y guardarlo en `.secrets/deploy.env` como `CLOUDFLARE_DEPLOY_HOOK_URL` (sin imprimirlo).
5. `public/_headers` ya existe en el storefront con `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` y CSP:
   `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`.
   `'unsafe-inline'` se limita al JSON-LD y al estilo inline de build; no hay HTML de usuario sin escapar.
6. Primer build/deploy; verificar `https://nexventamarketplace.danyswebdeve.workers.dev` (200, catálogo vacío, sin errores de consola) y que las cabeceras CSP se aplican.
7. Verificar que el build llamó al feed y que `dist` no contiene la build key.

**Verificación:** el sitio responde, las cabeceras se aplican y el deploy hook existe.
**Commit:** no.

#### T9.3 G5 — Cloudflare Workers del backoffice

**Gate:** G5.
**Pasos:**

1. Crear el Worker `nexventa-backoffice` con assets estáticos y conectarlo mediante Workers Builds a `danysDeveloper/NexVentaBackoffice`, rama `main`.
2. `wrangler.jsonc`: assets `./dist/backoffice/browser`, `not_found_handling: "single-page-application"`. Build command `npm run build`; deploy command `npx wrangler deploy`.
3. Variables: `SUPABASE_URL`, `SUPABASE_ANON_KEY` (publishable).
4. `public/_headers` ya existe con `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` y CSP:
   `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://lxiomidrlsyrsybwbjaq.supabase.co; font-src 'self'; connect-src 'self' https://lxiomidrlsyrsybwbjaq.supabase.co; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`.
   `style-src 'unsafe-inline'` es necesario porque Angular inyecta estilos de componentes; `img-src blob:` cubre las previsualizaciones locales de imágenes.
5. No usar `/* /index.html 200` en `_redirects`: en Workers static assets los redirects se aplican antes de los assets y romperían JS/CSS. El fallback SPA vive en `wrangler.jsonc`.
6. Deploy; verificar login, una ruta profunda (devuelve `index.html`), CSP y ausencia de `service_role`.

**Verificación:** login carga en `https://nexventa-backoffice.danyswebdeve.workers.dev`; la ruta profunda funciona; no hay violaciones CSP en consola.
**Commit:** no.

#### T9.4 G3/G5 — Desplegar `marketplace-rebuild`

**Gate:** G3 y G5.
**Pasos:**

1. Añadir `CLOUDFLARE_DEPLOY_HOOK_URL` a `supabase/.env.functions`.
2. Añadir el origen del backoffice a `BACKOFFICE_ORIGINS` (producción y `http://localhost:4200`).
3. Fijar secretos y desplegar:
   ```powershell
   npx supabase secrets set --project-ref $env:SUPABASE_PROJECT_REF --env-file supabase/.env.functions
   npx supabase functions deploy marketplace-rebuild --project-ref $env:SUPABASE_PROJECT_REF
   ```
4. Verificar 401 sin JWT y 403 con el usuario E2E.
5. No ejecutar el 202 con el owner hasta G7.

**Verificación:** 401/403 correctos; el hook no se expone.
**Commit:** no.

#### T9.5 G7 — Smoke de extremo a extremo

**Gate:** G7.
**Pasos:**

1. Entrar al backoffice con el owner.
2. Configurar WhatsApp real del negocio (no el fixture `5355555555`).
3. Crear una categoría y un producto con precio e imagen; publicar.
4. Pulsar `Publicar cambios`; esperar el build de Cloudflare.
5. Verificar en el storefront: home con textos configurados, categoría, ficha, búsqueda, WhatsApp correcto, sitemap.
6. Verificar el rate limit: segunda solicitud inmediata devuelve 429.
7. Despublicar el producto, publicar cambios, verificar que desaparece tras el build.
8. Ejecutar AXE y overflow en las páginas tocadas.
9. Registrar evidencia (sin secretos) en el README o en el log.

**Verificación:** el ciclo completo funciona y el producto de prueba se retira o se deja como primer producto real, según indique el usuario.
**Commit:** no.

### Fase 8 — Aislamiento y cierre (T10)

#### T10.1 Verificar aislamiento

**Pasos:**

1. Confirmar que el Supabase nuevo solo tiene tablas `marketplace_*`, `storage.*`, `auth.*`; ninguna `products`, `offers`, `suppliers`, `settings` (privada) ni `imports`.
2. Confirmar que ningún repo nuevo referencia el proyecto `bfvtnghhoduyzsqewebh`, su URL o sus claves.
3. Confirmar que el marketplace antiguo no se desplegó y que el sistema privado no se tocó:
   ```powershell
   git -C 'C:\Users\DanysDev\.local\share\opencode\worktree\93e4a5\nexventa-marketplace' status --short
   ```
   Solo deben aparecer los cambios previos conocidos; no se revierten ni se commitean.
4. Confirmar que el catálogo nuevo empezó vacío y que el fixture solo vive en tests.
5. Confirmar que `.secrets/` no está versionado en ninguno de los dos repos.

**Verificación:** los cinco puntos anteriores pasan.
**Commit:** no.

#### T10.2 Cerrar el traspaso

**Pasos:**

1. Actualizar este documento con el estado final y los enlaces a los repos, Cloudflare y Supabase (sin secretos).
2. Copiar el documento final a `nexventa-marketplace/docs/plans/`.
3. Entregar al usuario: URLs, credenciales locales (ruta de `.secrets/deploy.env`, sin imprimir), procedimiento de contraseña y pendientes.
4. No borrar el marketplace antiguo ni sus archivos.

**Verificación:** el usuario puede operar el backoffice y el storefront sin esta conversación.
**Commit:** `docs: record standalone marketplace handoff`.

### Mapa tarea → spec

| Tarea | Specs       | Entregable                                    |
| ----- | ----------- | --------------------------------------------- |
| T1    | S1, S8, S13 | Storefront copiado, compilando y con E2E      |
| T2    | S2, S9      | Migración, RLS, Storage y test de aislamiento |
| T3    | S2, S7, S9  | `marketplace-feed` y `marketplace-rebuild`    |
| T4    | S3, S10     | Angular, Cobalt, auth, dominio                |
| T5    | S4, S5, S6  | Categorías, productos, imágenes y ajustes     |
| T6    | S7          | Estado de publicación y rebuild               |
| T7    | S6, S8      | Feed con `site` y textos configurables        |
| T8    | S10, S11    | Vitest, Playwright, AXE, responsive           |
| T9    | S11, S12    | READMEs, Cloudflare y smoke                   |
| T10   | S13         | Aislamiento y cierre                          |

### Criterios de aceptación finales

- [x] S1: ambos repos compilan sin imports del repo actual.
- [x] S2: el Supabase nuevo solo contiene objetos `marketplace_*` y Storage.
- [x] S3: sin sesión no se entra; registro desactivado; RLS bloquea a terceros.
- [x] S4: categorías con slug estable, renombrar y reordenar; sin borrado con productos.
- [x] S5: publicaciones con precio único y hasta 5 imágenes; publicar/despublicar.
- [x] S6: WhatsApp, nombre, home y SEO editables y reflejados tras el build.
- [x] S7: publicar exige precio, categoría y WhatsApp; rebuild solo con cambios pendientes.
- [x] S8: 8/8 E2E públicos, AXE 0, sin overflow.
- [x] S9: `anon` sin acceso; bucket privado; sin `service_role` en bundles.
- [x] S10: Hallmark Cobalt, stamp, sloplint sin FAIL, AXE 0.
- [x] S11: Vitest, Playwright y RLS verdes; build falla limpio.
- [x] S12: README reproducible; Cloudflare y Supabase documentados.
- [x] S13: catálogo nuevo vacío; marketplace antiguo congelado y no desplegado.

### Riesgos operativos del plan

| Riesgo                                               | Mitigación                                                                                         |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| El CLI de Supabase no está instalado o falla el link | Usar `npx supabase@latest`; si falla, aplicar el SQL por Management API y documentar la diferencia |
| Cloudflare no tiene credenciales                     | T9 queda bloqueado; T1–T8 pueden completarse y verificarse en local                                |
| El usuario E2E toca datos del owner                  | RLS por `user_id` + limpieza por service role solo de las filas del usuario E2E                    |
| Un rebuild se dispara en pruebas                     | E2E no pulsa `Publicar cambios`; el 202 solo se prueba en G7                                       |
| La contraseña del admin se pierde                    | Está en `.secrets/deploy.env`; se restablece desde Supabase y se documenta                         |
| El build del storefront falla por una imagen         | `prepare-feed` falla antes de escribir el feed; Cloudflare conserva el despliegue anterior         |

## Estado final y traspaso (2026-12-11)

**Estado:** plan completado. T1–T10 ejecutadas; G0–G7 ejecutados y verificados en producción. El marketplace nuevo está operativo, aislado del sistema privado y documentado para operarlo sin esta conversación.

### Enlaces y recursos

| Recurso | Valor |
| --- | --- |
| Storefront | `https://nexventamarketplace.danyswebdeve.workers.dev` |
| Backoffice | `https://nexventa-backoffice.danyswebdeve.workers.dev` |
| Repo storefront (público) | `https://github.com/danysDeveloper/NexVentaMarketplace` |
| Repo backoffice (privado) | `https://github.com/danysDeveloper/NexVentaBackoffice` |
| Supabase | proyecto `nexventa-marketplace`, ref `lxiomidrlsyrsybwbjaq`, región `us-east-2` |
| Functions | `marketplace-feed` v4 `ACTIVE` (`verify_jwt=false`) y `marketplace-rebuild` v4 `ACTIVE` (`verify_jwt=true`) |
| Cloudflare Workers | `nexventamarketplace` y `nexventa-backoffice`; sin proyectos de Pages |
| Secretos locales | `nexventa-marketplace/.secrets/deploy.env` (ignorado; no se imprime) |
| Operación | `nexventa-marketplace/docs/OPERATIONS.md`; README de cada repo |

### Datos de producción

- 0 publicaciones, 0 imágenes y 0 objetos en Storage.
- 1 categoría: `Hogar` (`a29605c1-aaf3-48ff-a3ea-d082ad114277`, slug `hogar`).
- 1 fila de ajustes con WhatsApp `5355648133`.
- El producto y la imagen de prueba de G7 se borraron con autorización explícita; no quedan datos de prueba.

### Verificación final

- Storefront: `npm test` 52/52; `npm run e2e:marketplace` 8/8 con AXE 0; `npm run test:functions` 34/34; `npm run typecheck:functions` sin errores; `npm run verify:build` OK.
- Backoffice: `npm test` 197/197; `npm run e2e` 13/13; AXE 0; sin overflow horizontal a 375/768/1024/1440.
- RLS: `marketplace RLS OK`; `anon` sin grants ni acceso; bucket privado de 8 MB.
- G7: publicar devolvió 202 y el build terminó en `success`; la segunda solicitud devolvió 429; despublicar devolvió 202 y el producto desapareció del storefront y del sitemap (22/22 comprobaciones).
- Aislamiento: en `public` solo existen tablas `marketplace_*`; el ref del proyecto antiguo `bfvtnghhoduyzsqewebh` solo aparece en este documento de plan, no en código ni configuración; Cloudflare solo tiene los dos Workers nuevos; el fixture no está en `dist`; `.secrets/` no está versionado en ninguno de los dos repos; el worktree del marketplace antiguo conserva solo sus cambios previos conocidos y no se tocó.

### Commits y push pendiente

- Marketplace: `d14c62e` (`fix(rebuild): update settings row instead of upserting`), `d071c99` (`docs: document setup, deploy and operations`) y el commit de este handoff (`docs: record standalone marketplace handoff`). La rama `main` queda 3 commits por delante de `origin/main`.
- Backoffice: `3dd75c9` (`docs: document setup, deploy and operations`). La rama `main` está 1 commit por delante de `origin/main`.
- **No se ha hecho push.** Publicar estos commits requiere autorización explícita (G4); hasta entonces, el remoto no incluye el arreglo del rebuild ni la documentación.

### Cómo operar

1. Entrar al backoffice con el admin `nexventasagency@gmail.com`.
2. Crear o editar categorías, publicaciones, imágenes o ajustes y guardar.
3. Pulsar **Publicar cambios** y esperar al build de Cloudflare Workers.
4. Verificar el storefront y el feed según `docs/OPERATIONS.md`.
5. Si se pierde la contraseña, restablecerla desde Supabase y actualizar `.secrets/deploy.env`; el procedimiento está en `docs/OPERATIONS.md`, sección 4.

### Limitaciones conocidas

- El CLI de Supabase se cuelga en este host; la migración y las funciones se aplicaron por la Management API. El procedimiento canónico con CLI y la alternativa están documentados.
- `npm run format:check` del backoffice falla en 15 archivos preexistentes (incluido `angular.json`); no forma parte de los criterios de aceptación y no se tocó para evitar cambios ajenos al plan.

### Pendientes fuera de este plan (requieren autorización explícita)

- Borrar el proveedor `PRUEBA T11 - borrar` (`b69813f7-670a-4784-9cf6-d02da73b2134`) del sistema privado.
- Confirmar `cup_per_usd = 970`.
- Cambiar la contraseña temporal del admin.
- Borrar `C:\Users\DanysDev\Desktop\nexventa-acceso.txt`.
- Hacer push de los commits pendientes de ambos repos.

## Log

L1. Petición original: «ese marketplace que estamos haciendo lo podemos separar del sistema privado y hacerle un backoffice para el donde yo le pueda ir poniendo los productos a publicar y todas las cosas que yo quiera modificar desde el backoffice?»

L2. El usuario confirmó: backoffice sin relación con el sistema privado; solo para su negocio; control total del marketplace.

L3. El usuario eligió la Opción A (backoffice propio + Supabase exclusivo) y la estructura de dos repos: `NexVentaMarketplace` para el storefront y `NexVentaBackoffice` para la administración. El sistema privado queda pausado.

L4. El usuario confirmó precio único, catálogo vacío, MVP sin branding avanzado y el tema Hallmark Cobalt.

L5. Prerrequisitos pendientes: proyecto Supabase nuevo (`SUPABASE_ACCESS_TOKEN`, `project_ref`), usuario admin y `MARKETPLACE_OWNER_ID`, credenciales de Cloudflare y autorización para push, migraciones y despliegues.

L6. Proyecto Supabase `nexventa-marketplace` (ref `lxiomidrlsyrsybwbjaq`, región `us-east-2`) verificado como `ACTIVE_HEALTHY` y vacío (0 tablas, 0 políticas). Credenciales guardadas en `.secrets/deploy.env` sin imprimirlas: URL, access token, project ref, contraseña de base de datos, claves `anon`, `service_role`, `publishable` y `secret`.

L7. El usuario aprobó el diseño y las cinco decisiones técnicas pendientes: Angular 22 standalone, auth email/password, Cloudflare Pages, nombres `nexventa-marketplace`/`nexventa-backoffice` y copia/congelación del marketplace actual. Email del admin: `nexventasagency@gmail.com`. Los gates G1–G7 siguen pendientes de autorización explícita.

L8. Plan de ejecución escrito el 2026-12-08 con fases 0–8, tareas T0.1–T10.2, gates G0–G7, registro de variables, DDL de la migración, contratos de las Edge Functions, pantallas del backoffice, pruebas, documentación y criterios de aceptación. Pendiente de aprobación; no se ha creado ningún repo local, usuario Auth, migración ni despliegue.

L9. G0 aprobado el 2026-12-08: implementación local y commits locales autorizados. WhatsApp real recibido: `+5355648133` (dígitos `5355648133`). G1–G7 siguen pendientes de autorización expresa. Los remotos no estaban vacíos: ambos tienen un commit inicial con `LICENSE`, así que T0.2 clona en lugar de inicializar y T4.1 hará lo mismo con el repo privado.
