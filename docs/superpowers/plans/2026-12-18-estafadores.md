# Plan de ejecución — Sección privada de Estafadores en el backoffice

**Fecha:** 2026-12-18
**Estado:** listo para revisión del dueño; no iniciar implementación sin aprobación
**Diseño de referencia:** `docs/superpowers/specs/2026-12-18-estafadores-design.md` (aprobado por el dueño; actualizar su cabecera a «Aprobado por el dueño» en la Tarea 1)
**Ruta SDD:** Critical (datos personales, tabla nueva, RLS y migración)
**Riesgo:** crítico — acceso a datos privados y migración de base de datos
**Repositorios:**
- `C:\Users\DanysDev\Projects\nexventa-marketplace` (migración, rollback, test SQL, docs)
- `C:\Users\DanysDev\Projects\nexventa-backoffice` (dominio, store, UI, rutas, navegación, tests)

**Rollback:**
- Código del backoffice: revertir los commits del backoffice.
- Base de datos: solo con autorización explícita y separada, ejecutar `supabase/migrations/0005_marketplace_scammers.down.sql` (borra la tabla y todos los registros; irreversible).
- No hay rollback automático de datos. El storefront y el feed no se modifican.

**Regla de oro:** aplicar migraciones, ejecutar SQL/E2E reales, hacer commit, push o desplegar requiere autorización explícita y separada en la conversación para cada operación (puertas G2–G7). No asumir autorización por aprobar este plan.

---

## 1. Contexto y enfoque

El dueño necesita registrar manualmente clientes reportados como estafadores con nombre o alias (opcional), teléfono (obligatorio y único por dueño), dirección (opcional) y detalles (opcional), todo privado del backoffice.

Se implementa la **Opción A aprobada**: tabla privada nueva `public.marketplace_scammers` con RLS owner-only, CRUD directo sin RPC desde un store dedicado `ScammerStore`, independiente de `MarketplaceStore` y del estado de publicación. La UI vive en `/estafadores`, `/estafadores/nuevo` y `/estafadores/:id`, y el sidebar muestra **Estafadores** justo después de **Categorías**.

Nada de esta feature se expone en marketplace, storefront, feed, sitemap, datos estructurados ni flujo de «Publicar cambios». No se toca `src/` del marketplace, `supabase/functions/`, `public/` ni el storefront.

**Alcance de este plan:** una sola feature cohesiva en dos repos, sin subsistemas independientes. No se amplía alcance más allá del diseño aprobado.

---

## 2. Mapa de archivos

| Repo | Archivo | Acción | Propósito |
| --- | --- | --- | --- |
| marketplace | `docs/superpowers/specs/2026-12-18-estafadores-design.md` | modificar | Actualizar estado de cabecera a aprobado (solo metadato) |
| marketplace | `docs/superpowers/plans/2026-12-18-estafadores.md` | nuevo | Este plan |
| marketplace | `supabase/migrations/0005_marketplace_scammers.sql` | nuevo | Tabla, restricciones, índices, trigger, RLS y privilegios |
| marketplace | `supabase/migrations/0005_marketplace_scammers.down.sql` | nuevo | Rollback destructivo de la tabla |
| marketplace | `supabase/tests/marketplace_scammers_rls.sql` | nuevo | Prueba SQL transaccional de RLS, constraints y aislamiento |
| marketplace | `docs/OPERATIONS.md` | modificar | §5 migración y test RLS; §9 rollback; §10 operación diaria |
| backoffice | `src/app/core/domain/scammers.ts` | nuevo | Dominio puro: tipos, límites, validación, filtro y etiqueta |
| backoffice | `src/app/core/domain/scammers.spec.ts` | nuevo | Pruebas unitarias del dominio |
| backoffice | `src/app/core/data/scammers.ts` | nuevo | `ScammerStore` (`@Service()`) y `mapScammerRow` |
| backoffice | `src/app/core/data/scammers.spec.ts` | nuevo | Pruebas del store, errores y aislamiento por identidad |
| backoffice | `src/app/features/scammers/scammer-list.ts` | nuevo | Componente lista/búsqueda/diálogo de eliminación |
| backoffice | `src/app/features/scammers/scammer-list.html` | nuevo | Plantilla accesible de la lista |
| backoffice | `src/app/features/scammers/scammer-list.css` | nuevo | Estilos con tokens, tabla apilada ≤ 48rem, ≤ 4 kB |
| backoffice | `src/app/features/scammers/scammer-list.spec.ts` | nuevo | Pruebas del componente lista |
| backoffice | `src/app/features/scammers/scammer-editor.ts` | nuevo | Componente editor de alta/edición |
| backoffice | `src/app/features/scammers/scammer-editor.html` | nuevo | Formulario accesible |
| backoffice | `src/app/features/scammers/scammer-editor.css` | nuevo | Estilos del formulario, ≤ 4 kB |
| backoffice | `src/app/features/scammers/scammer-editor.spec.ts` | nuevo | Pruebas del componente editor |
| backoffice | `src/app/app.routes.ts` | modificar | Rutas hijas privadas de estafadores |
| backoffice | `src/app/app.routes.spec.ts` | modificar | Pruebas de rutas, títulos y orden |
| backoffice | `src/app/shared/layout/shell.ts` | modificar | Añadir `Estafadores` al sidebar tras `Categorías` |
| backoffice | `src/app/shared/layout/shell.spec.ts` | modificar | Orden exacto del sidebar |
| backoffice | `e2e/support/admin.ts` | modificar | Añadir tabla a `TABLES` y helper `seedScammer` |
| backoffice | `e2e/scammers.spec.ts` | nuevo | E2E CRUD, búsqueda, duplicado y borrado |
| backoffice | `e2e/a11y.spec.ts` | modificar | AXE en lista, nuevo, edición y diálogo |
| backoffice | `e2e/responsive.spec.ts` | modificar | Overflow 320–1440, diálogo y reduced-motion |

No se modifican: `src/` ni `public/` del marketplace, `supabase/functions/**`, `src/app/core/data/marketplace.ts`, `marketplace-rebuild.ts`, ni componentes de proveedores/productos. Tampoco se toca `odd/` sin trackear del repo marketplace.

---

## 3. Puertas de autorización

Cada puerta se pide explícitamente al dueño y se espera su autorización en la conversación antes de ejecutar. Una autorización no cubre puertas posteriores.

| Puerta | Operación | Momento |
| --- | --- | --- |
| **G1** | Aprobar este plan y elegir método de ejecución (`executing-plans` nativo o `subagent-driven-development`) | Antes de escribir código |
| **G2** | Aplicar `0005_marketplace_scammers.sql` al proyecto Supabase real (idealmente dos veces para confirmar idempotencia) | Tras Tarea 1 completada |
| **G3** | Ejecutar `marketplace_scammers_rls.sql` real y verificaciones de esquema/grants | Después de G2 |
| **G4** | Ejecutar E2E/AXE/responsive reales contra Supabase con el usuario E2E dedicado | Tras Tareas 2–7 y verificación local |
| **G5** | Hacer commits locales (por repo, lista exacta de archivos) | Tras verificación y revisión final |
| **G6** | Hacer push de cada repo | Tras G5 y autorización separada |
| **G7** | Desplegar el backoffice (Wrangler manual) | Tras G6/G2 y autorización separada |

Reglas:
- No imprimir valores de `.secrets/deploy.env` ni tokens/contraseñas.
- No hacer commit de `odd/` ni de archivos ajenos.
- No desplegar el storefront ni el feed por esta feature.
- Si una operación falla, detenerse y reportar; no ejecutar rollback destructivo sin nueva autorización.

---

## 4. Convenciones y comandos de verificación

- Responder y documentar en español.
- Angular 22 standalone con signals. No usar `standalone: true`, `OnPush` explícito, `@HostBinding`/`@HostListener`, `ngClass`/`ngStyle` ni `CommonModule`.
- Formularios con `novalidate` y validación propia, siguiendo el patrón de `supplier-editor`.
- No reformatear archivos ajenos. Si hace falta formato, ejecutar Prettier solo sobre archivos nuevos/modificados.
- No usar `any`; usar `unknown` cuando sea incierto.
- El store no llama a Storage, RPC ni Edge Functions; solo CRUD sobre `marketplace_scammers`.

Comandos locales (sin autorización especial, no tocan datos reales):

**Marketplace** (`C:\Users\DanysDev\Projects\nexventa-marketplace`):
```powershell
npm test
npm run check
npm run test:functions
npm run typecheck:functions
git diff --check
git status --short
```
Resultado esperado: todo pasa; `git diff --name-only` solo muestra archivos de la Tarea 1 (más `odd/` sin trackear que sigue intacto).

**Backoffice** (`C:\Users\DanysDev\Projects\nexventa-backoffice`):
```powershell
npm test
npm run build
npm run format:check
```
Resultado esperado: tests verdes, build correcto y formato limpio.
Warnings preexistentes aceptados del build: bundle inicial ~507.16 kB vs límite 500 kB y presupuestos CSS de `home-editor`, `product-list`, `product-editor`. **No se aceptan warnings nuevos**; en particular `scammer-list.css` y `scammer-editor.css` deben quedar ≤ 4 kB cada uno.

---

## 5. Tareas

### Tarea 1 — Marketplace: migración `0005`, rollback, test SQL y documentación

**Cubre:** diseño §8.1, §8.2 (reglas BD), §8.4 (aislamiento), §8.10 (SQL/docs), §8.11.

**Archivos:** los cinco archivos de marketplace de la tabla anterior.

**TDD / orden:**

1. Crear primero `supabase/tests/marketplace_scammers_rls.sql` (fallará en preflight mientras la tabla no exista; no ejecutar contra Supabase real sin G2+G3).
2. Crear la migración `0005_marketplace_scammers.sql`.
3. Crear el rollback `0005_marketplace_scammers.down.sql`.
4. Actualizar `docs/OPERATIONS.md` (§5 Migraciones, §5 Test de RLS, §9 Supabase/Migraciones, §10 Operación diaria → nueva subsección `### Estafadores`).
5. Actualizar la cabecera del documento de diseño: `**Estado:** aprobado por el dueño (2026-12-18)`.
6. Ejecutar comandos locales de marketplace.

**Contenido exacto de `0005_marketplace_scammers.sql`:**

Cabecera de comentario indicando: NexVenta Marketplace — Estafadores privados; migración 0005: registro privado de estafadores; proyecto `lxiomidrlsyrsybwbjaq`; aditiva e idempotente; no modifica tablas, funciones ni triggers existentes; no toca Storage; información privada del dueño; no aplicar sin autorización explícita.

```sql
create table if not exists public.marketplace_scammers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 120),
  phone text not null check (char_length(btrim(phone)) between 1 and 40),
  phone_digits text generated always as (regexp_replace(phone, '[^0-9]', '', 'g')) stored,
  address text not null default '' check (char_length(address) <= 300),
  details text not null default '' check (char_length(details) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint marketplace_scammers_phone_digits_check
    check (char_length(phone_digits) between 5 and 15)
);

create unique index if not exists marketplace_scammers_user_phone_unique
  on public.marketplace_scammers (user_id, phone_digits);

create index if not exists marketplace_scammers_user_updated_idx
  on public.marketplace_scammers (user_id, updated_at desc);

drop trigger if exists marketplace_scammers_touch_updated_at
  on public.marketplace_scammers;
create trigger marketplace_scammers_touch_updated_at
  before update on public.marketplace_scammers
  for each row execute function public.touch_updated_at();

alter table public.marketplace_scammers enable row level security;

drop policy if exists marketplace_scammers_own on public.marketplace_scammers;
create policy marketplace_scammers_own on public.marketplace_scammers
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.marketplace_scammers from public;
revoke all on public.marketplace_scammers from anon;
revoke all on public.marketplace_scammers from authenticated;
revoke all on public.marketplace_scammers from service_role;

grant select, insert, update, delete on public.marketplace_scammers
  to authenticated;
```

Notas de implementación:
- La columna generada usa solo dígitos ASCII (`[^0-9]`), igual que `normalizeScammerPhone` en TS.
- No se añade ningún trigger que escriba en `marketplace_settings` ni en otras tablas.
- No se añade RPC.

**Contenido de `0005_marketplace_scammers.down.sql`:**

Cabecera con advertencia de operación destructiva: elimina la tabla `marketplace_scammers` y todos los registros; no toca otras tablas ni Storage; no ejecutar sin autorización explícita del dueño. Cuerpo:

```sql
drop table if exists public.marketplace_scammers;
```

**Contenido y casos de `supabase/tests/marketplace_scammers_rls.sql`:**

Estructura transaccional: `begin;` … `rollback;` y al final `select 'marketplace scammers RLS OK' as result;`. Cabecera: ejecutar completo tras aplicar `0005`; termina con rollback; no deja usuarios ni datos; ejecutar solo con autorización explícita.

1. **Preflight:** `select count(*) from public.marketplace_scammers;` (si la migración no está aplicada, falla con relación inexistente). Opcional: comprobar que existe el trigger `marketplace_scammers_touch_updated_at` con mensaje explícito.
2. **Usuarios de prueba A y B:** insertar en `auth.users` con ids `00000000-0000-4000-8000-00000000000a` y `...00000b` igual que en `marketplace_suppliers_rls.sql`.
3. **`anon` sin privilegios:** `set local role anon;` y probar en bucle SELECT/INSERT/UPDATE/DELETE sobre `public.marketplace_scammers`; cada uno debe fallar con SQLSTATE `42501` y mensaje `permission denied for table%`. Hacer `reset role;`.
4. **`service_role` sin privilegios:** igual que `anon` con `set local role service_role;` y `reset role;`. Debe fallar también con `42501` / `permission denied for table%`.
5. **Grants:** comprobar en `information_schema.role_table_grants` que hay **cero** concesiones para `anon` y `service_role` sobre `marketplace_scammers`, y que `authenticated` tiene `SELECT`, `INSERT`, `UPDATE` y `DELETE`.
6. **Como A (`set local role authenticated` + `request.jwt.claim.sub` y `request.jwt.claims` con A):**
   - Insertar un registro con todos los campos (incluidos saltos de línea/emoji en `details`, nombre/alias y dirección). Verificar que se guarda, que `phone_digits` contiene solo dígitos y que `details`/`name`/`address`/`phone` conservan el valor insertado.
   - Insertar un registro solo con `phone` (resto por defecto vacío) y verificar que es válido.
   - Duplicado de teléfono de A con distinto formato (`+53 5555 0101` vs `(53) 5555-0101`) → SQLSTATE `23505` (índice único).
   - Editar el primer registro conservando su mismo teléfono → permitido; cambiar el teléfono del segundo registro al teléfono ya usado por el primero → `23505`.
   - **Aislamiento de publicación:** crear antes (con A) una fila en `marketplace_settings` con `updated_at = '2020-01-01T00:00:00Z'` y una publicación en `marketplace_listings` en estado `draft` con `updated_at = '2020-01-01T00:00:00Z'` (como en `marketplace_listing_delete_rls.sql`). Después de crear, editar y borrar un registro de estafador de A, comprobar que siguen existiendo y que `marketplace_settings.updated_at` y `marketplace_listings.updated_at` no cambiaron.
   - **Trigger `updated_at`:** insertar un registro con `updated_at` antiguo explícito (`'2020-01-01T00:00:00Z'`), actualizarlo y comprobar que `updated_at` difiere del valor antiguo / es posterior. (El trigger `before update` asigna `now()`.)
7. **Como B (cambiar claims a B):**
   - Crear un registro de B con el **mismo teléfono** que A → permitido (unicidad por dueño).
   - B no ve filas de A (`select count(*) where user_id = A` o total de filas visibles solo de B).
   - `update`/`delete` de B intentando afectar filas de A (por id) afectan 0 filas (RLS filtra), y las filas de A siguen intactas.
   - `insert` de B con `user_id` de A → SQLSTATE `42501` y mensaje con `row-level security`.
   - B puede leer/editar/borrar solo sus propias filas.
8. **Validaciones como A (cada caso debe fallar con SQLSTATE `23514`):**
   - `phone` vacío `''` y solo espacios `'   '`.
   - `phone` con menos de 5 dígitos (`'1234'`) y más de 15 dígitos (`'1234567890123456'`).
   - `phone` con más de 40 caracteres tras `btrim` (rellenar con espacios internos/dígitos para superar 40 caracteres visibles).
   - `name` con más de 120 caracteres.
   - `address` con más de 300 caracteres.
   - `details` con más de 4000 caracteres.
   - Comprobar que estos intentos no dejan filas extra de A.
9. **Borrado de A:** A borra uno de sus registros y comprobar que desaparece; las filas de B intactas.
10. `rollback;` y `select 'marketplace scammers RLS OK' as result;`.

Usar `do $$ ... $$` con captura de `returned_sqlstate` y `message_text` para los casos esperados, siguiendo `marketplace_suppliers_rls.sql`. No consumir `marketplace_reference_seq` (publicaciones de prueba en `draft`).

**Cambios en `docs/OPERATIONS.md`:**

- **§5 Migraciones:** añadir párrafo de `0005_marketplace_scammers.sql`: aditiva e idempotente; crea tabla privada `marketplace_scammers` con `phone_digits` generada, check de 5–15 dígitos, índice único `(user_id, phone_digits)`, índice de listado, trigger `updated_at`, RLS owner-only y solo `authenticated` con `SELECT/INSERT/UPDATE/DELETE`; `anon` y `service_role` sin privilegios; no toca tablas/funciones/Storage/feed/storefront; orden migración `0005` → backoffice; `down` borra la tabla y todos los registros (destructivo, solo con autorización explícita).
- **§5 Test de RLS:** añadir bloque con `Get-Content 'supabase/tests/marketplace_scammers_rls.sql' -Raw` y la Management API (misma forma que los tests existentes); resultado esperado `marketplace scammers RLS OK`; resumir cobertura (anon/service_role sin permisos, grants, CRUD de authenticated, unicidad por dueño ignorando formato, RLS entre usuarios, validaciones de longitud/dígitos, trigger `updated_at` y aislamiento de `marketplace_settings`/`marketplace_listings`); termina en `rollback`.
- **§9 Supabase → Migraciones:** añadir `0005_marketplace_scammers.down.sql` elimina la tabla y todos los registros de estafadores; es irreversible y solo se ejecuta con autorización explícita tras exportar lo necesario; opción preferida: dejar aplicada la migración si solo se quiere retirar la UI.
- **§10 Operación diaria:** añadir `### Estafadores` (después de «Publicar cambios»): el CRUD de estafadores es privado del backoffice y no aparece en tienda, feed, sitemap ni datos estructurados; los campos teléfono es obligatorio y único por dueño comparando solo dígitos (se conserva el formato escrito); nombre/alias, dirección y detalles son opcionales; crear/editar/eliminar no marca «Cambios sin publicar» ni requiere pulsar «Publicar cambios»; eliminar es irreversible y se confirma desde la lista.

**Verificación local:** comandos de marketplace de la sección 4.

**Puerta G2 (aplicar migración):** solo con autorización explícita. Preferir Management API (`POST /v1/projects/{ref}/database/query` con `SUPABASE_ACCESS_TOKEN` cargado desde `.secrets/deploy.env` sin imprimirlo) si el CLI se cuelga. Aplicar el SQL de `0005` dos veces para confirmar idempotencia. No ejecutar el `down`.

**Puerta G3 (test SQL real):** solo con autorización explícita. Ejecutar `marketplace_scammers_rls.sql` completo por la misma vía y comprobar resultado `marketplace scammers RLS OK`. Si es posible, ejecutar también `npx supabase db lint --linked` y/o consultas de esquema/grants (solo tablas `marketplace_*`, cero grants de `anon`/`service_role` sobre `marketplace_scammers`). Si falla, capturar el error y detenerse.

---

### Tarea 2 — Backoffice: dominio puro de estafadores (TDD)

**Cubre:** diseño §8.2, §8.3, §8.6 (parte dominio), §8.10 (spec dominio).

**Archivos:** `src/app/core/domain/scammers.ts`, `src/app/core/domain/scammers.spec.ts`.

**Interfaz pública exacta:**

```ts
export const SCAMMER_LIMITS = {
  name: 120,
  phone: 40,
  address: 300,
  details: 4000,
  phoneDigitsMin: 5,
  phoneDigitsMax: 15,
} as const;

export interface MarketplaceScammer {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly address: string;
  readonly details: string;
  readonly updatedAt: string;
}

export interface ScammerDraft {
  readonly name: string;
  readonly phone: string;
  readonly address: string;
  readonly details: string;
}

export interface SaveScammerInput extends ScammerDraft {
  readonly id: string | null;
}

export type ScammerProblemField = 'name' | 'phone' | 'address' | 'details';

export interface ScammerProblem {
  readonly field: ScammerProblemField;
  readonly message: string;
}

export function normalizeScammerPhone(value: string): string;
export function emptyScammerDraft(): ScammerDraft;
export function scammerDraftFrom(scammer: MarketplaceScammer): ScammerDraft;
export function scammerProblems(
  draft: ScammerDraft,
  existing: readonly MarketplaceScammer[],
  editingId: string | null,
): readonly ScammerProblem[];
export function scammerFieldError(
  problems: readonly ScammerProblem[],
  field: ScammerProblemField,
): string | null;
export function filterScammers(
  scammers: readonly MarketplaceScammer[],
  query: string,
): readonly MarketplaceScammer[];
export function scammerLabel(scammer: MarketplaceScammer): string;
```

**Comportamiento exacto:**

- `normalizeScammerPhone(value)`: `value.replace(/\D/g, '')` (solo dígitos ASCII `0-9`; ignora letras, espacios, `+`, guiones, paréntesis, puntos y dígitos Unicode no ASCII).
- `emptyScammerDraft()`: los cuatro campos en `''`.
- `scammerDraftFrom(scammer)`: copia `name`, `phone`, `address`, `details` tal cual.
- `scammerProblems(draft, existing, editingId)`: devuelve problemas en este orden de campos: `phone`, `name`, `address`, `details`.
  - `phone`:
    - `phone.trim() === ''` → `Escribe el teléfono.`
    - `phone.trim().length > 40` → `El teléfono admite hasta 40 caracteres.` (no seguir validando dígitos/duplicado para ese campo).
    - dígitos = `normalizeScammerPhone(phone.trim())`; si `digits.length < 5 || digits.length > 15` → `Escribe un teléfono con entre 5 y 15 dígitos.`
    - si `existing.some((s) => s.id !== editingId && normalizeScammerPhone(s.phone) === digits)` → `Ya existe un registro con ese teléfono.`
  - `name`: `draft.name.trim().length > 120` → `El nombre o alias admite hasta 120 caracteres.`
  - `address`: `draft.address.trim().length > 300` → `La dirección admite hasta 300 caracteres.`
  - `details`: `draft.details.length > 4000` → `Los detalles admiten hasta 4000 caracteres.` (sin recortar; cuenta `.length` UTF-16).
- `scammerFieldError`: primer problema del campo o `null`.
- `filterScammers(scammers, query)`:
  - `query.trim() === ''` → devuelve todos, conservando orden.
  - Normaliza texto quitando tildes (`normalize('NFD').replace(/[\u0300-\u036f]/g, '')`) y pasando a minúsculas (`toLocaleLowerCase('es')`), tanto consulta como campos `name`, `phone`, `address`, `details`.
  - Si la consulta (sin recortar) cumple `/^[+\d\s().-]+$/` y contiene al menos un dígito, compara por dígitos: `normalizeScammerPhone(scammer.phone).includes(normalizeScammerPhone(query))`. Si no, compara texto normalizado en cualquiera de los cuatro campos.
  - Preserva el orden de entrada. No muta el arreglo.
- `scammerLabel(scammer)`: `scammer.name.trim() || scammer.phone`.

**Pruebas en `scammers.spec.ts` (TDD primero, deben fallar antes de implementar):**

1. `normalizeScammerPhone`: `+53 (5555) 0101` → `5355550101`; quita puntos/guiones/espacios; conserva solo ASCII (por ejemplo `'12٣4'` → `'124'`); vacío → `''`.
2. `emptyScammerDraft` y `scammerDraftFrom`: copia exacta incluyendo `details` con saltos de línea y emojis.
3. `scammerProblems`:
   - borrador vacío → solo problema `phone` con `Escribe el teléfono.`
   - teléfono solo espacios → mismo mensaje.
   - teléfono de 5 dígitos con formato válido (`12 345`) y de 15 dígitos → sin problemas si el resto está vacío.
   - teléfono con 4 dígitos y con 16 dígitos → `Escribe un teléfono con entre 5 y 15 dígitos.`
   - teléfono con `trim().length > 40` → `El teléfono admite hasta 40 caracteres.` (aunque incluya dígitos).
   - duplicado con distinto formato (`+53 5555 0101` vs `(53) 5555-0101`) → `Ya existe un registro con ese teléfono.`
   - edición con mismo `editingId` y mismo teléfono → sin duplicado; otro `editingId` → duplicado.
   - `name` con 121 caracteres (tras recortar) → mensaje; 120 caracteres → válido.
   - `address` con 301 caracteres (tras recortar) → mensaje; 300 → válido.
   - `details` con 4001 caracteres → mensaje; 4000 → válido; se permiten solo espacios (no vacío obligatorio) dentro del límite.
   - campos opcionales vacíos con teléfono válido → sin problemas.
   - varios problemas a la vez → devuelve todos en el orden indicado.
4. `scammerFieldError`: devuelve el mensaje del campo o `null`.
5. `filterScammers`:
   - consulta vacía o solo espacios → todos en el mismo orden.
   - mayúsculas/tildes: `JOSE` encuentra nombre `José`; `estafa` encuentra en detalles; también busca en dirección y nombre.
   - consulta solo dígitos `5550101` encuentra `+53 5555 0101`.
   - consulta telefónica con formato `+53 5555-0101` encuentra `(53) 55550101` (misma secuencia de dígitos).
   - consulta telefónica sin dígitos (`+()-`) se trata como texto y no encuentra si no aparece literalmente.
   - consulta mixta letras+dígitos no usa atajo telefónico.
   - preserva el orden original de entradas.
6. `scammerLabel`: usa `name.trim()` si existe; si está vacío o solo espacios, usa `phone`.

**Verificación:** `npm test` en backoffice (los nuevos specs verdes).

---

### Tarea 3 — Backoffice: `ScammerStore` con aislamiento de identidad (TDD)

**Cubre:** diseño §8.4, §8.6 (store), §8.2 (23505), §8.10 (spec store).

**Archivos:** `src/app/core/data/scammers.ts`, `src/app/core/data/scammers.spec.ts`.

**Interfaz pública exacta:**

```ts
export const SCAMMER_SELECT = 'id, name, phone, address, details, updated_at';

@Service()
export class ScammerStore {
  readonly scammers: WritableSignal<readonly MarketplaceScammer[]>;
  readonly loading: WritableSignal<boolean>;
  readonly error: WritableSignal<string | null>;
  readonly loaded: WritableSignal<boolean>;

  loadAll(): Promise<void>;
  saveScammer(input: SaveScammerInput): Promise<string>;
  deleteScammer(id: string): Promise<void>;
}

export function mapScammerRow(value: unknown): MarketplaceScammer | null;
```

**Requisitos de implementación:**

- Inyecta `Auth` y `SUPABASE_CLIENT` con `inject()`; no importa `MarketplaceStore`, `publicationState` ni `mapError` de `marketplace.ts`. Usa helpers locales (`asRecord`, `text`), sin `any`.
- **Identidad y generación:** propiedades privadas `ownerId: string | null = null`, `generation = 0`, `loadPromise: Promise<void> | null = null`.
  - En constructor, `effect(() => { const id = this.auth.user()?.id ?? null; if (id !== this.ownerId) { untracked(() => this.switchIdentity(id)); } })`.
  - `switchIdentity(id)`: asigna `ownerId = id`, incrementa `generation`, y limpia `scammers = []`, `loading = false`, `error = null`, `loaded = false`, `loadPromise = null`.
  - Cada método público (`loadAll`, `saveScammer`, `deleteScammer`) llama primero a `syncIdentity()` (compara `this.auth.user()?.id ?? null` con `ownerId`; si cambió, llama a `switchIdentity`). Así las operaciones detectan el cambio aunque el `effect` aún no se haya ejecutado.
  - Cada operación asíncrona captura `userId` y `generation` al empezar. Solo aplica resultados/errores a las señales si `this.isCurrent(userId, generation)` (mismo `ownerId` actual y misma `generation`). Si cambió la identidad, descarta la respuesta sin lanzar error a la pantalla y sin tocar señales.
- **`mapScammerRow(value)`:** devuelve `null` si no es objeto, si falta `id` o `phone` (texto no vacío). `name`, `address`, `details` ausentes/no-string se leen como `''` (si son string se conservan tal cual, incluidos saltos/emojis); `updatedAt` como string (`''` si falta).
- **`loadAll()`:**
  - Si no hay usuario autenticado: deja `loaded=false`, limpia `loading`, fija `error` con `La sesión expiró. Vuelve a entrar.` y resuelve sin red.
  - Si `loaded()` es `true` para la identidad actual: resuelve sin red.
  - Si ya hay `loadPromise` en curso para la misma identidad: devuelve esa misma promesa.
  - Si no: crea la promesa, guarda `loadPromise`, pone `loading=true`, `error=null`; consulta `client.from('marketplace_scammers').select(SCAMMER_SELECT).eq('user_id', userId).order('updated_at', { ascending: false }).order('id', { ascending: true }).limit(1000)`.
  - Si hay error: si sigue siendo la identidad actual, `error = mapScammerError(error, 'No se pudieron cargar los registros. Reintenta.')`, `loaded=false`; la promesa resuelve (no rechaza). Si no es actual, descarta.
  - En éxito: mapea filas con `mapScammerRow`, descarta `null`, ordena localmente por `updatedAt` descendente y `id` ascendente (`b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id)`), asigna `scammers`, `loaded=true`. En `finally`: solo si sigue siendo la identidad/generación actual y `loadPromise` es esta promesa, limpia `loadPromise=null` y `loading=false`.
- **`saveScammer(input)`:**
  - Valida primero con `scammerProblems(input, this.scammers(), input.id)`; si hay problemas lanza `Error(first.message)` sin red.
  - Requiere cliente (`Supabase no está configurado.` si null) y usuario (`La sesión expiró. Vuelve a entrar.` si no hay); captura `userId` y `generation`.
  - Payload normalizado: `name: input.name.trim()`, `phone: input.phone.trim()`, `address: input.address.trim()`, `details: input.details` (sin recortar).
  - **Alta (`input.id === null`):** `insert({ user_id: userId, ...payload }).select(SCAMMER_SELECT).single()`. Mapea la fila devuelta; si error mapea; si no hay fila mapeable lanza `No se pudo guardar. Reintenta.`
  - **Edición:** `update(payload).eq('id', input.id).eq('user_id', userId).select(SCAMMER_SELECT).maybeSingle()`. Si error mapea; si `data` es null o no mapea → lanza `No se encontró el registro.`
  - Con fila mapeada: si `isCurrent(userId, generation)`, reemplaza la fila por id en `scammers` y reordena con el mismo criterio (`updatedAt desc`, `id asc`). Devuelve el `id` (de `input.id` en edición o el de la fila mapeada en alta), aunque la identidad haya cambiado (sin tocar señales).
  - Mapeo de errores: `code === '23505'` → `Ya existe un registro con ese teléfono.`; `code === '42501'` → `No tienes permiso para esa acción.`; `status === 401`, `TypeError` o mensaje `/jwt|token|sesión|session|failed to fetch|network/i` → `La sesión expiró. Vuelve a entrar.`; cualquier otro → `No se pudo guardar. Reintenta.` (más `code === '23514' || code === '22023'` devuelve `message` si existe, o fallback).
- **`deleteScammer(id)`:**
  - Requiere cliente y usuario; captura `userId` y `generation`.
  - `delete().eq('id', id).eq('user_id', userId).select('id')`.
  - Si error: mapea con fallback `No se pudo eliminar. Reintenta.` (23505 no aplica; 42501/sesión según reglas anteriores).
  - Si `data` no es arreglo o está vacío → lanza `No se pudo eliminar el registro. Reintenta.`
  - Si es éxito y `isCurrent(userId, generation)`, quita la fila por id de `scammers`.
- **Sin efectos colaterales:** nunca llama a `client.storage`, `client.rpc` ni `client.functions`; solo a `from('marketplace_scammers')`.

**Pruebas en `scammers.spec.ts`:**

Montar TestBed con `Auth` falso (`user` como `WritableSignal<{ id: string } | null>`), `SUPABASE_CLIENT` falso que registre llamadas y permita resultados diferidos (promesas manuales) por operación. Usar `TestBed.tick()` para ejecutar el `effect` tras cambiar `auth.user`.

1. `mapScammerRow`: fila completa; campos opcionales ausentes → `''`; `details` conserva saltos/emoji; sin `id` o sin `phone` → `null`; `updatedAt` string.
2. `loadAll`: consulta tabla, select exacto `SCAMMER_SELECT`, `.eq('user_id', userId)`, `.order('updated_at', { ascending: false })`, `.order('id', { ascending: true })`, `.limit(1000)`; mapea, ordena y marca `loaded=true`.
3. Idempotencia: segunda llamada tras cargar no hace nueva consulta; dos llamadas concurrentes comparten la misma promesa y una sola consulta.
4. Error de carga: fallback `No se pudieron cargar los registros. Reintenta.`; `42501` → `No tienes permiso para esa acción.`; `401`/error de red → `La sesión expiró. Vuelve a entrar.`; `loaded=false`.
5. Sin usuario/cliente: carga con error de sesión; guardar/borrar con cliente o usuario ausente lanza el error correspondiente.
6. Alta: valida primero (teléfono vacío lanza `Escribe el teléfono.` sin llamar a red); inserta con `user_id`, `name`/`phone`/`address` recortados y `details` intacto; usa `.select(SCAMMER_SELECT).single()`; devuelve id y actualiza `scammers` reordenando por `updatedAt desc`/`id asc`.
7. Edición: `update` sin `user_id` en el payload, filtrado por `id` y `user_id`, `.select(SCAMMER_SELECT).maybeSingle()`; reemplaza la fila y conserva orden; `maybeSingle` con `data: null` → `No se encontró el registro.`
8. Duplicado servidor: error `{ code: '23505' }` → `Ya existe un registro con ese teléfono.`
9. Errores de guardado: `42501` → permiso; `401`/`TypeError`/red → sesión; desconocido → `No se pudo guardar. Reintenta.`
10. Borrado: `delete` + `.eq('id', id).eq('user_id', userId).select('id')`; elimina de la señal; sin filas devueltas → `No se pudo eliminar el registro. Reintenta.`; error desconocido → `No se pudo eliminar. Reintenta.`; errores de permiso/sesión mapeados.
11. Aislamiento de identidad:
    - Cargar como A; cerrar sesión (`auth.user.set(null)` + `TestBed.tick()`) → `scammers=[]`, `error=null`, `loading=false`, `loaded=false`.
    - Cargar como A; cambiar a B sin tick y llamar `loadAll()` → limpia A, consulta con `user_id` de B, carga filas de B; con tick también ocurre.
    - Carga en vuelo de A: iniciar, cambiar a B + `TestBed.tick()`, resolver carga de A → se descarta: estado de B vacío, sin error.
    - Guardado en vuelo de A: iniciar, cambiar a B + tick, resolver alta/edición de A → no añade filas a B ni error; el guardado no contamina señales.
    - Borrado en vuelo de A: cargar A, iniciar borrado diferido, cambiar a B + tick, resolver → estado de B sigue vacío y sin error.
12. Aislamiento de marketplace: tras todas las operaciones, aserciones de que `client.storage`, `client.rpc` y `client.functions` no fueron llamados; solo se consultó `marketplace_scammers`.

**Verificación:** `npm test` en backoffice.

---

### Tarea 4 — Backoffice: componente de lista y eliminación (TDD)

**Cubre:** diseño §8.7, §8.9 (lista, tabla, diálogo), §8.10 (spec lista).

**Archivos:** `src/app/features/scammers/scammer-list.ts`, `.html`, `.css`, `.spec.ts`.

**Componente `ScammerList` (`selector: 'app-scammer-list'`, imports `[RouterLink]`):**

- Inyecta `ScammerStore`. Expone a plantilla `scammers`, `loading`, `error`, `loaded` del store.
- **Carga:** en constructor llama **siempre** `void this.store.loadAll()` (sin condicionar a `loaded()`). `retry()` llama `void this.store.loadAll()`.
- **Búsqueda local:** señal `query = signal('')`; `filtered = computed(() => filterScammers(this.scammers(), this.query()))`; `hasQuery = computed(() => this.query().trim().length > 0)`. El campo actualiza `query` en `(input)`, no persiste al salir.
- **Contador:** `countLabel = computed(...)`: sin búsqueda activa → `${total} ${total === 1 ? 'registro' : 'registros'}`; con búsqueda activa → `${filtered().length} de ${total} ${total === 1 ? 'registro' : 'registros'}`.
- **Eliminación:** señales `deleteTarget`, `deleting`, `deleteError`, `announcement`; `deleteTrigger: HTMLElement | null`; temporizador de anuncio cancelado en `ngOnDestroy` (patrón `SupplierList`).
  - `openDelete(scammer, event)`: limpia anuncio/error, guarda `event.currentTarget` como disparador, fija `deleteTarget`, enfoca botón confirmar con `setTimeout(..., 0)`.
  - `closeDelete()`: si `deleting()` retorna; cierra, limpia error/disparador y devuelve foco al disparador.
  - Backdrop: cierra solo si `event.target === event.currentTarget` (y no está eliminando). Escape llama `closeDelete()` (no cierra mientras elimina).
  - `onDialogKeydown`: trampa Tab/Shift+Tab sobre elementos enfocables dentro del diálogo (mismo algoritmo que `SupplierList`).
  - `confirmDelete()`: si no hay objetivo o ya está eliminando, retorna; limpia anuncio, activa `deleting`, limpia error; `await store.deleteScammer(target.id)`; en éxito limpia disparador y objetivo, anuncia `Registro eliminado.`, enfoca `#pageTitle` (`h1` con `tabindex="-1"`); en error limpia anuncio y pone `deleteError` con `messageOf(error)` (fallback `No se pudo eliminar. Reintenta.`), el diálogo permanece abierto; en `finally` `deleting=false`.
- **Plantilla (copy exacto):**
  - `h1 #pageTitle class="page-title" tabindex="-1"`: `Estafadores`.
  - Texto introductorio: `Registra clientes reportados como estafadores. Esta información solo se ve en el backoffice.`
  - Región `p.visually-hidden` con `role="status" aria-live="polite"` para `announcement()`.
  - Barra superior (siempre visible): enlace `Nuevo registro` a `/estafadores/nuevo` (`class="key key--primary"`); campo de búsqueda con `<label for="scammer-search">Buscar</label>`, `<input id="scammer-search" type="search" autocomplete="off" placeholder="Nombre, teléfono, dirección o detalles" [value]="query()" (input)="setQuery($event)">`.
  - Estados:
    - `loading() && !loaded()` → panel `Cargando registros…` (`aria-live="polite"`).
    - `error() && !loaded()` → panel `h2` `No se pudieron cargar los registros`, `<p role="alert">{{ error() }}</p>`, botón `Reintentar`.
    - `!scammers().length` → panel `h2` `Aún no hay registros.` y copy `Registra el primer teléfono reportado para llevar el control en el backoffice.`
    - Si hay datos y `error()` → `<p class="data-error" role="alert">{{ error() }}</p>`.
    - Contador `<p class="ledger-count" role="status">{{ countLabel() }}</p>`.
    - Si `filtered().length === 0` (habiendo registros) → panel/mensaje `No hay registros que coincidan con la búsqueda.` (el campo de búsqueda sigue visible).
    - Si hay resultados → tabla `.ledger` con `<caption class="visually-hidden">Estafadores, ordenados por actualización más reciente</caption>`, columnas exactas: `Nombre o alias`, `Teléfono`, `Dirección`, `Detalles`, `Acciones`.
  - Filas: campos opcionales vacíos se muestran como `—`; `details` en `.cell-value.details-value` con `white-space: pre-line; overflow-wrap: anywhere`; cada celda con `<span class="cell-label">Columna</span><div class="cell-value">…</div>`.
  - Acciones por fila:
    - Enlace `Editar` a `['/estafadores', scammer.id]` con `<span class="visually-hidden"> {{ label(scammer) }}</span>` (nombre accesible `Editar <etiqueta>`).
    - Botón `Eliminar` con `(click)="openDelete(scammer, $event)"` y `[attr.aria-label]="'Eliminar ' + label(scammer)"`.
    - `label(scammer)` usa `scammerLabel(scammer)` (nombre recortado o teléfono).
  - Diálogo modal (`@if (deleteTarget(); as target)`): backdrop fijo con click/escape/keydown; `<section #dialog class="dialog" role="dialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-copy">`; `<h2 id="delete-title">Eliminar registro</h2>`.
    - Copy exacto: si `target.name.trim()` → `Se eliminará el registro de «<nombre recortado>» (<phone>). Esta acción no se puede deshacer.`; si no → `Se eliminará el registro de «<phone>». Esta acción no se puede deshacer.`
    - Error dentro del diálogo: `<p class="field-error" role="alert">{{ deleteError() }}</p>`.
    - Botones: confirmar (`#confirmButton`, `type="button"`, clase `key key--primary`, `[disabled]="deleting()"`, texto `{{ deleting() ? 'Eliminando…' : 'Eliminar registro' }}`) y `Cancelar` (`[disabled]="deleting()"`).
- **CSS (`scammer-list.css`):** basado en `supplier-list.css`: `:host { display: block; }`, regla local `html, body { overflow-x: clip; }`, `text-wrap: balance` títulos, `.toolbar` con `display:flex; flex-wrap:wrap; gap`, estilos de búsqueda (`label` visible, input con tokens, foco visible `outline: 2px solid var(--color-focus)`), tabla `.ledger` con `table-layout: fixed`, `overflow-wrap: anywhere`, `pre-line` para detalles, botones `.row-key`, diálogo con tokens, tabla apilada en `@media (max-width: 48rem)` como `SupplierList`, y padding de diálogo en `max-width: 40rem`. Mantener ≤ 4 kB.

**Pruebas en `scammer-list.spec.ts` (fake de `ScammerStore` con señales y `vi.fn`):**

1. Llama a `loadAll()` siempre, incluido cuando `loaded()` ya es `true`.
2. Muestra panel `Cargando registros…` con `loading=true, loaded=false`.
3. Error sin datos: panel `No se pudieron cargar los registros`, mensaje `role="alert"`, botón `Reintentar` llama `loadAll()`.
4. Vacío: `Aún no hay registros.` y copy; búsqueda visible.
5. Lista con datos: columnas exactas, caption oculto, valores; opcionales vacíos `—`; `details` con saltos de línea se muestra (texto preservado); contador `0 registros`, `1 registro`, `N registros`.
6. Búsqueda: escribir nombre con distinta tilde/mayúscula filtra filas; escribir dígitos de teléfono encuentra el registro; contador `1 de 3 registros`; sin coincidencias muestra `No hay registros que coincidan con la búsqueda.` y mantiene el campo; limpiar búsqueda restaura lista y contador.
7. Acciones accesibles: sin nombre → `Editar <teléfono>` (enlace contiene texto visible + oculto) y `aria-label="Eliminar <teléfono>"`; con nombre → usa nombre recortado.
8. Diálogo: abrir con botón Eliminar; título `Eliminar registro`; copy con y sin nombre; confirmar enfocado; trampa Tab/Shift+Tab (casos primero/último y foco fuera); Escape cierra y devuelve foco al disparador; click en backdrop cierra; Cancelar cierra y devuelve foco; con `deleting` activo Escape/backdrop/Cancelar no cierran y botones deshabilitados (`Eliminando…`).
9. Confirmar éxito: llama `deleteScammer(id)`, cierra diálogo, dispara anuncio `Registro eliminado.` tras flush, enfoca `#pageTitle`; fila desaparece cuando el fake actualiza `scammers`.
10. Error de borrado: fake rechaza con `Error('No se pudo eliminar. Reintenta.')`; diálogo sigue abierto, muestra error `role="alert"` dentro, botón se reactiva (`Eliminar registro`).

**Verificación:** `npm test` en backoffice.

---

### Tarea 5 — Backoffice: editor de alta y edición (TDD)

**Cubre:** diseño §8.2, §8.3, §8.4, §8.8, §8.9, §8.10 (spec editor).

**Archivos:** `src/app/features/scammers/scammer-editor.ts`, `.html`, `.css`, `.spec.ts`.

**Componente `ScammerEditor` (`selector: 'app-scammer-editor'`, imports `[RouterLink]`):**

- Inyecta `ScammerStore`, `Router`, `ActivatedRoute`. Expone `scammers`, `error`, `loaded` del store.
- Señales: `scammerId: signal<string | null>(null)`, `ready`, `notFound`, `draft: signal<ScammerDraft>(emptyScammerDraft())`, `touched`, `saving`, `actionError`, `serverPhoneError`, `announcement`. `isNew = computed(() => this.scammerId() === null)`; `problems = computed(() => scammerProblems(this.draft(), this.scammers(), this.scammerId()))`.
- Temporizador de anuncio limpiado en `ngOnDestroy`; método `announce` con `setTimeout(..., 0)` como en `SupplierEditor`.
- **Inicialización:** constructor `void this.initialize()`. `initialize()`:
  1. Consume marcador `scammerSaved` de `history.state` (si `state.scammerSaved === true`: copia el estado, borra la clave con `delete`, llama `history.replaceState(restante, '')` y devuelve `true`; mismo patrón `consumeSupplierSavedMarker`).
  2. `await this.store.loadAll()` **siempre** (sin condicionar a `loaded()`).
  3. `hydrate()`; luego `ready.set(true)`; si había marcador, `announce('Registro guardado.')`.
  - `retry()`: limpia `actionError`/anuncio, `ready.set(false)`, llama `void this.initialize()`.
  - `hydrate()`: lee `id` de `route.snapshot.paramMap.get('id') ?? null`, lo asigna a `scammerId`; si no hay `id`: `draft=emptyScammerDraft()`, `notFound=false`; si hay `id`: busca en `scammers()`; si no existe: `notFound.set(this.store.loaded())` (y si no está cargado, no marca notFound); si existe: `notFound=false` y `draft.set(scammerDraftFrom(scammer))`.
- **Campos y validación:**
  - `fieldError(field)` devuelve `null` si `!touched()`; si no, `scammerFieldError(problems(), field)`.
  - Error visible de teléfono: `phoneError = computed(() => touched() ? (scammerFieldError(problems(), 'phone') ?? serverPhoneError()) : null)`.
  - `markTouched()`: `touched.set(true)`; se invoca en `(blur)` de los campos y en submit.
  - `setName`, `setPhone`, `setAddress`, `setDetails`: actualizan `draft` con el valor del evento. `setPhone` además limpia `serverPhoneError` y `actionError`.
- **Guardar (`save(event)`):**
  - `event.preventDefault()`; si `saving()` retorna; limpia anuncio; `touched.set(true)`; `actionError=null`; `serverPhoneError=null`.
  - Si `problems().length > 0` retorna sin llamar al store (el resumen se encarga).
  - `saving=true`; llama `store.saveScammer({ id: scammerId(), name, phone, address, details })` con los valores actuales del borrador (la librería/dominio/store normaliza).
  - En éxito: `scammerId.set(savedId)`; si `wasNew` (capturado antes de guardar): `const navigated = await router.navigate(['/estafadores', savedId], { replaceUrl: true, state: { scammerSaved: true } })`; si `navigated === false`, `announce('Registro guardado.')` en la pantalla actual. Si era edición: `announce('Registro guardado.')` en la misma pantalla.
  - En error: limpia anuncio; `message = messageOf(error)` (fallback `No se pudo guardar. Reintenta.`); si `message === 'Ya existe un registro con ese teléfono.'` → `serverPhoneError.set(message)` (se muestra asociado al teléfono y en el resumen); en otro caso → `actionError.set(message)` (se muestra como `role="alert"`).
  - `finally`: `saving=false`.
- **Plantilla (copy exacto):**
  - Región de anuncio `<p class="visually-hidden" role="status" aria-live="polite">{{ announcement() }}</p>`.
  - `@if (!ready())`: panel `Cargando registro…` (`aria-live="polite"`).
  - `@else if (!loaded())`: panel `h2` `No se pudo cargar el registro`, `<p class="panel__copy" role="alert">{{ error() }}</p>`, botones/enlaces `Reintentar` (button) y `Volver` (enlace a `/estafadores`).
  - `@else if (notFound())`: panel `h2` `No se encontró el registro`, explicación (`Puede que se haya quitado o que el enlace no sea válido. Vuelve a la lista para elegir otro registro.`), enlace `Volver a estafadores` a `/estafadores`.
  - `@else`: `h1 class="page-title"` con `{{ isNew() ? 'Nuevo registro' : 'Editar registro' }}`; lead/nota privada opcional coherente con tokens (`Privado: solo se ve en el backoffice.`); `@if (actionError())` → `<p class="data-error" role="alert">{{ actionError() }}</p>`.
  - `<form novalidate (submit)="save($event)">`:
    - `#scammer-name`: label `Nombre o alias`, `type="text"`, `maxlength="120"`, `autocomplete="off"`, `[value]="draft().name"`, `(input)="setName($event)"`, `(blur)="markTouched()"`, `aria-invalid`/`aria-describedby` (`scammer-name-error`) si hay error.
    - `#scammer-phone`: label `Teléfono`, `type="tel"`, `maxlength="40"`, `autocomplete="off"`, `aria-required="true"`, `[value]="draft().phone"`, `(input)="setPhone($event)"`, `(blur)="markTouched()"`, ayuda `Obligatorio y único. Se comparan solo los dígitos.` en `<p id="scammer-phone-hint" class="field-hint">`; `aria-describedby` incluye `scammer-phone-hint` y, si hay error, `scammer-phone-error`; `aria-invalid="true"` si hay error; error en `<p id="scammer-phone-error" class="field-error">{{ phoneError() }}</p>`.
    - `#scammer-address`: label `Dirección`, `type="text"`, `maxlength="300"`, `autocomplete="off"`, `[value]="draft().address"`, `(input)="setAddress($event)"`, `(blur)="markTouched()"`, error `scammer-address-error` con `aria-invalid`/`aria-describedby`.
    - `#scammer-details`: label `Detalles`, `textarea rows="6" maxlength="4000"`, placeholder `Explica cómo se ejecuta la estafa.`, `[value]="draft().details"`, `(input)="setDetails($event)"`, `(blur)="markTouched()"`, error `scammer-details-error` con `aria-invalid`/`aria-describedby`.
    - Resumen de errores: `@if (touched() && (serverPhoneError() || problems().length))` → `<div class="form-summary" role="alert">` con el mensaje de `serverPhoneError()` si existe; si no, `Revisa los campos marcados antes de continuar.`
    - Acciones: botón submit `{{ saving() ? 'Guardando…' : 'Guardar' }}` (`class="key key--primary"`, `[disabled]="saving()"`); enlace `Volver` a `/estafadores` (`class="key"`).
  - No renderizar ninguna acción de eliminar.
- **CSS (`scammer-editor.css`):** basado en `supplier-editor.css` sin narrativa de vales: `:host`, `html, body { overflow-x: clip; }`, títulos, `form { max-width: 52rem; }`, `.private-note`, `.field` grid, inputs/textarea con tokens, foco visible `--color-focus`, `.field-hint`, `.field-error`, `.form-summary`, `.form-actions`, `.data-error`, responsive `max-width: 40rem`. Mantener ≤ 4 kB.

**Pruebas en `scammer-editor.spec.ts` (fake de `ScammerStore` con señales, `saveScammer` `vi.fn`, `loadAll` `vi.fn`; `ActivatedRoute` con `snapshot.paramMap`; `Router` espiado con `navigate`):**

1. Llama a `loadAll()` siempre, incluso con `loaded=true`; mientras promesa pendiente muestra `Cargando registro…`.
2. Error de carga sin datos: `loadAll` deja `loaded=false`, `error='No se pudieron cargar los registros. Reintenta.'`; muestra `No se pudo cargar el registro`, mensaje `role="alert"`, botón `Reintentar` y enlace `Volver`; `Reintentar` vuelve a llamar `loadAll()` y al resolverse muestra formulario.
3. Ruta de edición con `id` inexistente tras cargar → panel `No se encontró el registro` con enlace `Volver a estafadores`.
4. Nuevo registro: título `Nuevo registro`, campos vacíos con ids/atributos exactos (`maxlength`, `autocomplete`, `aria-required` del teléfono, helper, label de búsqueda no aplica); edición: título `Editar registro`, hidrata todos los campos con el registro encontrado (incluidos saltos/emojis en detalles).
5. Blur: antes de blur/submit no se muestran errores; tras blur aparece error de teléfono vacío con `aria-invalid="true"` y `aria-describedby` conteniendo `scammer-phone-error`.
6. Submit vacío: no llama a `saveScammer`; error `Escribe el teléfono.` asociado y resumen `role="alert"`; `saving` no queda activo.
7. Validaciones locales: teléfono > 40 caracteres, <5 dígitos, >15 dígitos; nombre 121, dirección 301, detalles 4001 → mensajes exactos, sin llamada al store; solo teléfono válido permite guardar.
8. Duplicado local: registro existente con `+53 5555 0101`, formulario nuevo con `(53) 5555-0101` → error `Ya existe un registro con ese teléfono.` en campo y resumen, sin llamar a `saveScammer`; edición del mismo registro con su mismo teléfono no da error local.
9. Duplicado de servidor: `saveScammer` rechaza con `Error('Ya existe un registro con ese teléfono.')` → mensaje en `#scammer-phone-error`, `aria-invalid`, y en resumen `role="alert"`; permanece en la pantalla. Otro error (p. ej. `No se pudo guardar. Reintenta.`) → `role="alert"` de acción, no se asocia al teléfono.
10. Alta exitosa: `saveScammer` llamado con `{ id: null, name, phone, address, details }`; `router.navigate` con `['/estafadores', savedId]`, `{ replaceUrl: true, state: { scammerSaved: true } }`; si `navigate` resuelve `false`, anuncia `Registro guardado.` en la pantalla actual; botón muestra `Guardando…` y se deshabilita mientras la promesa está pendiente.
11. Edición exitosa: `saveScammer` con `id` existente; no navega; anuncia `Registro guardado.` en la región `role="status"` tras flush.
12. Marcador en destino: con `history.state = { scammerSaved: true, otro: 1 }`, al inicializar consume el marcador (`history.state` conserva `otro` sin `scammerSaved`) y anuncia `Registro guardado.` una vez; sin marcador no anuncia.
13. No existe botón/acción de eliminar en el editor.

**Verificación:** `npm test` en backoffice.

---

### Tarea 6 — Backoffice: rutas, sidebar y pruebas de navegación (TDD)

**Cubre:** diseño §8.5, §8.9 (nav semántica), §8.10 (specs shell/routes).

**Archivos:** `src/app/app.routes.ts`, `src/app/app.routes.spec.ts`, `src/app/shared/layout/shell.ts`, `src/app/shared/layout/shell.spec.ts`.

**Cambios:**

1. `shell.ts` → `navItems` exactamente:
   ```ts
   { path: '/portada', label: 'Portada' },
   { path: '/productos', label: 'Productos' },
   { path: '/proveedores', label: 'Proveedores' },
   { path: '/categorias', label: 'Categorías' },
   { path: '/estafadores', label: 'Estafadores' },
   { path: '/ajustes', label: 'Ajustes' },
   ```
   No inyectar `ScammerStore` en `Shell` ni tocar `publicationState`, `MarketplaceStore` o el botón `Publicar cambios`.
2. `app.routes.ts` → añadir hijas del shell autenticado después de `categorias` y antes de `ajustes`:
   ```ts
   {
     path: 'estafadores',
     loadComponent: () =>
       import('./features/scammers/scammer-list').then((m) => m.ScammerList),
     title: 'Estafadores — NexVenta Backoffice',
   },
   {
     path: 'estafadores/nuevo',
     loadComponent: () =>
       import('./features/scammers/scammer-editor').then((m) => m.ScammerEditor),
     title: 'Nuevo registro — NexVenta Backoffice',
   },
   {
     path: 'estafadores/:id',
     loadComponent: () =>
       import('./features/scammers/scammer-editor').then((m) => m.ScammerEditor),
     title: 'Editar registro — NexVenta Backoffice',
   },
   ```
   `estafadores/nuevo` debe quedar antes de `estafadores/:id`.
3. `shell.spec.ts` → actualizar expectativa de etiquetas a `['Portada', 'Productos', 'Proveedores', 'Categorías', 'Estafadores', 'Ajustes']`. Mantener pruebas existentes de publicación intactas.
4. `app.routes.spec.ts` → añadir pruebas (nuevo `describe` o ampliar el estilo existente):
   - Localiza `routes.find((r) => r.path === '')` con `authGuard`.
   - Comprueba que las tres rutas `estafadores`, `estafadores/nuevo`, `estafadores/:id` existen como hijas.
   - `indexOf('estafadores/nuevo') < indexOf('estafadores/:id')`.
   - `indexOf('estafadores') > indexOf('categorias')` y `indexOf('estafadores') < indexOf('ajustes')`.
   - Títulos exactos y carga lazy devuelve `ScammerList`, `ScammerEditor`, `ScammerEditor` (importar componentes para comparar identidad).
   - `canActivate` de las hijas es `undefined` (protegidas por el `authGuard` del padre).

**Verificación:** `npm test` y `npm run build` en backoffice; confirmar que las rutas lazy compilan y no añaden warnings nuevos.

---

### Tarea 7 — Backoffice: E2E, AXE y responsive

**Cubre:** diseño §8.9, §8.10 (E2E), §8.11 (solo ejecución con autorización).

**Archivos:** `e2e/support/admin.ts`, `e2e/scammers.spec.ts`, `e2e/a11y.spec.ts`, `e2e/responsive.spec.ts`.

**`e2e/support/admin.ts`:**

- Añadir `'marketplace_scammers'` a `TABLES` (limpieza de `resetE2eRows`, que borra por `user_id`; sin FKs entrantes).
- Añadir:
  ```ts
  export interface SeedScammer {
    id: string;
    name: string;
    phone: string;
  }

  export async function seedScammer(
    userId: string,
    overrides: { name?: string; phone?: string; address?: string; details?: string } = {},
  ): Promise<SeedScammer>
  ```
  Implementación con `userRequest('/rest/v1/marketplace_scammers', { method:'POST', headers:{ Prefer:'return=representation' }, body: JSON.stringify({ user_id: assertUuid(userId), name, phone, address, details }) })`, donde los valores por defecto generan nombre y teléfono únicos válidos (nombre `Estafador E2E <suffix>`, teléfono con 5–15 dígitos únicos; dirección y detalles por defecto `''` o valores E2E). Lanza error si `!response.ok` o si no devuelve fila.

**`e2e/scammers.spec.ts`:**

Usar `signIn(page)` y aserciones por roles/labels; no pulsar «Publicar cambios» en ningún test. Registrar peticiones a `/functions/v1/marketplace-rebuild` y afirmar que no hubo ninguna.

1. **CRUD completo con todos los campos y búsqueda:**
   - Login → clic en sidebar `Estafadores` → URL `/estafadores`, título `Estafadores — NexVenta Backoffice`, heading nivel 1 `Estafadores`.
   - Clic `Nuevo registro` → URL `/estafadores/nuevo`, título `Nuevo registro — NexVenta Backoffice`, heading `Nuevo registro`.
   - Rellenar `#scammer-name`, `#scammer-phone` (formato con `+`/espacios), `#scammer-address`, `#scammer-details` (con salto de línea y emoji); guardar.
   - Esperar URL `/estafadores/[0-9a-f-]{36}$` y anuncio `Registro guardado.`; recargar y verificar que los campos conservan los valores.
   - Volver al sidebar `Estafadores`; verificar fila con los datos; búsqueda por nombre (mayúsculas/parcial) encuentra la fila; limpiar y búsqueda por dígitos del teléfono encuentra la fila.
   - Editar manteniendo el mismo teléfono (cambiar nombre/dirección/detalles) → guardar → anuncio `Registro guardado.` sin navegación; recargar y verificar.
   - Volver a lista; abrir `Eliminar <nombre>` → diálogo `Eliminar registro` visible, contiene el copy exacto con nombre y teléfono; `Cancelar` cierra y devuelve foco al botón; reabrir y confirmar `Eliminar registro` → anuncio `Registro eliminado.`, fila desaparece; foco en el `h1` si aplica.
2. **Alta solo con teléfono y acciones accesibles:**
   - Ir a `/estafadores/nuevo`; rellenar solo `#scammer-phone`; guardar; recargar y comprobar que solo está el teléfono.
   - En `/estafadores`, la fila muestra `—` en nombre/alias, dirección y detalles; los controles tienen nombres accesibles `Editar <teléfono>` y `Eliminar <teléfono>`; búsqueda por dígitos encuentra la fila.
3. **Duplicado con distinto formato:**
   - Crear registro con teléfono `+53 5555 0101` (o formato único equivalente con 10 dígitos).
   - Ir a `/estafadores/nuevo` y enviar `(53) 5555-0101`; comprobar que sigue en `/estafadores/nuevo`, que `#scammer-phone-error` muestra `Ya existe un registro con ese teléfono.` y que el resumen `role="alert"` lo contiene; en la lista solo existe un registro con esos dígitos.

**`e2e/a11y.spec.ts`:** añadir dentro del `describe` autenticado (con `seedScammer` cuando haga falta):
- `estafadores`: sembrar registro, ir a `/estafadores`, verificar título/heading/fila visible y `await expectNoAxeViolations(page)`.
- `nuevo registro de estafador`: ir a `/estafadores/nuevo`, verificar título/heading y AXE.
- `editor de estafador`: sembrar, ir a `/estafadores/${id}`, verificar título/heading y que `#scammer-phone` tenga el teléfono sembrado; AXE.
- `diálogo de eliminar estafador`: sembrar, ir a `/estafadores`, abrir el primer `Eliminar ...`, verificar diálogo visible y AXE.

**`e2e/responsive.spec.ts`:**
- Importar `seedScammer`; sembrar un registro al inicio del test principal.
- Añadir a `screens`: `/estafadores` (heading `Estafadores`, `readySelector: '.ledger tbody tr'`), `/estafadores/nuevo` (heading `Nuevo registro`), `/estafadores/${scammer.id}` (heading `Editar registro`). Mantener anchos `320, 375, 768, 1024, 1440`.
- Nuevo test `sin overflow horizontal en el diálogo de eliminar registro`: en cada ancho, ir a `/estafadores`, abrir `Eliminar ...`, verificar diálogo `Eliminar registro` visible y `expectNoHorizontalOverflow`, cancelar.
- Extender/duplicar la prueba de `reducedMotion`: con un registro sembrado en `/estafadores`, emular `reducedMotion: 'reduce'`, verificar que las duraciones de transición de `.ledger tbody tr` son ≤ 0.0001 (si las filas nuevas usan la misma clase/tokens globales; si no aplica transición, asegurar que el test refleja el estilo real sin inventar animaciones).

**Verificación local:** `npm test`, `npm run build`, `npm run format:check` en backoffice. La ejecución real de E2E queda para **G4**.

**Puerta G4 (E2E reales):** solo con autorización explícita. Preparar entorno sin imprimir secretos:
- Cargar credenciales de Supabase/Management API desde `nexventa-marketplace/.secrets/deploy.env` (o `.secrets/deploy.env` del backoffice).
- `E2E_EMAIL=e2e-backoffice@example.com` y contraseña aleatoria por entorno (no reutilizar contraseña de producción ni imprimirla).
- Ejecutar `npm run e2e -- e2e/scammers.spec.ts e2e/a11y.spec.ts e2e/responsive.spec.ts` (o todos los E2E si el dueño lo autoriza). El `global-setup`/`global-teardown` limpian solo filas del usuario E2E, incluida `marketplace_scammers`.
- Resultado esperado: todos los tests verdes, AXE 0 violaciones y sin overflow horizontal.

---

### Tarea 8 — Revisión final, verificación y puertas de cierre

**Cubre:** diseño §8.11, §10 y reglas de revisión del proyecto.

1. **Verificación local completa:** ejecutar comandos de la sección 4 en ambos repos. Revisar que no haya warnings nuevos de build/CSS.
2. **Revisión adversaria del diff completo contra el diseño y el plan:**
   - **Seguridad/RLS:** `revoke all` de `public`, `anon`, `authenticated`, `service_role`; `grant` solo `authenticated`; política `marketplace_scammers_own` `for all to authenticated` con `using` y `with check` `(select auth.uid()) = user_id`; sin RPC; sin objetos en Storage; sin secretos en código/logs/docs; sin cambios en feed/storefront.
   - **Datos personales:** validaciones de longitud y dígitos coherentes entre TS y SQL; unicidad por dueño; `phone_digits` solo dígitos ASCII; `details` sin recortar; `name`/`address`/`phone` recortados en app.
   - **Aislamiento:** `ScammerStore` no participa en `publicationState` ni `MarketplaceStore`; ningún trigger toca `marketplace_settings`/`marketplace_listings`; `ScammerStore` limpia señales al cambiar identidad y descarta respuestas en vuelo; `loadAll()` idempotente; componentes llaman siempre a `loadAll()`.
   - **Publicación:** ningún test ni código pulsa «Publicar cambios»; confirmar por búsqueda que `marketplace_scammers` no aparece en `supabase/functions/`, `src/` del marketplace, `public/` ni storefront.
   - **Accesibilidad/UI:** etiquetas, `aria-required`, `aria-invalid`, `aria-describedby`, `role="alert"`, `role="status"`, foco inicial/trampa/devolución del diálogo, tabla apilada ≤48rem, copy exacto y rutas/títulos.
   - **Cobertura de tests:** comprobar que cada caso de las Tareas 1–7 existe y pasa.
   - Si existe la skill `security-review` disponible, cargarla y aplicarla al diff final; si no, dejar constancia de la revisión manual con esta checklist. Corregir los hallazgos antes de pedir G5.
3. **Declarar estado real:** no afirmar «completo» ni «verificado» sin la salida de los comandos/tests correspondientes; reportar cualquier verificación no ejecutada (p. ej. SQL/E2E si el dueño aún no autorizó G2–G4) como pendiente con su riesgo residual.
4. **Puerta G5 (commits):** pedir autorización explícita y confirmar alcance exacto. Commits propuestos:
   - Marketplace, un commit: `feat(scammers): add private scammers table, RLS and SQL test` con `supabase/migrations/0005_marketplace_scammers.sql`, `0005_marketplace_scammers.down.sql`, `supabase/tests/marketplace_scammers_rls.sql`, `docs/OPERATIONS.md`, `docs/superpowers/specs/2026-12-18-estafadores-design.md`, `docs/superpowers/plans/2026-12-18-estafadores.md`. **Nunca añadir `odd/`.**
   - Backoffice, commits sugeridos (o uno solo si el dueño lo prefiere): (1) `feat(scammers): add scammers domain and isolated store` con dominio/store y sus specs; (2) `feat(scammers): add private scammers list, editor and navigation` con componentes/CSS/specs, rutas, shell y specs; (3) `test(scammers): cover private scammers CRUD, AXE and responsive` con `e2e/**` nuevos/modificados.
   - Antes de cada commit revisar `git status --short` y `git diff --cached --stat` para excluir archivos ajenos.
5. **Puerta G6 (push):** solo con autorización explícita por repo. No asumir que el push desencadena deploy (el backoffice no dispara Workers Builds actualmente). Tras push del marketplace, verificar que no cambió el código servido del storefront/feed y que el feed no referencia `marketplace_scammers` si se autorizó verificación pública.
6. **Puerta G7 (despliegue backoffice):** solo con autorización explícita, tras migración aplicada (G2). Cargar `CLOUDFLARE_ACCOUNT_ID` y `CLOUDFLARE_API_TOKEN` desde `nexventa-marketplace/.secrets/deploy.env` sin imprimirlos; ejecutar `node node_modules\wrangler\bin\wrangler.js deploy` desde `C:\Users\DanysDev\Projects\nexventa-backoffice`; capturar versión; verificar producción (`/login` responde 200 y assets nuevos servidos, sin errores). No desplegar storefront ni feed. Rollback de código: revertir commits del backoffice y redesplegar/rollback de Workers si se autoriza; rollback de BD: solo `0005...down.sql` con autorización explícita (destructivo).

---

## 6. Self-review del plan contra el diseño aprobado

### Cobertura del diseño

| Diseño | Tarea(s) |
| --- | --- |
| §8.1 Tabla, constraints, índices, trigger, RLS, privilegios, rollback | Tarea 1 |
| §8.2 Normalización/validación/unicidad teléfono | Tareas 1, 2, 3, 4, 5 |
| §8.3 Límites y validación otros campos | Tareas 1, 2, 5 |
| §8.4 Aislamiento marketplace/publicación y por identidad | Tareas 1 (SQL), 3 (store), 5/6 (sin publicación), 8 (revisión) |
| §8.5 Sidebar y rutas | Tarea 6 |
| §8.6 Dominio y `ScammerStore` | Tareas 2 y 3 |
| §8.7 Lista, búsqueda, estados, tabla, diálogo | Tarea 4 |
| §8.8 Editor, estados, formulario, guardado, anuncio | Tarea 5 |
| §8.9 Accesibilidad y responsive | Tareas 4, 5, 6, 7, 8 |
| §8.10 Pruebas unitarias, SQL, E2E, AXE y docs | Tareas 1–8 |
| §8.11 Orden de despliegue y rollback | Sección 3 y Tarea 8 |

### Consistencia de tipos e interfaces

- `MarketplaceScammer`, `ScammerDraft`, `SaveScammerInput`, `ScammerProblem`, `ScammerProblemField`, `SCAMMER_LIMITS` se definen solo en `core/domain/scammers.ts` y se importan en store, componentes, specs y E2E (estos últimos por HTTP). No hay campos duplicados con nombres distintos.
- `ScammerStore` expone `scammers`, `loading`, `error`, `loaded`, `loadAll(): Promise<void>`, `saveScammer(input): Promise<string>`, `deleteScammer(id): Promise<void>`, idéntico a lo que consumen lista, editor y specs.
- `mapScammerRow` es exportada para los tests del store; `SCAMMER_SELECT` refleja exactamente las columnas leídas (`id, name, phone, address, details, updated_at`).
- Rutas, títulos y marcador de historial (`scammerSaved`) coinciden entre `app.routes.ts`, editor, tests y E2E.
- Copy y nombres accesibles coinciden con el diseño: `Estafadores`, `Nuevo registro`, `Editar registro`, `Eliminar registro`, `Registro guardado.`, `Registro eliminado.`, `Cargando registros…`, `Cargando registro…`.

### Decisiones explícitas del plan (revisables por el dueño)

1. **Contador con búsqueda:** el sustantivo concuerda con el total N (`M de N registros`; `1 de 1 registro`), cubriendo los ejemplos del diseño.
2. **Barra superior siempre visible:** enlace `Nuevo registro` y campo `Buscar` se renderizan también en estados de carga/vacío/error; en estado vacío prevalece el panel de vacío y el campo sigue disponible.
3. **Error de duplicado de servidor:** se guarda en `serverPhoneError` para mostrarse a la vez en el campo teléfono y en el resumen `role="alert"`; se limpia al editar el teléfono.
4. **Helper del teléfono:** `id="scammer-phone-hint"`; cuando hay error, `aria-describedby` incluye hint y error.
5. **Helper E2E `seedScammer`:** firma con `overrides` opcional para reutilizarlo en AXE/responsive y duplicados.
6. **Columna generada:** el check de 5–15 dígitos se declara como constraint de tabla nombrada `marketplace_scammers_phone_digits_check` (Postgres lo permite sobre columna generada `stored`).
7. **Actualización de estado del diseño:** se corrige la cabecera de «borrador para aprobación del dueño» a «aprobado por el dueño (2026-12-18)» sin tocar el contenido técnico.
8. **Orden de problemas:** `phone`, `name`, `address`, `details` para que el primer error lanzado por `saveScammer` sea determinista.

### Riesgos residuales y focos de revisión

- **RLS/privilegios:** un `revoke` omitido o un `grant` a `service_role` rompería el aislamiento; el test SQL debe cubrir las cuatro operaciones para `anon` y `service_role` y la ausencia de grants.
- **Normalización de teléfono:** debe ser idéntica en TS (`\D` ASCII) y SQL (`[^0-9]`). Un desacuerdo permitiría duplicados o rechazos inesperados.
- **Carreras de identidad:** el `effect` de Angular se ejecuta de forma programada; por eso todas las operaciones llaman a `syncIdentity()` y capturan generación. Los tests de respuestas en vuelo son obligatorios.
- **Presupuesto CSS:** ambos componentes nuevos deben quedar ≤ 4 kB para no añadir warnings; si se excede, recortar estilos manteniendo tokens y accesibilidad.
- **Aislamiento público:** confirmar que ningún archivo de marketplace fuera de migración/tests/docs menciona `marketplace_scammers`, y que `PublicationSnapshot`/`MarketplaceStore` no cambian.
- **Datos reales:** ninguna prueba local toca Supabase; la prueba SQL y los E2E reales solo se ejecutan tras G2–G4. El rollback de datos es irreversible y no se ejecuta sin autorización separada.

### Proporción

El plan se divide en 8 tareas pequeñas y verificables por repo, con TDD en dominio/store/componentes/rutas, una prueba SQL transaccional y E2E acotados a lista/editor/diálogo. No se añaden features fuera del diseño (sin papelera, importación, paginación, búsqueda servidor, RPC, cambios de feed/storefront ni toques a `odd/`).

---

## 7. Handoff de ejecución

No iniciar la implementación hasta que el dueño:

1. Revise este plan y confirme que las decisiones explícitas de la sección 6 son correctas.
2. Elija el método de ejecución:
   - **A. `executing-plans` nativo** (implementación inline en esta sesión, tarea por tarea con TDD y gates).
   - **B. `subagent-driven-development`** (subagentes por tarea con revisión entre tareas).
3. Autorice explícitamente cada puerta cuando llegue el momento (G2 aplicar migración, G3 SQL real, G4 E2E reales, G5 commits, G6 push, G7 despliegue). Las respuestas «Aprobado» para el diseño o para el plan **no** autorizan por sí solas esas operaciones.
