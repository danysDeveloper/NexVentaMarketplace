# Portada editorial de NexVenta — Plan de implementación

> **Para quien ejecute:** REQUIRED SUB-SKILL: usa `superpowers:subagent-driven-development` con revisión por tarea. Los pasos usan casillas. **No ejecutar todavía:** el documento está en estado propuesto y la migración no se ha aplicado.

**Goal:** convertir el prototipo aprobado de portada en la portada real del marketplace, con secciones y banners gestionables desde el backoffice, orden global, cintillos por categoría, barra de categorías en la cabecera y filtros en el catálogo.

**Architecture:** el backoffice escribe bloques de portada en Supabase; la Edge Function `marketplace-feed` los publica como un campo opcional `home` del feed; el build de Astro descarga las imágenes de banner, genera los QR y produce la home estática. Las categorías siguen siendo automáticas y los banners se intercalan con las secciones mediante un único orden.

**Tech Stack:** Astro 7, TypeScript estricto, Supabase (PostgreSQL + RLS + Storage), Edge Functions en Deno, Angular 22 con signals, Vitest, Playwright, `qrcode@1.5.4`.

**Spec:** este documento y el prototipo aprobado en `src/pages/prototipo/index.astro`, `src/pages/prototipo/[slug].astro`, `src/components/PrototypeAffiliateBanner.astro`, `src/components/PrototypeProductCard.astro` y `src/styles/prototipo.css`.

---

## Estado, riesgo y rollback

**Status:** propuesto — pendiente de aprobación (G0). La migración está escrita pero **no aplicada**.

**Risk:** critical. La migración crea tablas nuevas, el contrato del feed público cambia de forma aditiva, el backoffice gana pantallas nuevas y la portada de producción cambia. No se modifican filas existentes ni se borran datos.

**Rollback:**
- Código: `git revert` del commit de cada repositorio. Cloudflare Workers conserva el despliegue anterior.
- Base de datos: dejar aplicada la migración aditiva es el rollback preferido; el código anterior ignora las tablas nuevas. Ejecutar `0002_marketplace_home.down.sql` **solo con autorización explícita**; elimina la configuración editorial y no borra las imágenes de banner, que quedan huérfanas en `marketplace-images`.
- Contenido: un bloque se desactiva, no se borra desde la interfaz. No hay `DELETE` sobre `marketplace_home_blocks`.
- No se toca el sistema privado ni `nexventa-acceso.txt`.

**Puertas de autorización:**
- **G0:** aprobar este plan y la migración. No autoriza nada más.
- **G1:** aplicar `0002_marketplace_home.sql` en Supabase. Requiere autorización explícita y separada.
- **G2:** desplegar la Edge Function `marketplace-feed`.
- **G3:** desplegar el storefront.
- **G4:** desplegar el backoffice.

Orden obligatorio de despliegue: **G1 → G2 → G3 → G4**. Un backoffice nuevo contra una base sin migrar no carga la portada; una función nueva contra una base sin migrar devuelve error. El storefront y el backoffice antiguos siguen funcionando con la migración aplicada.

---

## Restricciones globales

- Responder y documentar en español.
- Precio único en USD; compra coordinada por WhatsApp; sin carrito, pagos ni registro de compradores.
- El marketplace es independiente del sistema privado. No se migran datos ni se toca el proyecto antiguo.
- No hacer `push`, deploy ni aplicar migraciones sin autorización explícita.
- No borrar el prototipo ni sus componentes: queda como referencia visual en `/prototipo`.
- TypeScript estricto; sin `any`; Angular sin `standalone: true`, sin `OnPush` explícito, sin `ngClass`, sin `ngStyle`, sin `CommonModule`.
- Signals para estado; `input()`, `output()` y `model()` en componentes; `inject()` en servicios.
- AXE sin violaciones y WCAG AA: foco visible, contraste, nombres accesibles, navegación por teclado.
- Movimiento sutil solo con `@media (prefers-reduced-motion: no-preference)`; animar únicamente `opacity`, `translate` y `scale`.
- Sin desbordamiento horizontal en móvil.
- Máximo **8 productos por sección** y máximo **40 bloques activos** en la portada. Los bloques inactivos se conservan y no consumen cupo: desactivar uno libera espacio para crear otro.
- La comisión de un banner es privada: no se selecciona en el feed, no se muestra en el storefront y no se registra en logs.
- Los enlaces de afiliado usan `https://`, `target="_blank"` y `rel="sponsored noopener noreferrer"`.
- Las imágenes de banner usan JPEG, PNG o WebP, máximo 8 MB, y viven en `marketplace-images/<user_id>/home-banners/`.

## Review Focus

Los cinco puntos que más fácilmente romperían la portada o la seguridad, y dónde se prueban:

1. **Feed antiguo sin `home`:** debe seguir parseando y producir una portada con cintillos y el fallback de últimos productos. Prueba en `src/lib/feed.spec.ts` y `src/lib/home.spec.ts`.
2. **Productos no publicados o secciones vacías:** no deben aparecer en el feed ni dejar cintillos editoriales vacíos. Prueba en `supabase/functions/marketplace-feed/feed.spec.ts`.
3. **Fuga de comisión o rutas de Storage:** `commission_usd` e `image_path` nunca deben llegar al feed público. Pruebas en el builder de la función y en el parser.
4. **Estado de publicación:** crear, editar, activar, desactivar, reordenar o cambiar productos de una sección debe marcar «pendiente». Pruebas en `marketplace-rebuild.spec.ts` y `shell.spec.ts`.
5. **Móvil y teclado:** la barra de categorías y los rieles no deben desbordar la página; el orden se cambia con botones, no solo arrastrando. Pruebas E2E y AXE.

---

## 1. Decisiones de diseño aprobadas para este plan

1. **Una tabla de bloques, no dos.** `marketplace_home_blocks` contiene secciones y banners discriminados por `kind`. Así el orden global y la activación son una sola fila y una sola operación. Los productos de una sección viven en `marketplace_home_block_listings`.
2. **Secciones personalizadas.** El dueño crea el título, el subtítulo y elige hasta 8 productos publicados. No hay una lista fija de «Más vendidos / Nuevos / En tendencia».
3. **Banners independientes.** Se intercalan con las secciones en el mismo orden global. Tienen marca, titular, descripción, imagen, enlace de afiliado, comisión privada, etiqueta «Publicidad» y CTA fijo «Ir a la tienda».
4. **Cintillos por categoría automáticos.** Se generan desde `categories` y `listings`, en el orden de categorías. Van después de los bloques manuales. Muestran hasta 8 productos y «Ver todos».
5. **QR real en el build.** `prepare-feed` genera un SVG por banner desde el enlace de afiliado con `qrcode`. No se envía JavaScript de QR al navegador ni se usa un servicio externo.
6. **Comisión solo en backoffice.** El feed no selecciona la columna; el builder no la incluye. La etiqueta «Publicidad» es visible siempre.
7. **Desactivar en lugar de borrar.** La interfaz no ofrece borrar bloques. No hay `DELETE` en la tabla de bloques; así no se pierde contenido por accidente y el estado de publicación sigue siendo fiable.
8. **Filtros en cliente con mejora progresiva.** El catálogo completo se renderiza en el HTML. Los filtros leen y escriben parámetros de URL (`q`, `min`, `max`, `orden`) y actualizan el DOM; sin JavaScript, todo el catálogo sigue visible.
9. **Fallback de portada.** Si no hay bloques manuales y hay productos, se muestra «Últimos productos» con los 8 más recientes antes de los cintillos. Si no hay productos, se muestra el estado vacío actual.
10. **Contrato aditivo.** `home` es opcional al leer el feed. Un feed antiguo se interpreta como `{ blocks: [] }`; un storefront antiguo ignora `home`. Esto permite desplegar en el orden G1 → G4.

---

## 2. Specs

### S1. Secciones editoriales gestionables

El dueño puede crear una sección con título y subtítulo, elegir hasta 8 productos publicados, ordenarlos, activarla o desactivarla, y editarla después.

**Acceptance:**
- `save_marketplace_home_section` crea o actualiza la sección y sus productos en una sola transacción.
- El título admite 1–80 caracteres; el subtítulo, hasta 200; los productos deben pertenecer al dueño; no se admiten duplicados; máximo 8.
- El backoffice muestra «Nueva sección», edita, reordena productos, activa/desactiva y guarda.
- Un test de dominio rechaza título vacío, subtítulo largo, 9 productos y duplicados.

### S2. Banners de afiliados gestionables

El dueño puede crear un banner con marca, titular, descripción, imagen, enlace de afiliado, comisión estimada y estado.

**Acceptance:**
- Campos: marca 1–60, titular 1–120, descripción ≤240, URL `https://` ≤2048, imagen JPEG/PNG/WebP ≤8 MB, alt ≤200, comisión ≥0 o vacía.
- El CTA visible es siempre «Ir a la tienda» y la etiqueta «Publicidad» aparece siempre.
- La comisión solo se ve en el backoffice; el feed público no la contiene.
- Al reemplazar la imagen se sube la nueva, se actualiza la fila y solo después se elimina la anterior; si falla la fila, se elimina la nueva.

### S3. Orden global de la portada

Secciones y banners comparten un orden único editable con «Subir» y «Bajar».

**Acceptance:**
- `reorder_marketplace_home_blocks` exige exactamente todos los bloques del dueño, sin parciales ni ajenos.
- La portada pública respeta el orden de los bloques activos.
- Los botones de los extremos están deshabilitados; el cambio se anuncia con `aria-live`.
- Reordenar toca `updated_at` y marca la publicación como pendiente.

### S4. Contrato público del feed

El feed añade un campo opcional `home` con bloques.

**Acceptance:**
- `home` ausente ⇒ `{ blocks: [] }`.
- Sección pública: `{ kind: "section", title, subtitle, listings: ["NV-0001", ...] }`, máximo 8 referencias, existentes y sin duplicados.
- Banner público: `{ kind: "banner", brand, headline, description, url, image_url, image_alt }`.
- El feed no contiene `commission_usd`, `image_path`, `user_id`, `storage_path` ni claves privadas.
- Tests cubren feed antiguo, feed nuevo, referencias desconocidas, duplicados, URL inválida y exceso de bloques.

### S5. Portada real

La home usa el diseño aprobado con datos reales.

**Acceptance:**
- Hero con `hero_title`, `hero_subtitle`, buscador hacia `/productos?q=` y mosaico con hasta 4 productos recientes con imagen.
- Bloques manuales activos en orden; después, cintillos de todas las categorías con hasta 8 productos y «Ver todos».
- Cada sección manual enlaza «Ver catálogo» a `/productos`.
- Categoría vacía: mensaje «Aún no hay productos en esta categoría.» y enlace «Ver todos».
- Sin bloques: fallback «Últimos productos»; sin productos: estado vacío.
- Se conserva la sección «Cómo comprar».

### S6. Barra de categorías en la cabecera

La cabecera incluye una barra estilo Amazon con «Todos» y todas las categorías.

**Acceptance:**
- Visible en todas las páginas, debajo de la navegación principal.
- «Todos» apunta a `/productos`; cada categoría a `/c/<slug>`.
- La página actual se marca con `aria-current="page"`.
- En móvil se desplaza horizontalmente sin desbordar el documento.
- Navegable por teclado y con foco visible.

### S7. Filtros del catálogo

`/productos` y `/c/[slug]` comparten filtros.

**Acceptance:**
- Búsqueda por título o código, sin distinguir mayúsculas ni acentos.
- Precio mínimo y máximo en USD; orden por relevancia, precio ascendente, precio descendente y nombre A–Z.
- Contador `aria-live`, estado vacío con «Limpiar filtros» y botón de limpieza.
- Los parámetros `q`, `min`, `max` y `orden` se leen al cargar y se actualizan en la URL al filtrar.
- Chips de categorías: «Todos» + cada categoría, con estado activo.
- Sin JavaScript, el catálogo completo sigue visible y el formulario hace GET.

### S8. Publicación

Los cambios de portada se publican con el botón global existente.

**Acceptance:**
- Crear, editar, activar, desactivar, reordenar o cambiar productos de una sección actualiza el estado a «pendiente».
- Tras «Publicar cambios», el estado vuelve a «publicado» cuando el rebuild termina.
- Los bloques inactivos y las secciones sin productos publicados no aparecen en la home.
- Tests de `publicationState` incluyen el `updatedAt` de los bloques.

### S9. Seguridad y privacidad

**Acceptance:**
- RLS owner-only en bloques y productos de sección; `anon` sin acceso; `service_role` solo lectura.
- Las imágenes de banner solo pueden vivir bajo `<user_id>/home-banners/`.
- El feed público no expone la comisión ni rutas internas.
- Los enlaces de afiliado son `https`, abren en pestaña nueva y usan `rel="sponsored noopener noreferrer"`.
- La carga de imagen valida MIME y tamaño en el cliente y el bucket mantiene sus límites.

### S10. Accesibilidad, movimiento y responsive

**Acceptance:**
- AXE: 0 violaciones en `/`, `/productos` y `/c/electrodomesticos`.
- `prefers-reduced-motion: reduce` deja todo visible y sin animaciones.
- Sin desbordamiento horizontal en 360 px, 768 px y 1280 px.
- Imágenes con `width`/`height`, `loading="lazy"` salvo el hero, y `decoding="async"`.
- Rieles con `scroll-snap` y scroll horizontal nativo.

---

## 3. Contrato del feed

### 3.1 Feed público nuevo

```json
{
  "generated_at": "2026-12-12T12:00:00.000Z",
  "whatsapp": "5355648133",
  "site": { "store_name": "NexVenta", "hero_title": "…", "hero_subtitle": "…", "seo_title": "…", "seo_description": "…" },
  "categories": [],
  "listings": [],
  "home": {
    "blocks": [
      {
        "kind": "section",
        "title": "Más vendidos",
        "subtitle": "Los favoritos de la casa.",
        "listings": ["NV-0001", "NV-0003"]
      },
      {
        "kind": "banner",
        "brand": "Tienda aliada",
        "headline": "Equipa tu cocina con descuento",
        "description": "Beneficio exclusivo para clientes de NexVenta.",
        "url": "https://tienda.example/oferta",
        "image_url": "https://…/banner.webp",
        "image_alt": "Cocina equipada de la tienda aliada"
      }
    ]
  }
}
```

- `home` es opcional al leer; el parser devuelve siempre `{ blocks: [] }` si falta.
- Las secciones se identifican por `reference_code`, no por UUID.
- Los bloques se ordenan por `sort_order` y luego por `id` para ser deterministas.
- `buildFeed` omite bloques inactivos y secciones sin productos publicados. Un banner activo con URL o imagen inválida produce `FeedError` (no se publica una portada a medias).
- La comisión no forma parte del contrato.

### 3.2 Feed local del sitio

`prepare-feed` transforma cada banner:

```json
{
  "kind": "banner",
  "brand": "Tienda aliada",
  "headline": "…",
  "description": "…",
  "url": "https://tienda.example/oferta",
  "image": { "local_path": "/media/banners/abc123.webp", "alt": "…", "width": 1200, "height": 700 },
  "qr_path": "/media/banners/qr-abc123.svg"
}
```

Las secciones conservan `title`, `subtitle` y `listings` (códigos de referencia). `prepare-feed` añade las rutas locales y el QR al conjunto `keep` para que `cleanStaleMedia` no las borre.

---

## 4. Modelo de datos

La migración propuesta está en `supabase/migrations/0002_marketplace_home.sql`; su rollback, en `supabase/migrations/0002_marketplace_home.down.sql`.

### 4.1 `marketplace_home_blocks`

| Columna | Tipo | Regla |
|---|---|---|
| `id` | uuid | PK |
| `user_id` | uuid | FK `auth.users`, cascade |
| `kind` | text | `section` o `banner` |
| `sort_order` | integer | ≥0; único por usuario, deferrable |
| `is_active` | boolean | default true |
| `title`, `subtitle` | text | solo sección; título 1–80, subtítulo ≤200 |
| `brand`, `headline`, `description` | text | solo banner; 1–60, 1–120, ≤240 |
| `affiliate_url` | text | solo banner; `https://`, ≤2048 |
| `image_path` | text | solo banner; `<user_id>/home-banners/…` |
| `image_alt` | text | solo banner; ≤200 |
| `commission_usd` | numeric(12,2) | solo banner; ≥0; privada |
| `created_at`, `updated_at` | timestamptz | `updated_at` con trigger |

La restricción `marketplace_home_blocks_shape` impide mezclar campos de sección y banner. No hay `DELETE` para `authenticated`.

### 4.2 `marketplace_home_block_listings`

| Columna | Tipo | Regla |
|---|---|---|
| `block_id` | uuid | FK compuesta al bloque |
| `user_id` | uuid | mismo dueño |
| `listing_id` | uuid | FK compuesta a `marketplace_listings` |
| `sort_order` | integer | 0–7 |
| `created_at` | timestamptz | default now() |

PK `(block_id, listing_id)`, unicidad deferrable `(block_id, sort_order)`, trigger que exige `kind = 'section'` y trigger que toca el `updated_at` del bloque padre.

### 4.3 RPCs

- `save_marketplace_home_section(p_block_id, p_title, p_subtitle, p_is_active, p_listing_ids) returns uuid`: crea si `p_block_id` es nulo; actualiza si no. Valida dueño, título, subtítulo, máximo 8, duplicados y pertenencia de los productos.
- `reorder_marketplace_home_blocks(p_block_ids uuid[])`: exige todos los bloques del usuario, sin parciales ni ajenos; renumera 0..n-1.

### 4.4 RLS y privilegios

- `authenticated`: `select`, `insert`, `update` en bloques; `select`, `insert`, `update`, `delete` en productos de sección. Políticas `auth.uid() = user_id`.
- `anon`: sin acceso.
- `service_role`: solo `select` en ambas tablas.
- Storage: se reutiliza el bucket privado `marketplace-images` y la política existente; las rutas nuevas son `<user_id>/home-banners/<uuid>.<ext>`.

---

## 5. Backoffice

### 5.1 Rutas y navegación

- `/portada` — gestor y vista previa.
- `/portada/seccion/nueva` — editor de sección nueva.
- `/portada/seccion/:id` — editor de sección existente.
- `/portada/banner/nuevo` — editor de banner nuevo.
- `/portada/banner/:id` — editor de banner existente.
- Elemento «Portada» en la navegación, antes de «Productos».

### 5.2 Gestor `/portada`

- Cabecera «Portada» y texto: «Ordena las secciones y banners que se publican en la portada.»
- Botones «Nueva sección» y «Nuevo banner».
- Lista ordenada de bloques con etiqueta «Sección» o «Banner», título/marca, estado «Activa»/«Inactiva», botones «Subir», «Bajar», «Editar», «Activar»/«Desactivar».
- Estados vacíos y anuncios `aria-live`.
- Aviso: «Los cambios se publican al pulsar «Publicar cambios».»
- Vista previa aproximada: bloques activos en orden, productos y banners; nota de que los cintillos por categoría son automáticos.
- Sin botón de borrar. Desactivar es la acción destructiva máxima.

### 5.3 Editor de sección

- Campos: título, subtítulo, activa.
- Selector de productos publicados con búsqueda; máximo 8; lista de seleccionados con «Subir», «Bajar» y «Quitar».
- Si no hay productos publicados: «Publica productos para poder añadirlos a una sección.»
- Guardar llama a `saveHomeSection`; cancelar vuelve a `/portada`.
- Errores inline y resumen accesible.

### 5.4 Editor de banner

- Campos: marca, titular, descripción, URL de afiliado, alt de imagen, comisión estimada (USD), activo.
- Imagen: subir/reemplazar, vista previa, formatos JPEG/PNG/WebP, máximo 8 MB.
- CTA fijo mostrado como texto: «Ir a la tienda».
- Aviso: «La etiqueta «Publicidad» se muestra siempre. La comisión solo se ve en el backoffice.»
- Guardar sube la imagen si hace falta y guarda la fila; cancelar vuelve a `/portada`.
- Error de URL: «El enlace debe empezar por https://».
- Error de imagen ausente en creación: «Añade una imagen para el banner.»

### 5.5 Servicio de datos

`MarketplaceStore` añade:

```ts
readonly homeBlocks = signal<readonly MarketplaceHomeBlock[]>([]);
saveHomeSection(id: string | null, draft: HomeSectionDraft): Promise<void>;
saveHomeBanner(id: string | null, draft: HomeBannerDraft, image: File | null): Promise<void>;
setHomeBlockActive(id: string, active: boolean): Promise<void>;
reorderHomeBlocks(ids: readonly string[]): Promise<void>;
```

- `loadAll` consulta los bloques con sus productos y firma las imágenes de banner en una sola llamada a `createSignedUrls`.
- Las secciones llaman al RPC; los banners insertan/actualizan la fila y gestionan la imagen con rollback.
- Tras cada mutación se actualiza el signal y `updatedAt` para el estado de publicación.

---

## 6. Storefront

### 6.1 Home

- Hero: `hero_title`, `hero_subtitle`, buscador `action="/productos"` con `name="q"`, placeholders «Busca productos», y ventajas «Precios en USD», «Compra por WhatsApp», «Tiendas aliadas con enlace directo».
- Mosaico decorativo: hasta 4 productos recientes con imagen; si no hay, se omite.
- Bloques manuales: secciones y banners en orden.
- Fallback sin bloques: «Últimos productos» con los 8 más recientes.
- Cintillos por categoría: todas las categorías, hasta 8 productos, contador y «Ver todos».
- Estado vacío, «Cómo comprar» y CTA final.
- Estilos y movimiento en `src/styles/home.css`; se reutilizan tokens Hallmark Cobalt.

### 6.2 Cabecera

`SiteHeader.astro` añade la barra de categorías. En `/productos`, «Todos» queda activo; en `/c/<slug>`, la categoría correspondiente. En el resto de páginas no hay elemento activo salvo «Productos» en la navegación principal.

### 6.3 Catálogo

- `/productos`: título «Todos los productos», chips, filtros y rejilla completa.
- `/c/[slug]`: título de la categoría, chips, filtros, rejilla y enlace de vuelta.
- Cada tarjeta lleva `data-title`, `data-code`, `data-price` y `data-published`.
- `src/lib/catalog.ts` contiene las funciones puras `filterCatalog` y `sortCatalog`; `src/scripts/catalog-filters.ts` las aplica al DOM y sincroniza la URL.
- Los filtros no ocultan la rejilla sin JavaScript.

---

## 7. Mapa de archivos

### Marketplace

**Crear**
- `supabase/migrations/0002_marketplace_home.sql`
- `supabase/migrations/0002_marketplace_home.down.sql`
- `supabase/tests/marketplace_home_rls.sql`
- `src/lib/home.ts`
- `src/lib/home.spec.ts`
- `src/lib/catalog.ts`
- `src/lib/catalog.spec.ts`
- `src/lib/qr.ts`
- `src/lib/qr.spec.ts`
- `src/scripts/catalog-filters.ts`
- `src/components/HomeSection.astro`
- `src/components/AffiliateBanner.astro`
- `src/components/HomeCategoryRail.astro`
- `src/components/CategoryChips.astro`
- `src/components/CatalogFilters.astro`
- `src/styles/home.css`
- `src/styles/catalog.css`

**Modificar**
- `supabase/functions/marketplace-feed/feed.ts`
- `supabase/functions/marketplace-feed/index.ts`
- `supabase/functions/marketplace-feed/feed.spec.ts`
- `src/lib/types.ts`
- `src/lib/feed.ts`
- `src/lib/feed.spec.ts`
- `src/lib/site.ts`
- `scripts/prepare-feed.mjs`
- `src/pages/index.astro`
- `src/pages/productos.astro`
- `src/pages/c/[slug].astro`
- `src/components/SiteHeader.astro`
- `fixtures/feed.json`
- `e2e/marketplace.spec.ts`
- `package.json` / `package-lock.json`
- `docs/OPERATIONS.md`

**No tocar**
- `src/pages/prototipo/**`
- `src/prototipo/**`
- `src/components/Prototype*.astro`
- `src/styles/prototipo.css`
- `nexventa-acceso.txt` (fuera del repo)

### Backoffice

**Crear**
- `src/app/core/domain/home.ts`
- `src/app/core/domain/home.spec.ts`
- `src/app/features/home/home-draft.ts`
- `src/app/features/home/home-draft.spec.ts`
- `src/app/features/home/home-manager.ts`
- `src/app/features/home/home-manager.html`
- `src/app/features/home/home-manager.css`
- `src/app/features/home/home-manager.spec.ts`
- `src/app/features/home/home-preview.ts`
- `src/app/features/home/home-preview.html`
- `src/app/features/home/home-preview.css`
- `src/app/features/home/home-section-editor.ts`
- `src/app/features/home/home-section-editor.html`
- `src/app/features/home/home-section-editor.css`
- `src/app/features/home/home-section-editor.spec.ts`
- `src/app/features/home/home-banner-editor.ts`
- `src/app/features/home/home-banner-editor.html`
- `src/app/features/home/home-banner-editor.css`
- `src/app/features/home/home-banner-editor.spec.ts`

**Modificar**
- `src/app/app.routes.ts`
- `src/app/shared/layout/shell.ts`
- `src/app/shared/layout/shell.html`
- `src/app/shared/layout/shell.spec.ts`
- `src/app/core/data/marketplace.ts`
- `src/app/core/data/marketplace.spec.ts`
- `src/app/core/data/marketplace-rebuild.ts`
- `src/app/core/data/marketplace-rebuild.spec.ts`

---

## 8. Tasks

### Task 1: Migración y prueba SQL

**Files:**
- Create: `supabase/tests/marketplace_home_rls.sql`
- Review: `supabase/migrations/0002_marketplace_home.sql`
- Review: `supabase/migrations/0002_marketplace_home.down.sql`

**Interfaces:**
- Produce: tablas `marketplace_home_blocks`, `marketplace_home_block_listings`; RPCs `save_marketplace_home_section`, `reorder_marketplace_home_blocks`.

- [ ] **Step 1: Escribir la prueba de aceptación SQL**

Dos usuarios A/B, transacción con `rollback`. Casos:
- `anon` no puede leer ninguna de las dos tablas.
- A inserta un bloque; B no lo ve.
- B no puede actualizar el bloque de A.
- A no puede añadir un producto de B a una sección.
- `save_marketplace_home_section` rechaza 9 productos, duplicados y bloques de otro dueño.
- `reorder_marketplace_home_blocks` rechaza una lista parcial y un id ajeno.
- El trigger impide añadir productos a un banner.
- La restricción `shape` impide un banner sin imagen o sin URL https.
- Termina con `rollback`; no deja usuarios ni filas.

- [ ] **Step 2: Revisar sintaxis e idempotencia de la migración**

Verificar que se puede aplicar sobre `0001` sin tocar filas existentes, que `touch_updated_at()` ya existe y que los `revoke`/`grant` siguen el patrón de `0001`.

- [ ] **Step 3: Verificar tras G1**

Con autorización explícita, aplicar en Supabase y ejecutar el archivo completo. Esperado: todos los `NOTICE OK`, sin excepciones. Si falla, no continuar con G2.

**Nota:** este task no se completa localmente; su verificación real ocurre en G1.

---

### Task 2: Feed público con `home`

**Files:**
- Modify: `supabase/functions/marketplace-feed/feed.ts`
- Modify: `supabase/functions/marketplace-feed/index.ts`
- Modify: `supabase/functions/marketplace-feed/feed.spec.ts`

**Interfaces:**
- Produce: `FeedHomeBlockRow`, `FeedHomeBlockListingRow`, `FeedHomeBlock`, `FeedHome`.
- Extiende `FeedSource` con `homeBlocks` y `homeBlockListings`; `PublicFeed` con `home`.
- Consume: `signImage(path)`, existente.

- [ ] **Step 1: Escribir los tests que fallan**

En `feed.spec.ts`:
- `buildFeed` con sección activa y dos publicados produce `home.blocks[0]` con los códigos en orden.
- Un producto despublicado no aparece; una sección sin publicados se omite.
- Un banner activo produce `brand`, `headline`, `description`, `url`, `image_url`, `image_alt`.
- Un bloque inactivo se omite.
- El JSON resultante no contiene `commission_usd` ni `image_path`.
- URL http, banner sin imagen y fallo de firma producen `FeedError` con el código esperado.
- Más de 40 bloques activos produce `too_many_blocks`.

- [ ] **Step 2: Verificar que fallan**

Run: `npm run test:functions`
Expected: FAIL por tipos y casos nuevos.

- [ ] **Step 3: Implementar**

- Añadir `commission_usd` al set `PRIVATE_KEYS` de la función.
- Consultar `marketplace_home_blocks` (sin `commission_usd`) y `marketplace_home_block_listings` en el `Promise.all` del handler, filtrando ambos por `ownerId`.
- Construir `home.blocks` en `buildFeed`: ordenar, filtrar activos, resolver secciones contra publicados, firmar imágenes de banner, validar URLs.
- Devolver `home` siempre.

- [ ] **Step 4: Verificar**

Run: `npm run test:functions` y `npm run typecheck:functions`
Expected: PASS, 0 errores de tipos.

---

### Task 3: Contrato del sitio y parser

**Files:**
- Modify: `src/lib/types.ts`
- Modify: `src/lib/feed.ts`
- Modify: `src/lib/feed.spec.ts`
- Modify: `fixtures/feed.json`

**Interfaces:**
- Produce: `FeedHome`, `FeedHomeBlock`, `SiteHome`, `SiteHomeBlock`, `SiteHomeBanner`; `PublicFeed.home`, `SiteFeed.home`.
- `parseFeed` devuelve `home: { blocks: [] }` cuando falta.

- [ ] **Step 1: Escribir tests**

- Feed sin `home` ⇒ `home.blocks` vacío.
- Feed con sección y banner válidos ⇒ se conservan el orden y los campos.
- Referencia desconocida, duplicada o perteneciente a un producto no listado ⇒ error.
- 9 referencias en una sección ⇒ error.
- `url` http, `image_url` inválida o alt >200 ⇒ error.
- 41 bloques ⇒ error.
- Clave `commission` o `commission_usd` ⇒ error de clave privada.
- Data URL de imagen permitida para el fixture.

- [ ] **Step 2: Verificar que fallan**

Run: `npm test -- src/lib/feed.spec.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

- Añadir tipos y `parseHome`.
- Validar referencias contra los `listings` ya parseados.
- Añadir `image_path` y `storage_path` al set de claves privadas del parser del sitio (la función de la Edge usa su propio set y sí selecciona `image_path` internamente).
- Actualizar el fixture con una sección (`NV-0001`, `NV-0003`) y un banner con imagen data URL pequeña, URL https y alt.

- [ ] **Step 4: Verificar**

Run: `npm test -- src/lib/feed.spec.ts`
Expected: PASS.

---

### Task 4: Imágenes de banner, QR y feed local

**Files:**
- Modify: `package.json`, `package-lock.json`
- Create: `src/lib/qr.ts`, `src/lib/qr.spec.ts`
- Modify: `scripts/prepare-feed.mjs`
- Modify: `src/lib/types.ts` (si falta el tipo de imagen local)

**Interfaces:**
- Produce: `bannerQrSvg(url: string): Promise<string>`.
- `prepare-feed` escribe `home.blocks` con `image.local_path`, `image.width`, `image.height`, `image.alt` y `qr_path`.

- [ ] **Step 1: Instalar dependencias**

Run: `npm install qrcode@1.5.4 && npm install -D @types/qrcode@1.5.6`

- [ ] **Step 2: Escribir el test del QR**

`src/lib/qr.spec.ts`:
- `bannerQrSvg('https://example.com/oferta')` devuelve un string que empieza por `<svg`, contiene `viewBox` y no está vacío.
- Dos URLs distintas producen SVG distintos.

Run: `npm test -- src/lib/qr.spec.ts`
Expected: FAIL porque `qr.ts` no existe.

- [ ] **Step 3: Implementar**

- `bannerQrSvg` usa `QRCode.toString(url, { type: 'svg', margin: 0, width: 132, errorCorrectionLevel: 'M', color: { dark: '#0e2145', light: '#f7f1e6' } })`.
- En `prepare-feed`, para cada banner: descargar `image_url` con `downloadImage`, escribir la imagen bajo `/media/banners/<hash>.<ext>`, generar `qr-<hash>.svg` con hash SHA-1 de la URL, añadir ambas rutas a `keep` y construir el bloque local.
- Mantener las secciones tal cual.
- Escribir `home` en `src/data/feed.json`.

- [ ] **Step 4: Verificar**

Run: `npm test -- src/lib/qr.spec.ts` y `npm run build:fixture`
Expected: PASS; `src/data/feed.json` contiene `home.blocks` con rutas locales y QR; los archivos existen en `public/media/banners/`.

---

### Task 5: Portada real

**Files:**
- Create: `src/lib/home.ts`, `src/lib/home.spec.ts`
- Create: `src/components/HomeSection.astro`, `AffiliateBanner.astro`, `HomeCategoryRail.astro`
- Create: `src/styles/home.css`
- Modify: `src/lib/site.ts`
- Modify: `src/pages/index.astro`

**Interfaces:**
- Produce: `resolveHomeBlocks(feed: SiteFeed): readonly ResolvedHomeBlock[]`, `homeBlocks`, `categoryListings(slug, limit)`, `latestWithImages(limit)`.
- Consume: tipos de Task 3 y rutas locales de Task 4.

- [ ] **Step 1: Escribir tests de resolución**

`home.spec.ts`:
- Una sección con códigos existentes devuelve los `SiteListing` en el mismo orden.
- Un código desconocido se descarta sin romper.
- Una sección sin productos resueltos se omite.
- Un banner pasa con su imagen y QR.
- El orden de bloques se conserva.

Run: `npm test -- src/lib/home.spec.ts`
Expected: FAIL.

- [ ] **Step 2: Implementar la home**

- `site.ts` exporta `homeBlocks`, `categoryListings` y `latestWithImages`.
- `HomeSection.astro`: título, subtítulo, enlace «Ver catálogo» y riel de `ProductCard`.
- `AffiliateBanner.astro`: imagen, marca, titular, descripción, QR, «Publicidad», CTA «Ir a la tienda» con `rel="sponsored noopener noreferrer"`. Recibe `position` (`start` en el primer bloque, `end` en el último, `middle` en el resto) y reproduce las variantes del prototipo.
- `HomeCategoryRail.astro`: título, contador, «Ver todos», hasta 8 productos, mensaje de categoría vacía.
- `index.astro`: hero, bloques, fallback, cintillos, estado vacío, «Cómo comprar» y CTA.
- `home.css`: rejilla editorial, rieles con `scroll-snap`, banner y movimiento con `prefers-reduced-motion`.

- [ ] **Step 3: Verificar**

Run: `npm test -- src/lib/home.spec.ts`, `npm run check`, `npm run build:fixture`
Expected: PASS; home generada con secciones, banner, QR y cintillos.

---

### Task 6: Cabecera de categorías y filtros

**Files:**
- Create: `src/lib/catalog.ts`, `src/lib/catalog.spec.ts`
- Create: `src/scripts/catalog-filters.ts`
- Create: `src/components/CategoryChips.astro`, `CatalogFilters.astro`
- Create: `src/styles/catalog.css`
- Modify: `src/components/SiteHeader.astro`
- Modify: `src/pages/productos.astro`, `src/pages/c/[slug].astro`

**Interfaces:**
- Produce: `CatalogItem`, `CatalogFilters`, `filterCatalog(items, filters)`, `sortCatalog(items, order)`.
- Consume: `categories`, `listings`, `listingsByCategory`, `productCountLabel`.

- [ ] **Step 1: Escribir tests de filtros**

`catalog.spec.ts`:
- Busca por título y código, sin acentos ni mayúsculas.
- Aplica mínimo y máximo inclusivos.
- Ordena por precio ascendente/descendente y nombre A–Z.
- Conserva el orden original en relevancia.
- Una combinación sin resultados devuelve `[]`.

Run: `npm test -- src/lib/catalog.spec.ts`
Expected: FAIL.

- [ ] **Step 2: Implementar la barra de categorías**

- `SiteHeader.astro` calcula la categoría activa desde `/c/<slug>`.
- Añade `<nav aria-label="Categorías del catálogo">` con «Todos» y todas las categorías.
- Estilos responsivos con scroll horizontal y `aria-current`.

- [ ] **Step 3: Implementar chips y filtros**

- `CategoryChips.astro`: «Todos» + categorías; recibe `activeSlug`.
- `CatalogFilters.astro`: buscador, mínimo, máximo, orden, limpiar, contador, estado vacío y `<noscript>`.
- `catalog-filters.ts`: lee parámetros, aplica `filterCatalog`/`sortCatalog`, mueve nodos, actualiza contador, estado vacío y URL con `history.replaceState`; `input`/`change` en vivo y `submit` sin recarga.
- `/productos` y `/c/[slug]` añaden `data-*` a cada tarjeta y montan los componentes.

- [ ] **Step 4: Verificar**

Run: `npm test`, `npm run check`, `npm run build:fixture`
Expected: PASS; filtros y chips presentes en ambas páginas.

---

### Task 7: Dominio y validación del backoffice

**Files:**
- Create: `src/app/core/domain/home.ts`, `home.spec.ts`
- Create: `src/app/features/home/home-draft.ts`, `home-draft.spec.ts`

**Interfaces:**
- Produce: `HomeBlockKind`, `MarketplaceHomeBlock`, `HomeSectionDraft`, `HomeBannerDraft`, `HomeDraftProblem`, `HOME_LIMITS`, `sectionDraftFrom`, `bannerDraftFrom`, `sectionProblems`, `bannerProblems`.

```ts
export interface MarketplaceHomeBlock {
  readonly id: string;
  readonly kind: HomeBlockKind;
  readonly sortOrder: number;
  readonly isActive: boolean;
  readonly title: string;
  readonly subtitle: string;
  readonly brand: string;
  readonly headline: string;
  readonly description: string;
  readonly affiliateUrl: string;
  readonly imagePath: string | null;
  readonly imageUrl: string | null;
  readonly imageAlt: string;
  readonly commissionUsd: number | null;
  readonly listingIds: readonly string[];
  readonly updatedAt: string;
}

export const HOME_LIMITS = {
  maxBlocks: 40,
  sectionProducts: 8,
  sectionTitle: 80,
  subtitle: 200,
  brand: 60,
  headline: 120,
  description: 240,
  imageAlt: 200,
  affiliateUrl: 2048,
} as const;
```

- [ ] **Step 1: Escribir tests**

- Sección válida sin problemas.
- Título vacío, >80, subtítulo >200, 9 productos y duplicados producen problemas con el campo correcto.
- Banner válido sin problemas.
- Marca/titular vacíos, descripción >240, URL http, URL >2048, comisión negativa, alt >200 y falta de imagen producen problemas.
- `sectionDraftFrom` y `bannerDraftFrom` mapean todos los campos.

Run: `npm test -- src/app/features/home/home-draft.spec.ts`
Expected: FAIL.

- [ ] **Step 2: Implementar**

- Tipos puros y límites exactos.
- Validación sin dependencias de Angular.

- [ ] **Step 3: Verificar**

Run: `npm test -- src/app/features/home/home-draft.spec.ts`
Expected: PASS.

---

### Task 8: Persistencia de portada en `MarketplaceStore`

**Files:**
- Modify: `src/app/core/data/marketplace.ts`
- Modify: `src/app/core/data/marketplace.spec.ts`

**Interfaces:**
- Produce: `homeBlocks` signal y los métodos de §5.5.
- Consume: RPCs de Task 1, `imageProblem` y `imageExtension` existentes.

- [ ] **Step 1: Escribir tests**

- `loadAll` consulta bloques y firma las imágenes de banner.
- `saveHomeSection(null, draft)` llama al RPC con `p_block_id: null`; con id, con ese id.
- `saveHomeBanner` sube la imagen, inserta/actualiza y elimina la imagen anterior solo tras el éxito. Al crear, usa `nextSortOrder(this.homeBlocks().map((block) => block.sortOrder))`.
- Si falla la fila, elimina la imagen recién subida.
- `reorderHomeBlocks` llama al RPC con todos los ids.
- `setHomeBlockActive` actualiza la fila y el signal.

Run: `npm test -- src/app/core/data/marketplace.spec.ts`
Expected: FAIL.

- [ ] **Step 2: Implementar**

- Añadir `HOME_BLOCK_SELECT` con la relación `marketplace_home_block_listings(listing_id, sort_order)`.
- Añadir la consulta al `Promise.all` de `loadAll` y el mapeo `mapHomeBlockRow`.
- Implementar los métodos con `mapError` y mensajes en español. Tras guardar una sección o un banner, recargar los bloques para obtener `updatedAt` y las URLs firmadas; tras activar o reordenar, actualizar el signal con los datos devueltos o recargar.

- [ ] **Step 3: Verificar**

Run: `npm test -- src/app/core/data/marketplace.spec.ts`
Expected: PASS.

---

### Task 9: Gestor, vista previa, rutas y navegación

**Files:**
- Create: `src/app/features/home/home-manager.*`, `home-preview.*`
- Modify: `src/app/app.routes.ts`
- Modify: `src/app/shared/layout/shell.ts`, `shell.html`, `shell.spec.ts`

**Interfaces:**
- Consume: `MarketplaceStore.homeBlocks`, `reorderHomeBlocks`, `setHomeBlockActive`.
- Produce: rutas de §5.1 y elemento de navegación «Portada».
- `HomePreview` usa `blocks = input.required<readonly MarketplaceHomeBlock[]>()` y `listings = input.required<readonly MarketplaceListing[]>()`.

- [ ] **Step 1: Escribir tests**

- El gestor renderiza los bloques en orden con su tipo y estado.
- Con 40 bloques activos, «Nueva sección» y «Nuevo banner» quedan deshabilitados y se muestra «La portada admite hasta 40 bloques. Desactiva uno para añadir otro.»
- «Subir» y «Bajar» están deshabilitados en los extremos y llaman a `reorderHomeBlocks`.
- «Activar/Desactivar» llama a `setHomeBlockActive` y anuncia el cambio.
- Los enlaces llevan a los editores correctos.
- Estado vacío con «Nueva sección» y «Nuevo banner».
- La vista previa solo muestra bloques activos, en orden.
- El shell incluye «Portada» antes de «Productos».

Run: `npm test -- src/app/features/home/home-manager.spec.ts src/app/shared/layout/shell.spec.ts`
Expected: FAIL.

- [ ] **Step 2: Implementar**

- Componentes, plantillas y CSS con el lenguaje visual existente.
- Rutas lazy y títulos de página.
- Vista previa aproximada con productos y banners.

- [ ] **Step 3: Verificar**

Run: `npm test` y `npm run build`
Expected: PASS.

---

### Task 10: Editores de sección y banner

**Files:**
- Create: `src/app/features/home/home-section-editor.*`, `home-banner-editor.*`

**Interfaces:**
- Consume: `saveHomeSection`, `saveHomeBanner`, `sectionProblems`, `bannerProblems`, `homeBlocks`, `listings`.
- Produce: pantallas de §5.3 y §5.4.

- [ ] **Step 1: Escribir tests**

- Sección: carga una existente, edita título/subtítulo, añade y quita productos, reordena, guarda; con 8 seleccionados el selector bloquea el noveno.
- Sección: un producto ya seleccionado que dejó de estar publicado se muestra con la marca «No publicado», se puede quitar y no se puede volver a añadir.
- Sección nueva: guarda con `id = null`.
- Banner nuevo: exige imagen; muestra error si falta.
- Banner: valida URL, comisión y longitudes; guarda con y sin reemplazo de imagen.
- Ambos: cancelar vuelve a `/portada`; error de guardado visible.

Run: `npm test -- src/app/features/home/home-section-editor.spec.ts src/app/features/home/home-banner-editor.spec.ts`
Expected: FAIL.

- [ ] **Step 2: Implementar**

- Formularios con signals, campos accesibles, resumen de errores y `aria-live`.
- Selector de productos con búsqueda y estado vacío.
- Carga de imagen con vista previa y validación.

- [ ] **Step 3: Verificar**

Run: `npm test` y `npm run build`
Expected: PASS.

---

### Task 11: Estado de publicación

**Files:**
- Modify: `src/app/core/data/marketplace-rebuild.ts`, `marketplace-rebuild.spec.ts`
- Modify: `src/app/shared/layout/shell.ts`, `shell.spec.ts`

**Interfaces:**
- `PublicationSnapshot` añade `homeBlocks: readonly MarketplaceHomeBlock[]`.
- `publicationState` incluye el mayor `updatedAt` de los bloques.

- [ ] **Step 1: Escribir tests**

- Un bloque con `updatedAt` posterior a la última publicación marca «pendiente».
- Sin bloques, el comportamiento actual no cambia.
- Un bloque anterior a la publicación no marca pendiente.
- El shell pasa `homeBlocks` al snapshot.

Run: `npm test -- src/app/core/data/marketplace-rebuild.spec.ts src/app/shared/layout/shell.spec.ts`
Expected: FAIL.

- [ ] **Step 2: Implementar y verificar**

Run: `npm test`
Expected: PASS.

---

### Task 12: E2E, AXE, documentación y verificación final

**Files:**
- Modify: `e2e/marketplace.spec.ts`
- Modify: `docs/OPERATIONS.md`
- Review: `fixtures/feed.json`

- [ ] **Step 1: Ampliar E2E**

- La home muestra la sección del fixture, el banner con «Publicidad», el CTA con `rel="sponsored noopener noreferrer"`, el QR y los cintillos.
- La barra de categorías aparece en `/`, `/productos` y `/c/electrodomesticos`; «Todos» y la categoría activa tienen `aria-current`.
- Filtros en `/productos`: `q`, `min`, `max`, `orden`, contador, URL y limpieza.
- Filtros en `/c/electrodomesticos`: misma mecánica y chips.
- Sin desbordamiento horizontal en 360, 768 y 1280.
- Con `prefers-reduced-motion: reduce`, la sección del fixture y el banner siguen visibles.
- AXE 0 violaciones en `/`, `/productos` y `/c/electrodomesticos`.

- [ ] **Step 2: Documentar**

En `docs/OPERATIONS.md`, añadir:
- Cómo crear, ordenar, activar y llenar secciones.
- Cómo crear banners, formatos de imagen, comisión privada y QR.
- Orden de publicación y estado «pendiente».
- Contrato `home` del feed.
- Rollback: dejar la migración aplicada o ejecutar el down con autorización; imágenes huérfanas.

- [ ] **Step 3: Verificación completa del marketplace**

Run:
```bash
npm run check
npm run build:fixture
npm test
npm run test:functions
npm run typecheck:functions
npm run e2e:marketplace
```
Expected: todo PASS, 0 errores y 0 violaciones AXE.

- [ ] **Step 4: Verificación completa del backoffice**

Run:
```bash
npm test
npm run build
npm run e2e
```
Expected: todo PASS. `format:check` sigue fallando en los 15 archivos preexistentes; no forma parte de la aceptación.

- [ ] **Step 5: Revisión final del diff**

Revisar seguridad, RLS, claves privadas, enlaces, validación de imágenes, accesibilidad y ausencia de cambios en el prototipo o en datos heredados.

---

## 9. Execution Plan

### Fase A — Contrato y build (Tasks 1–4)

1. Escribir y revisar la migración y su prueba SQL.
2. Implementar el feed público y sus tests.
3. Implementar el parser del sitio y el fixture.
4. Implementar imágenes de banner, QR y feed local.

**Checkpoint A:** `npm test`, `npm run test:functions`, `npm run typecheck:functions`, `npm run build:fixture`.

### Fase B — Storefront (Tasks 5–6)

1. Resolver bloques y montar la home.
2. Añadir la barra de categorías y los filtros.

**Checkpoint B:** `npm run check`, `npm run build:fixture`, `npm test`.

### Fase C — Backoffice (Tasks 7–10)

1. Dominio y validación.
2. Persistencia.
3. Gestor, vista previa, rutas y navegación.
4. Editores.

**Checkpoint C:** `npm test`, `npm run build`.

### Fase D — Publicación, E2E y documentación (Tasks 11–12)

1. Integrar el estado de publicación.
2. Actualizar E2E, AXE y OPERATIONS.
3. Ejecutar la verificación completa.

**Checkpoint D:** todos los comandos de Task 12 en verde.

### Fase E — Despliegue (solo con autorización)

1. **G1:** aplicar `0002_marketplace_home.sql` y ejecutar `marketplace_home_rls.sql`.
2. **G2:** desplegar `marketplace-feed`.
3. **G3:** desplegar el storefront.
4. **G4:** desplegar el backoffice.
5. Crear el contenido real en `/portada` y pulsar «Publicar cambios».
6. Verificar la home pública, una categoría y un banner; comprobar que el QR abre el enlace de afiliado.

No se hace `git push` ni deploy en las fases A–D.

---

## 10. Matriz de verificación

| Spec | Evidencia |
|---|---|
| S1 | Tests de `home-draft.spec.ts`, `home-section-editor.spec.ts`; RPC SQL |
| S2 | Tests de `home-draft.spec.ts`, `home-banner-editor.spec.ts`, `marketplace.spec.ts` |
| S3 | Test del RPC SQL, `home-manager.spec.ts`, E2E de orden |
| S4 | `feed.spec.ts` (función y sitio), fixture |
| S5 | `home.spec.ts`, `build:fixture`, E2E de home |
| S6 | E2E de cabecera, AXE |
| S7 | `catalog.spec.ts`, E2E de filtros, AXE |
| S8 | `marketplace-rebuild.spec.ts`, `shell.spec.ts` |
| S9 | `marketplace_home_rls.sql`, tests de feed, revisión de enlaces |
| S10 | AXE, Playwright responsive, revisión de `prefers-reduced-motion` |

---

## 11. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| El backoffice nuevo se despliega antes que la migración y falla al cargar | Orden G1 → G4; la migración es el primer paso |
| La función nueva se despliega antes que la migración y el feed da 500 | Orden G1 → G2; la prueba SQL confirma las tablas |
| Un banner con imagen rota tumba todo el feed | Validación en la base, firma en el build y test de fallo explícito; corregir el banner en backoffice |
| La comisión se filtra al público | No se selecciona en la función; `assertNoPrivateKeys`; tests |
| Un producto se despublica y deja una sección vacía | El builder omite la sección; la home no muestra huecos |
| Reordenar no marca «pendiente» | Trigger de `updated_at` en bloques y productos de sección; tests |
| El QR apunta a una URL maliciosa | Solo `https://`, validación en cliente y base; el destino lo configura el dueño |
| Rollback destructivo | Down solo con autorización; no borra Storage; el rollback preferido es dejar la migración aplicada |
| Desbordamiento móvil | `overflow-x: clip` global, scroll interno en barra y rieles, E2E a 360 px |
| `qrcode` rompe el build | Dependencia fijada, test unitario y build de fixture en cada checkpoint |

---

## 12. Log

**L1.** Convertir el prototipo aprobado de portada en la portada real del marketplace, gestionable desde el backoffice: secciones editoriales, banners de afiliados, orden global, cintillos por categoría, barra de categorías estilo Amazon y filtros. Preparar primero el plan y la migración, sin aplicar cambios.

**L2.** El prototipo fue aprobado visualmente: «me gustan todo los cambios, estan perfectos». Se mantiene como referencia en `/prototipo` y no se elimina.

**L3.** Clasificación: **SDD Critical** por migración de esquema, contrato público del feed, backoffice y producción. G0 pendiente; G1–G4 no autorizadas.

**L4.** La migración propuesta es aditiva y no toca datos existentes. La limpieza heredada sigue en pausa y `nexventa-acceso.txt` permanece intacto.

---

## Apéndice A — Migración propuesta

- `supabase/migrations/0002_marketplace_home.sql`
- `supabase/migrations/0002_marketplace_home.down.sql`

La migración completa es la fuente de verdad del esquema. Resume:

1. Crea `marketplace_home_blocks` con la restricción `shape` y el orden único deferrable.
2. Crea `marketplace_home_block_listings` con máximo 8 posiciones.
3. Añade triggers de `updated_at`, tipo de sección y toque del padre.
4. Crea `save_marketplace_home_section` y `reorder_marketplace_home_blocks`.
5. Activa RLS owner-only y concede solo los privilegios necesarios.

## Apéndice B — Aprobación

Este documento no autoriza G1–G4. Para continuar hace falta:

1. Revisar y aprobar el plan y la migración (G0).
2. Implementar las fases A–D.
3. Autorizar por separado la aplicación de la migración (G1) y cada despliegue (G2–G4).
