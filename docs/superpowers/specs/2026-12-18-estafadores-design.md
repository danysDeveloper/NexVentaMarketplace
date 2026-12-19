# Diseño — Sección privada de Estafadores en el backoffice

**Fecha:** 2026-12-18  
**Estado:** aprobado por el dueño (2026-12-18)  
**Ruta:** SDD Critical (datos personales, tabla nueva, RLS y migración)  
**Feature:** registro interno de clientes reportados como estafadores, solo en el backoffice

---

## 1. Intención

El dueño necesita una sección privada en el backoffice para llevar el control manual de
clientes reportados como estafadores. Cada registro guarda:

- **Nombre o alias** (opcional).
- **Teléfono** (obligatorio y único).
- **Dirección** (opcional).
- **Detalles** (opcional), para explicar cómo se ejecuta la estafa.

La sección permite **listar/buscar, crear, editar y eliminar** registros manualmente. No
existe formulario público y nada de esta información se muestra en el marketplace, el
storefront, el feed, el sitemap ni los datos estructurados.

## 2. Por qué ahora y qué significa éxito

Hoy el backoffice gestiona productos, proveedores, categorías y portada; los reportes de
estafadores no tienen un lugar privado donde conservarse. El éxito de esta feature es:

- El dueño puede registrar un teléfono reportado con solo el teléfono como dato obligatorio,
  y completar el resto cuando lo tenga.
- Puede encontrar rápidamente un registro por nombre/alias, teléfono, dirección o detalles.
- No puede duplicar accidentalmente el mismo teléfono escrito con distinto formato.
- Los datos quedan aislados por cuenta con RLS owner-only y fuera de cualquier flujo público
  o de publicación.
- Editar estos registros **no** marca «Cambios sin publicar» ni requiere pulsar «Publicar
  cambios».

## 3. Objetivos

- Añadir **Estafadores** al sidebar justo después de **Categorías**.
- Ofrecer `/estafadores`, `/estafadores/nuevo` y `/estafadores/:id` con CRUD completo.
- Guardar los cuatro campos con validaciones coherentes entre UI y base de datos.
- Garantizar teléfono obligatorio y único por dueño, ignorando espacios, guiones,
  paréntesis y prefijo `+` al comparar.
- Mantener el registro aislado del marketplace y del estado de publicación.
- Cumplir accesibilidad (AXE 0), foco visible, navegación semántica y responsive sin overflow
  horizontal de 320 a 1440 px.

## 4. No objetivos (fuera de alcance)

- No mostrar estafadores en el marketplace, storefront, feed, búsqueda pública, sitemap ni
  JSON-LD.
- No añadir formularios públicos ni permitir que clientes reporten desde la tienda.
- No tocar `marketplace_listings`, `marketplace_categories`, `marketplace_settings`,
  `marketplace_home_blocks`, `marketplace_suppliers` ni sus triggers.
- No modificar `supabase/functions/marketplace-feed`, `marketplace-rebuild`,
  `public/`, `src/` del marketplace ni el storefront.
- No añadir papelera, historial de cambios, restauración ni borrado lógico.
- No añadir importación/exportación CSV, adjuntos, imágenes ni teléfonos asociados.
- No añadir paginación ni búsqueda del lado servidor en esta iteración.
- No cambiar el flujo manual «Publicar cambios» ni disparar rebuilds.
- No tocar `odd/` sin trackear ni otras tareas ajenas.

## 5. Anti-objetivos (qué haría fallar la feature)

- Que un usuario `anon` o `service_role` pueda leer, insertar, editar o borrar registros.
- Que un usuario autenticado pueda ver o modificar registros de otro `user_id`.
- Que los datos aparezcan en el feed, storefront o cualquier respuesta pública.
- Que guardar un registro modifique `updated_at` de datos del marketplace o active «Cambios
  sin publicar».
- Que un teléfono repetido con distinto formato (`+53 5555 0101` vs `(53) 5555-0101`) se
  acepte como registro nuevo.
- Que la UI permita guardar sin teléfono o con más longitud de la que acepta la base.
- Que la sección rompa la navegación, el foco, AXE o el layout a 320 px.

## 6. Restricciones

- Repositorios reales:
  - `C:\Users\DanysDev\Projects\nexventa-marketplace` (migración, test SQL, docs, sin
    cambios de storefront/feed).
  - `C:\Users\DanysDev\Projects\nexventa-backoffice` (dominio, store, UI, rutas, tests).
- Angular 22 standalone con signals; no usar `standalone: true`, `OnPush` explícito,
  `@HostBinding`/`@HostListener`, `ngClass`/`ngStyle` ni `CommonModule`.
- Supabase Postgres con RLS. El feed solo tiene acceso de lectura a tablas públicas; las
  tablas privadas existentes usan RLS owner-only y privilegios solo para `authenticated`.
- No aplicar migraciones, no ejecutar SQL contra el proyecto real, no ejecutar E2E contra
  Supabase real y no desplegar sin autorización explícita y separada para cada operación.
- No hacer commit/push/merge a `main` sin autorización explícita.
- No borrar ni alterar datos del dueño, objetos de Storage existentes ni
  `C:\Users\DanysDev\Desktop\nexventa-acceso.txt`.
- Las credenciales se leen de los archivos de secretos existentes sin imprimir sus valores.
- Responder y documentar en español.

## 7. Enfoques considerados

### A. Tabla privada nueva + CRUD directo + RLS owner-only (elegido)

Crear `public.marketplace_scammers` con una fila por registro, RLS `auth.uid() = user_id` y
un índice único sobre `(user_id, dígitos del teléfono)`. El backoffice usa un store dedicado
con CRUD directo sobre la tabla (inserción, actualización y borrado son de una sola fila, no
necesitan RPC transaccional).

**Ventajas:** aislamiento total de proveedores y del catálogo; superficie mínima; sin RPC
extra que asegurar; la unicidad la garantiza la base; fácil de probar con SQL y RLS.
**Costes:** una tabla y un store nuevos; sin búsqueda/paginación del lado servidor en esta
iteración.

### B. Reutilizar `marketplace_suppliers` con un indicador de tipo (descartado)

Mezclaría proveedores y reportes de estafadores en la misma tabla y en los mismos flujos de
UI, asignación a productos y borrado en cascada. Aumenta el riesgo de exponer datos privados
en flujos de proveedores y las reglas de unicidad/obligatoriedad son distintas (en
proveedores el nombre es obligatorio; aquí lo es el teléfono).

### C. Guardar solo en el navegador (`localStorage`/IndexedDB) (descartado)

Los datos se perderían al cambiar de equipo o limpiar el navegador, no habría respaldo ni
control de acceso real y no se podría auditar la RLS. La intención es conservar datos con
acceso restringido en Supabase.

**Decisión del dueño:** opción A.

## 8. Diseño detallado

### 8.1 Modelo de datos y migración

Migración aditiva e idempotente:
`supabase/migrations/0005_marketplace_scammers.sql`.

Tabla `public.marketplace_scammers`:

| Columna | Tipo / restricción | Notas |
| --- | --- | --- |
| `id` | `uuid primary key default gen_random_uuid()` | |
| `user_id` | `uuid not null references auth.users (id) on delete cascade` | dueño del registro |
| `name` | `text not null default ''`, `char_length(name) <= 120` | nombre o alias opcional |
| `phone` | `text not null`, `char_length(btrim(phone)) between 1 and 40` | teléfono tal como lo escribe el dueño (recortado por la app) |
| `phone_digits` | `text generated always as (regexp_replace(phone, '[^0-9]', '', 'g')) stored` | solo dígitos; se usa para unicidad |
| `address` | `text not null default ''`, `char_length(address) <= 300` | dirección opcional |
| `details` | `text not null default ''`, `char_length(details) <= 4000` | detalles opcionales; conserva saltos de línea y emojis |
| `created_at` | `timestamptz not null default now()` | |
| `updated_at` | `timestamptz not null default now()` | trigger `touch_updated_at()` ya existente |

Restricciones e índices:

- Check de `phone_digits`: `char_length(phone_digits) between 5 and 15`.
- Índice único `marketplace_scammers_user_phone_unique` sobre
  `(user_id, phone_digits)`. La unicidad es **por dueño**: dos cuentas distintas podrían
  tener el mismo teléfono en sus propios registros privados.
- Índice de apoyo para el listado: `marketplace_scammers_user_updated_idx` sobre
  `(user_id, updated_at desc)`.
- Trigger `marketplace_scammers_touch_updated_at` (`before update`, `for each row`) usando
  `public.touch_updated_at()`.
- No se modifican tablas, funciones ni triggers existentes.

RLS y privilegios, siguiendo el patrón de `0003_marketplace_suppliers.sql`:

- `alter table public.marketplace_scammers enable row level security;`
- Política `marketplace_scammers_own` `for all to authenticated` con
  `using ((select auth.uid()) = user_id)` y `with check ((select auth.uid()) = user_id)`.
- `revoke all` sobre la tabla de `public`, `anon`, `authenticated` y `service_role`.
- `grant select, insert, update, delete` sobre la tabla a `authenticated`.

Rollback: `supabase/migrations/0005_marketplace_scammers.down.sql` con
`drop table if exists public.marketplace_scammers;`. Es **destructivo** (elimina todos los
registros) y solo se ejecuta con autorización explícita.

### 8.2 Normalización y unicidad del teléfono

- `normalizeScammerPhone(value)`: elimina todo lo que no sea dígito ASCII (`\D`).
- El teléfono visible se guarda recortado (`trim`), conservando el formato que escribió el
  dueño (`+53 5555 0101`, `(53) 5555-0101`, etc.).
- La comparación de duplicados y el índice único usan solo los dígitos. Por tanto
  `+53 5555 0101` y `(53) 5555-0101` son el mismo teléfono.
- Validación de teléfono:
  - Vacío o solo espacios → `Escribe el teléfono.`
  - Más de 40 caracteres tras `trim` → `El teléfono admite hasta 40 caracteres.`
  - Menos de 5 o más de 15 dígitos → `Escribe un teléfono con entre 5 y 15 dígitos.`
  - Duplicado en los registros cargados del dueño (excluyendo el registro en edición) →
    `Ya existe un registro con ese teléfono.`
- La base de datos repite las reglas de longitud/dígitos y el índice único. Si una escritura
  concurrente provoca `23505`, el store lo traduce al mismo mensaje
  `Ya existe un registro con ese teléfono.`

### 8.3 Límites y validación de los demás campos

- `name`: opcional; se recorta; máximo 120 caracteres. Vacío se guarda como `''`.
- `address`: opcional; se recorta; máximo 300 caracteres. Vacío se guarda como `''`.
- `details`: opcional; se conserva tal cual (sin recortar, preservando saltos de línea y
  emojis); máximo 4000 caracteres.
- La UI valida longitudes con `.length` (unidades UTF-16) y `maxlength`; la base usa
  `char_length` (puntos de código). Como `.length` es mayor o igual que `char_length`, todo
  valor aceptado por la UI cabe en la base.
- El formulario usa `novalidate` y validación propia, mostrando errores por campo asociados
  con `aria-describedby`, `aria-invalid` y un resumen con `role="alert"`, siguiendo el patrón
  del editor de proveedores.
- Campos obligatorios: solo `phone` (`aria-required="true"` y check en BD).

### 8.4 Aislamiento del marketplace y de la publicación

- El nuevo store (`ScammerStore`) es independiente de `MarketplaceStore`. No se añade la
  tabla a `MarketplaceStore.loadAll()` ni a `PublicationSnapshot`/`publicationState`.
- `ScammerStore` carga los datos solo al entrar en `/estafadores` o en sus editores, mediante
  un método `loadAll()` con deduplicación de peticiones en curso (patrón del store actual).
- `ScammerStore` observa la identidad autenticada (`Auth.user()?.id`). Al cerrar sesión o
  entrar otra cuenta en la misma SPA, limpia inmediatamente `scammers`, `error`, `loading` y
  `loaded`, e invalida las peticiones en vuelo de la identidad anterior. Toda respuesta
  asíncrona (carga, guardado o borrado) se descarta si el usuario autenticado ya no coincide
  con el capturado al iniciar la operación. Nunca se muestran datos de otra cuenta desde la
  caché del store.
- Ningún trigger de `marketplace_scammers` escribe en `marketplace_settings` ni en otras
  tablas del catálogo. Crear, editar o eliminar un registro no cambia el estado de
  publicación.
- `supabase/functions/marketplace-feed`, `marketplace-rebuild`, el storefront y el `src/` del
  marketplace no se modifican. El feed no referencia `marketplace_scammers`.
- `anon` y `service_role` no tienen privilegios sobre la tabla; solo `authenticated` con RLS
  owner-only puede operar sobre sus filas.

### 8.5 Navegación y rutas del backoffice

- `navItems` en `shell.ts`, en este orden exacto:
  `Portada`, `Productos`, `Proveedores`, `Categorías`, **`Estafadores`**, `Ajustes`.
- La entrada usa `/estafadores` y se renderiza en el `nav.sidebar` existente con
  `routerLinkActive` y `ariaCurrentWhenActive="page"`.
- Rutas hijas del shell autenticado, después de `categorias` y antes de `ajustes`:
  - `estafadores` → `ScammerList`, título `Estafadores — NexVenta Backoffice`.
  - `estafadores/nuevo` → `ScammerEditor`, título `Nuevo registro — NexVenta Backoffice`.
  - `estafadores/:id` → `ScammerEditor`, título `Editar registro — NexVenta Backoffice`.
  - `estafadores/nuevo` debe declararse antes de `estafadores/:id`.
- Componentes lazy en `src/app/features/scammers/`.

### 8.6 Dominio y store

`src/app/core/domain/scammers.ts` (funciones puras, sin Angular/Supabase):

- Tipos: `MarketplaceScammer` (`id`, `name`, `phone`, `address`, `details`, `updatedAt`),
  `ScammerDraft`, `SaveScammerInput` (`id: string | null`), `ScammerProblem`,
  `ScammerProblemField` (`name | phone | address | details`).
- Constantes `SCAMMER_LIMITS`: `name: 120`, `phone: 40`, `address: 300`, `details: 4000`,
  `phoneDigitsMin: 5`, `phoneDigitsMax: 15`.
- `normalizeScammerPhone(value)`.
- `emptyScammerDraft()`, `scammerDraftFrom(scammer)`.
- `scammerProblems(draft, existing, editingId)` con los mensajes de las secciones 8.2 y 8.3.
- `scammerFieldError(problems, field)`.
- `filterScammers(scammers, query)`:
  - Consulta vacía → devuelve todos, conservando el orden.
  - Texto (sin distinguir mayúsculas ni tildes) → busca en nombre/alias, teléfono,
    dirección y detalles.
  - Si la consulta contiene solo caracteres telefónicos (`+`, dígitos, espacios, paréntesis,
    punto, guion) y al menos un dígito → compara contra los dígitos del teléfono, de modo que
    `5550101` encuentra `+53 5555 0101`.
  - Preserva el orden de entrada.
- `scammerLabel(scammer)` para nombres accesibles y diálogo: `name.trim()` si existe; si no,
  `phone`.

`src/app/core/data/scammers.ts` con `@Service() ScammerStore`:

- Inyecta `Auth` y `SUPABASE_CLIENT`; usa `inject()`.
- Señales: `scammers`, `loading`, `error`, `loaded`.
- `SCAMMER_SELECT = 'id, name, phone, address, details, updated_at'`.
- Aislamiento por identidad: guarda el `ownerId` actual y usa un `effect` sobre
  `auth.user()?.id`. Si cambia (incluido pasar a `null` al cerrar sesión), limpia las señales
  y avanza un token de generación. Cada operación asíncrona captura `userId` y generación al
  empezar, y solo aplica su resultado a las señales locales si ambos siguen coincidiendo con
  la sesión actual; si no, descarta la respuesta sin lanzar error a la pantalla.
- `loadAll()`: consulta `.from('marketplace_scammers')`, filtra por `user_id`,
  ordena por `updated_at desc` y `id asc` (desempate estable), limita a 1000 filas. Si ya está
  cargado para la identidad actual, devuelve sin red; si hay una carga en curso para la misma
  identidad, devuelve esa misma promesa; si cambió la identidad, empieza una carga nueva tras
  limpiar el estado. Error de carga:
  `No se pudieron cargar los registros. Reintenta.` (o el mensaje de sesión/permiso que
  corresponda), siempre que la identidad siga siendo la misma.
- `mapScammerRow(value)` exportada para tests; descarta filas sin `id` o `phone`; los campos
  opcionales ausentes se leen como `''`; `updatedAt` como string.
- `saveScammer(input)`:
  - Valida con `scammerProblems(input, this.scammers(), input.id)` y lanza el primer mensaje
    si hay problemas.
  - Requiere cliente y usuario autenticado.
  - **Alta:** `insert({ user_id, name: trimmed, phone: trimmed, address: trimmed, details })`
    con `.select(SCAMMER_SELECT).single()`.
  - **Edición:** `update({ name: trimmed, phone: trimmed, address: trimmed, details })`
    filtrado por `id` y `user_id`, con `.select(SCAMMER_SELECT).maybeSingle()`. Si no se
    devuelve fila → `No se encontró el registro.`
  - Inserta o reemplaza la fila en la señal local (solo si la identidad no cambió durante la
    petición) y reordena con el mismo criterio que `loadAll`; devuelve el `id`.
  - `23505` → `Ya existe un registro con ese teléfono.`; `42501` y sesión usan el mapeo
    habitual; fallback `No se pudo guardar. Reintenta.`
- `deleteScammer(id)`:
  - `delete()` filtrado por `id` y `user_id` con `.select('id')`.
  - Si no se devuelve fila → `No se pudo eliminar el registro. Reintenta.`
  - Quita la fila de la señal local solo si la identidad no cambió durante la petición;
    fallback `No se pudo eliminar. Reintenta.`
- No hace llamadas a Storage ni a funciones de rebuild/publicación.

### 8.7 Pantalla `/estafadores` (`ScammerList`)

- Título `Estafadores` y texto introductorio:
  `Registra clientes reportados como estafadores. Esta información solo se ve en el backoffice.`
- Al entrar, llama siempre a `ScammerStore.loadAll()`, aunque `loaded()` sea `true`; el
  store responde sin red si ya está cargado para el usuario actual y recarga si cambió la
  identidad.
- Barra superior con:
  - Enlace `Nuevo registro` a `/estafadores/nuevo`.
  - Campo de búsqueda visible con etiqueta `Buscar`, `type="search"`, `autocomplete="off"`,
    placeholder `Nombre, teléfono, dirección o detalles`, que alimenta
    `filterScammers`. La búsqueda es local sobre los registros cargados y no persiste al
    salir de la pantalla.
- Estados:
  - Cargando (sin datos aún): panel `Cargando registros…`.
  - Error de carga sin datos: panel `No se pudieron cargar los registros` con el mensaje
    `role="alert"` y botón `Reintentar`.
  - Sin registros: panel `Aún no hay registros.` con copy
    `Registra el primer teléfono reportado para llevar el control en el backoffice.`
  - Con registros y búsqueda sin coincidencias: mensaje
    `No hay registros que coincidan con la búsqueda.` (el campo de búsqueda sigue visible).
- Contador con `role="status"`:
  - Sin búsqueda activa: `N registros` / `1 registro`.
  - Con búsqueda activa: `M de N registros` / `1 de N registros` según corresponda.
- Tabla con `caption` oculto `Estafadores, ordenados por actualización más reciente` y
  columnas:
  1. `Nombre o alias`
  2. `Teléfono`
  3. `Dirección`
  4. `Detalles`
  5. `Acciones`
- En cada fila:
  - Campos opcionales vacíos se muestran como `—`.
  - `details` conserva saltos de línea (`white-space: pre-line`) y envuelve palabras largas
    (`overflow-wrap: anywhere`).
  - En Acciones: enlace `Editar` a `/estafadores/:id` y botón `Eliminar`. Ambos incluyen el
    nombre/alias o, si no existe, el teléfono en su nombre accesible:
    `Editar <etiqueta>` (parte visible `Editar` + texto oculto ` <etiqueta>`) y
    `aria-label="Eliminar <etiqueta>"`.
  - En `<= 48rem` la tabla se convierte en filas apiladas con etiquetas por celda
    (`.cell-label` / `.cell-value`), sin scroll horizontal, siguiendo el patrón de
    `SupplierList`.
- Diálogo de eliminación (modal accesible):
  - Título: `Eliminar registro`.
  - Copy: `Se eliminará el registro de «<nombre o alias>» (<teléfono>). Esta acción no se
    puede deshacer.` Si no hay nombre/alias:
    `Se eliminará el registro de «<teléfono>». Esta acción no se puede deshacer.`
  - Botones: `Eliminar registro` (principal, enfocado al abrir) y `Cancelar`. Estado ocupado:
    `Eliminando…`.
  - Comportamiento: trampa de foco Tab/Shift+Tab, Escape/backdrop/Cancelar cierran solo si
    no está eliminando, devolución del foco al disparador al cancelar. Si falla el borrado,
    el error se muestra dentro del diálogo con `role="alert"`, el diálogo permanece abierto y
    el botón se reactiva.
  - Al confirmar con éxito: se cierra el diálogo, la fila desaparece, se anuncia
    `Registro eliminado.` en la región `role="status"` y el foco pasa al título de la página.
- Anuncios accesibles con `role="status"` y `aria-live="polite"`; temporizador cancelado en
  `ngOnDestroy`.

### 8.8 Pantallas `/estafadores/nuevo` y `/estafadores/:id` (`ScammerEditor`)

- Título según modo: `Nuevo registro` o `Editar registro`.
- Al iniciar:
  - Llama siempre a `loadAll()` (sin condicionar a `loaded()`), con el mismo comportamiento
    idempotente y de aislamiento por identidad que la lista.
  - Mientras carga sin datos: panel `Cargando registro…`.
  - Si falla la carga sin datos: panel `No se pudo cargar el registro` con mensaje
    `role="alert"`, botón `Reintentar` y enlace `Volver`.
  - Si el `id` de la ruta no existe tras cargar: panel `No se encontró el registro` con
    explicación y enlace `Volver a estafadores`.
- Formulario `novalidate`, campos con ids estables:
  - `#scammer-name` — etiqueta `Nombre o alias`, `type="text"`, `maxlength="120"`,
    `autocomplete="off"`, opcional.
  - `#scammer-phone` — etiqueta `Teléfono`, `type="tel"`, `maxlength="40"`,
    `autocomplete="off"`, `aria-required="true"`, helper
    `Obligatorio y único. Se comparan solo los dígitos.`
  - `#scammer-address` — etiqueta `Dirección`, `type="text"`, `maxlength="300"`,
    `autocomplete="off"`, opcional.
  - `#scammer-details` — etiqueta `Detalles`, `textarea rows="6"`, `maxlength="4000"`,
    opcional, con placeholder o ayuda `Explica cómo se ejecuta la estafa.`
- Errores por campo con ids `scammer-name-error`, `scammer-phone-error`,
  `scammer-address-error`, `scammer-details-error`; se muestran tras el primer intento de
  guardado o `blur` (patrón `touched` del editor de proveedores) y se enlazan con
  `aria-invalid` y `aria-describedby`.
- Si la API rechaza el teléfono por duplicado, el mensaje
  `Ya existe un registro con ese teléfono.` se muestra asociado al campo teléfono y en el
  resumen. Otros errores de guardado se muestran como `role="alert"`.
- Botones: `Guardar` (`Guardando…` mientras guarda) y enlace `Volver` a `/estafadores`.
- Al guardar con éxito:
  - **Alta:** guarda el `id` devuelto, navega a `/estafadores/:id` con `replaceUrl: true` y
    `state: { scammerSaved: true }`. La pantalla de destino consume el marcador (sin dejarlo
    en el historial) y anuncia `Registro guardado.`.
  - **Edición:** anuncia `Registro guardado.` en la misma pantalla.
- No incluye acción de eliminar; el borrado vive solo en la lista.

### 8.9 Accesibilidad y responsive

- Las nuevas pantallas deben pasar AXE (WCAG 2 A/AA y 2.1 A/AA) con 0 violaciones.
- Navegación semántica: el enlace `Estafadores` vive en `nav.sidebar` con
  `aria-current="page"` cuando está activo.
- Todos los controles tienen etiqueta accesible; el campo de búsqueda tiene `<label>`
  visible; los errores se asocian programáticamente; los anuncios usan `role="status"`.
- Foco visible con el token `--color-focus`; `:focus-visible` en inputs, botones y enlaces.
- Diálogo modal con foco inicial, trampa de foco y devolución al disparador.
- Sin overflow horizontal en `320`, `375`, `768`, `1024` y `1440` px para lista, editores,
  diálogo de borrado y navegación con el nuevo elemento.
- Se respeta `prefers-reduced-motion` mediante los estilos globales/tokens existentes; no se
  añaden animaciones que lo ignoren.
- Los estilos nuevos siguen los tokens y clases visuales actuales; si es posible, el CSS del
  componente se mantiene dentro del presupuesto de 4 kB para no añadir warnings nuevos.

### 8.10 Pruebas y documentación

Tests unitarios (Vitest) en backoffice:

- `core/domain/scammers.spec.ts`: normalización de teléfono, obligatoriedad, longitudes,
  dígitos 5–15, duplicado ignorando formato, edición sin conflicto consigo mismo, campos
  opcionales, `filterScammers` (texto, tildes, mayúsculas, dígitos de teléfono, orden) y
  `scammerLabel`.
- `core/data/scammers.spec.ts`: carga y orden, mapeo de filas, alta, edición, borrado,
  verificación de filtros por `user_id`, traducción de `23505` a duplicado, error de sesión,
  fallback, que no se llama a Storage ni a RPC de rebuild, y aislamiento por identidad:
  cerrar sesión limpia el store; cambiar de A a B borra los datos de A y fuerza recarga; las
  respuestas en vuelo de A (carga, guardado o borrado) se descartan tras el cambio.
- `features/scammers/scammer-list.spec.ts`: carga, vacío, error/retry, búsqueda, contador,
  columnas/valores, acciones accesibles, diálogo (copy, foco inicial, trampa, cancelación,
  error, confirmación), anuncio, foco al título y llamada a `loadAll()` aunque el store ya
  figure como cargado.
- `features/scammers/scammer-editor.spec.ts`: estados de carga/error/not-found, alta con solo
  teléfono, edición, validaciones, duplicado local y de servidor, anuncio, navegación y
  llamada a `loadAll()` aunque el store ya figure como cargado.
- `shared/layout/shell.spec.ts`: orden exacto del sidebar incluyendo `Estafadores` entre
  `Categorías` y `Ajustes`.
- `app.routes.spec.ts`: rutas privadas de estafadores bajo `authGuard`, títulos y carga lazy
  de los componentes correctos, con `estafadores/nuevo` antes de `estafadores/:id`.

Tests E2E (Playwright + AXE) en backoffice, solo con autorización en la fase de ejecución:

- `e2e/support/admin.ts`: añadir `marketplace_scammers` a `TABLES` de limpieza y un helper
  `seedScammer` si hace falta para AXE/responsive.
- `e2e/scammers.spec.ts`: CRUD completo (alta con todos los campos, alta solo con teléfono,
  búsqueda por nombre y por teléfono, edición, recarga, duplicado con formato distinto,
  borrado con cancelación/confirmación), sin pulsar «Publicar cambios».
- `e2e/a11y.spec.ts`: AXE en `/estafadores`, `/estafadores/nuevo`, editor con registro
  sembrado y diálogo de borrado.
- `e2e/responsive.spec.ts`: incluir lista, nuevo, edición y diálogo en los anchos
  `320/375/768/1024/1440`, y comprobar reduced-motion si aplica a filas nuevas.
- Todos los E2E usan el usuario E2E dedicado y limpian solo filas de ese usuario.

Marketplace:

- `supabase/tests/marketplace_scammers_rls.sql`: prueba transaccional con `begin`/`rollback`
  que termina con `select 'marketplace scammers RLS OK' as result;` y cubre:
  - Preflight de la tabla.
  - `anon` y `service_role` sin permisos de tabla (SELECT/INSERT/UPDATE/DELETE → `42501`).
  - Cero grants para `anon`/`service_role`; `authenticated` con SELECT/INSERT/UPDATE/DELETE.
  - Alta válida de A con todos los campos y alta solo con teléfono.
  - Duplicado de teléfono de A con distinto formato → `23505`.
  - Edición de A conservando su teléfono → permitida; cambiar a un teléfono ya usado por A
    → `23505`.
  - Mismo teléfono en B → permitido (unicidad por dueño).
  - RLS entre A y B: B no ve filas de A, update/delete de B no afectan filas de A e insert
    con `user_id` de A → `42501` por RLS.
  - Validaciones de longitud/dígitos (`phone` vacío/solo espacios, <5 dígitos, >15 dígitos,
    >40 caracteres, `name` >120, `address` >300, `details` >4000) → `23514`.
  - Trigger `updated_at`: insertar con `updated_at` antiguo, actualizar y comprobar que
    avanza (o que difiere del valor antiguo).
  - Crear/editar/borrar un registro de A no modifica `marketplace_settings.updated_at` ni
    `marketplace_listings.updated_at` de A (aislamiento de publicación).
- `docs/OPERATIONS.md`:
  - §5: documentar migración `0005`, su orden de despliegue (migración → backoffice), que no
    toca feed/storefront y que el `down` es destructivo.
  - §5 Test de RLS: documentar `marketplace_scammers_rls.sql` y la salida esperada.
  - §9 Rollback: añadir el rollback de `0005` (pierde los registros).
  - §10 Operación diaria: breve subsección de Estafadores indicando que el CRUD es privado,
    que no marca cambios pendientes y que no requiere «Publicar cambios».

### 8.11 Orden de despliegue y rollback

1. Con autorización explícita: aplicar `0005_marketplace_scammers.sql` (idealmente dos veces
   para confirmar idempotencia) y ejecutar `marketplace_scammers_rls.sql`.
2. Con autorización explícita: desplegar backoffice.
3. El storefront y el feed no requieren despliegue por esta feature. Si se hace push del
   repositorio marketplace (migración/docs/tests), su Worker puede redesplegarse solo; no
   cambia el código servido y el feed sigue sin leer la nueva tabla.

Rollback:

- Código: revertir commits del backoffice.
- Base de datos: solo con autorización explícita, ejecutar
  `0005_marketplace_scammers.down.sql` (elimina la tabla y todos los registros; irreversible).
- No hay rollback automático de datos.

## 9. Decisiones dejadas al constructor (calls del diseño)

Estas son decisiones tomadas para que el plan pueda escribirse sin ambigüedad; el dueño puede
corregirlas durante la revisión:

- Nombres: tabla `marketplace_scammers`, rutas `/estafadores`, componentes
  `ScammerList`/`ScammerEditor`, store `ScammerStore`, dominio `scammers.ts`.
- Copy neutro para acciones: `Nuevo registro`, `Editar registro`, `Eliminar registro`,
  `Registro guardado.`, `Registro eliminado.`; la sección y navegación se llaman
  `Estafadores`.
- Unicidad de teléfono **por dueño**, normalizada a dígitos, con 5–15 dígitos y máximo 40
  caracteres visibles. El formato escrito se conserva.
- Límites de campos: nombre/alias 120, dirección 300, detalles 4000; solo el teléfono es
  obligatorio.
- Listado ordenado por `updated_at desc` (desempate `id`) y búsqueda local sobre hasta 1000
  registros; sin paginación en esta iteración.
- CRUD directo sobre la tabla con RLS, sin RPC; tabla y store separados de
  `MarketplaceStore` y del cálculo de publicación.
- Eliminación solo desde la lista, con confirmación irreversible; sin papelera.
- CSS propio de los componentes, reutilizando tokens existentes y con tabla apilada en
  `<= 48rem`.

## 10. Lo que queda para el plan de ejecución

- Desglose de tareas y commits por repo (migración/SQL/docs → dominio → store → UI/rutas/nav
  → tests unitarios → E2E/AXE/responsive → verificación y autorización de despliegue).
- Lista exacta de archivos nuevos/modificados y pruebas por tarea.
- Gates de autorización explícita para aplicar la migración, ejecutar SQL/E2E reales,
  commitear, hacer push y desplegar.
- Revisión final del diff completo (seguridad, secretos, RLS, UI y pruebas) antes de cerrar.
