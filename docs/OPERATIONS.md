# Operación de NexVenta Marketplace

Documento de operación del marketplace independiente: arquitectura, variables, altas y recuperación del admin, migraciones, pruebas, despliegue en Cloudflare Workers, rollback y tareas del día a día.

No contiene secretos. Las credenciales viven en `.secrets/deploy.env` (ignorado por Git) y en los secretos de Supabase/Cloudflare; nunca se imprimen ni se commitean.

## 1. Arquitectura y aislamiento

El marketplace es un producto independiente del sistema privado:

- **Storefront:** Astro estático en el Worker `nexventamarketplace`.
- **Backoffice:** SPA Angular en el Worker `nexventa-backoffice`.
- **Datos:** proyecto Supabase `nexventa-marketplace`, ref `lxiomidrlsyrsybwbjaq`, región `us-east-2`.
- **Repositorios:** `danysDeveloper/NexVentaMarketplace` (público) y `danysDeveloper/NexVentaBackoffice` (privado).

Flujo de publicación:

1. El dueño edita categorías, publicaciones, imágenes o ajustes en el backoffice.
2. El backoffice escribe en Supabase con la sesión del dueño; RLS decide qué filas puede leer y escribir.
3. Al pulsar **Publicar cambios**, el backoffice llama a la Edge Function `marketplace-rebuild` con el JWT de la sesión.
4. `marketplace-rebuild` comprueba que el usuario es el owner, aplica un límite de 60 segundos y llama al deploy hook de Cloudflare Workers.
5. Workers Builds ejecuta `npm run build` del storefront. El build descarga el feed con `x-marketplace-build-key`, materializa las imágenes y publica los assets estáticos.
6. El storefront sirve el último build correcto. Si el build falla, Cloudflare conserva el despliegue anterior.

Workers Builds compila siempre la rama `main` del repositorio de GitHub. Cualquier cambio de código del storefront debe estar integrado en `main` **antes** de pulsar **Publicar cambios**; si no, el build reconstruye el código anterior y el sitio revierte. Un push a `main` también dispara un build automático, y un despliegue manual con `wrangler deploy` dura hasta el siguiente build.

Aislamiento:

- El sistema privado, su Supabase y su marketplace antiguo no se leen, no se escriben y no se despliegan desde estos repos.
- El Supabase nuevo solo contiene tablas `marketplace_*`, objetos de `storage.*` y objetos internos de `auth.*`.
- El catálogo nuevo empezó vacío. El fixture de pruebas solo se usa en desarrollo, tests y builds locales; no se incluye en `dist`.

## 2. Requisitos

- Node.js 24 o superior.
- npm 11.
- PowerShell para los ejemplos de este documento.
- Para desplegar o consultar Supabase: Supabase CLI o, si el CLI no funciona en el host, la Management API con `SUPABASE_ACCESS_TOKEN`.
- Para desplegar en Cloudflare: `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`, o Workers Builds conectado a GitHub.
- Para E2E: navegadores de Playwright (`npx playwright install chromium`).

## 3. Variables de entorno

### Storefront (build de Cloudflare Workers)

| Variable | Pública | Uso |
| --- | --- | --- |
| `MARKETPLACE_FEED_URL` | Sí (solo build) | URL de `marketplace-feed`; se usa al construir, no en el navegador. |
| `MARKETPLACE_BUILD_KEY` | **No** | Header `x-marketplace-build-key` del feed; se guarda como secreto del Worker y de Supabase. |
| `PUBLIC_SITE_URL` | Sí | Canonical, Open Graph y sitemap. Producción: `https://nexventamarketplace.danyswebdeve.workers.dev`. |

Copia `.env.example` a `.env` para ejecutar un build de producción en local. `.env` y `.env.*` están ignorados.

### Backoffice

| Variable | Pública | Uso |
| --- | --- | --- |
| `SUPABASE_URL` | Sí | URL del proyecto Supabase. |
| `SUPABASE_ANON_KEY` | Sí (publishable) | Clave pública; RLS protege los datos. |

`scripts/write-environment.mjs` genera `src/environments/environment.ts` (ignorado) a partir de estas variables o de `.env.local`. Se ejecuta automáticamente en `npm start`, `npm run build` y `npm test`.

### Edge Functions (secretos de Supabase)

| Variable | Pública | Uso |
| --- | --- | --- |
| `SUPABASE_URL` | No | La inyecta Supabase. |
| `SUPABASE_SERVICE_ROLE_KEY` | **No** | La inyecta Supabase; solo la usan las funciones. |
| `MARKETPLACE_OWNER_ID` | No sensible | UUID del usuario admin; delimita los datos del marketplace. |
| `MARKETPLACE_BUILD_KEY` | **No** | Debe coincidir con el secreto del Worker del storefront. |
| `BACKOFFICE_ORIGINS` | No sensible | Orígenes CORS permitidos, separados por coma. |
| `CLOUDFLARE_DEPLOY_HOOK_URL` | **No** | Deploy hook de Workers Builds; solo lo conoce `marketplace-rebuild`. |

### Secretos locales (`.secrets/deploy.env`)

Contiene, entre otros: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_DEPLOY_HOOK_URL`, `MARKETPLACE_OWNER_ID`, `MARKETPLACE_BUILD_KEY`, `BACKOFFICE_ADMIN_PASSWORD`, `E2E_EMAIL` y `E2E_PASSWORD`.

Para cargarlos en la sesión de PowerShell sin imprimirlos:

```powershell
Get-Content '.secrets/deploy.env' | ForEach-Object {
  if ($_ -match '^([A-Za-z0-9_]+)=(.*)$') {
    [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], 'Process')
  }
}
```

Nunca ejecutes `Get-Content` sobre el archivo completo en una terminal compartida, ni pegues sus valores en issues, logs o commits.

## 4. Usuario admin y restablecimiento de contraseña

El backoffice solo admite al usuario dueño. El registro público está desactivado (`disable_signup = true`).

- Admin: `nexventasagency@gmail.com`.
- El id del admin debe coincidir con `MARKETPLACE_OWNER_ID`.
- La contraseña inicial está en `.secrets/deploy.env` como `BACKOFFICE_ADMIN_PASSWORD`.

Alta o verificación desde el dashboard de Supabase:

1. Entra en **Authentication > Users**.
2. Crea el usuario con **Add user** y marca la confirmación de email, o verifica que el usuario existente tenga `email_confirmed_at`.
3. Confirma en **Authentication > Providers > Email** que el registro público sigue desactivado.

Alta desde la Admin API (sin imprimir la contraseña):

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
```

Si el usuario ya existe, localízalo en **Authentication > Users** y usa su `id`; no crees duplicados.

Restablecer la contraseña:

1. **Dashboard:** **Authentication > Users**, abre el menú del usuario y usa la opción de restablecer contraseña o enviar recuperación.
2. **Admin API:** fija una contraseña nueva y guárdala en `.secrets/deploy.env` sin imprimirla:

```powershell
$bytes = New-Object byte[] 24
[Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
$newPassword = [Convert]::ToBase64String($bytes).Replace('+','-').Replace('/','_').TrimEnd('=')

$headers = @{
  apikey = $env:SUPABASE_SERVICE_ROLE_KEY
  Authorization = "Bearer $env:SUPABASE_SERVICE_ROLE_KEY"
  'Content-Type' = 'application/json'
}
$body = @{ password = $newPassword } | ConvertTo-Json
Invoke-RestMethod -Method Put -Uri "$env:SUPABASE_URL/auth/v1/admin/users/$env:MARKETPLACE_OWNER_ID" -Headers $headers -Body $body
Add-Content '.secrets/deploy.env' "BACKOFFICE_ADMIN_PASSWORD=$newPassword"
```

Si cambia el usuario admin, actualiza `MARKETPLACE_OWNER_ID` en `.secrets/deploy.env` y en los secretos de Supabase. Las filas existentes pertenecen al `user_id` anterior; un cambio de cuenta no las migra automáticamente.

## 5. Migraciones, RLS y Edge Functions

### Migraciones

```powershell
Set-Location 'C:\Users\DanysDev\Projects\nexventa-marketplace'
npx supabase link --project-ref $env:SUPABASE_PROJECT_REF --password $env:SUPABASE_DB_PASSWORD
npx supabase db push
npx supabase db lint --linked
```

La migración base es `supabase/migrations/0001_marketplace.sql` y es idempotente. Crea las cuatro tablas `marketplace_*`, los triggers, las RPCs, las políticas RLS y el bucket privado. El `down` (`0001_marketplace.down.sql`) es destructivo y solo se ejecuta con autorización explícita.

La migración de la portada editorial es `supabase/migrations/0002_marketplace_home.sql`, también aditiva e idempotente. Crea `marketplace_home_blocks` y `marketplace_home_block_listings`, el trigger que limita a 40 bloques activos, las RPCs `save_marketplace_home_section` y `reorder_marketplace_home_blocks`, y RLS owner-only en las tablas nuevas. No crea políticas de Storage: los banners usan la política owner-only de `0001` sobre el bucket privado, que exige que el primer segmento de la ruta sea el uid; el prefijo `home-banners/` se valida en la columna `image_path`, no en Storage. Su rollback (`0002_marketplace_home.down.sql`) elimina tablas y RPCs, pero **no** borra las imágenes de banner: quedan huérfanas en Storage y su limpieza requiere autorización explícita. Orden obligatorio de despliegue: migración → función `marketplace-feed` → storefront → backoffice. Desplegar la función antes de la migración hace que el feed devuelva 500.

La migración de proveedores es `supabase/migrations/0003_marketplace_suppliers.sql`, aditiva e idempotente. Crea tres tablas privadas (`marketplace_suppliers`, `marketplace_supplier_vouchers` y `marketplace_listing_suppliers`) y la RPC `save_marketplace_supplier(uuid, text, text, text, text, text, jsonb)`; no modifica tablas ni funciones existentes ni Storage. Las tres tablas tienen RLS owner-only (`auth.uid() = user_id`) y la RPC es `security invoker`. `authenticated` tiene `SELECT/INSERT/UPDATE/DELETE` sobre las tres tablas y `EXECUTE` sobre la RPC; `anon` y `service_role` no tienen privilegios sobre ninguna de ellas. El feed y el storefront no cambian: no leen estas tablas privadas. Orden de despliegue: migración `0003` → backoffice. Su rollback (`0003_marketplace_suppliers.down.sql`) elimina la RPC y las tres tablas (proveedores, vales y asignaciones), es destructivo y solo se ejecuta con autorización explícita del dueño.

La migración de borrado de publicaciones es `supabase/migrations/0004_marketplace_listing_delete.sql`, aditiva e idempotente. Concede `DELETE` sobre `public.marketplace_listings` a `authenticated`; la política RLS `marketplace_listings_own` de `0001` sigue limitando el borrado a las filas del dueño (`auth.uid() = user_id`). Deja a `anon` sin concesiones y a `service_role` en solo lectura sobre la tabla: revoca sus privilegios por defecto y conserva `SELECT`, que es lo que usa el feed. Añade el trigger `marketplace_listings_touch_settings_on_delete` (`AFTER DELETE`, función `security definer` con `set search_path = ''`) que actualiza `marketplace_settings.updated_at` del dueño para marcar cambios pendientes de publicar. Las claves foráneas en cascada de `0001`–`0003` eliminan las imágenes, los vínculos con secciones de portada y la asignación de proveedor del producto. No cambia el feed, el storefront ni Storage. Orden de despliegue: migración `0004` → backoffice. Su rollback (`0004_marketplace_listing_delete.down.sql`) revoca `DELETE` a `authenticated` y elimina el trigger y la función; no restaura los productos eliminados ni sus imágenes, ni los privilegios por defecto de `service_role`, y solo se ejecuta con autorización explícita del dueño.

La migración de estafadores es `supabase/migrations/0005_marketplace_scammers.sql`, aditiva e idempotente. Crea la tabla privada `marketplace_scammers` con `phone_digits` generada solo con dígitos ASCII, check de 5–15 dígitos, índice único `(user_id, phone_digits)`, índice de listado `(user_id, updated_at desc)`, trigger `marketplace_scammers_touch_updated_at` sobre `public.touch_updated_at()`, RLS owner-only (`marketplace_scammers_own`) y privilegios `SELECT/INSERT/UPDATE/DELETE` solo para `authenticated`; `anon` y `service_role` no tienen privilegios sobre la tabla. No toca tablas, funciones ni triggers existentes, ni Storage, feed o storefront. Orden de despliegue: migración `0005` → backoffice. Su rollback (`0005_marketplace_scammers.down.sql`) borra la tabla y todos los registros; es destructivo y solo se ejecuta con autorización explícita del dueño.

Nota de este host: el CLI de Supabase se quedó colgado al vincular/desplegar. La migración y las funciones se aplicaron por la Management API. Si el CLI falla, usa `psql` con la cadena del proyecto o la Management API (`POST https://api.supabase.com/v1/projects/{ref}/database/query`) con el token de `.secrets/deploy.env`, sin imprimir la contraseña.

### Test de RLS

Con los secretos cargados:

```powershell
$mgmt = @{
  Authorization = "Bearer $env:SUPABASE_ACCESS_TOKEN"
  'Content-Type' = 'application/json'
}
$sql = Get-Content 'supabase/tests/marketplace_rls.sql' -Raw
Invoke-RestMethod -Method Post `
  -Uri "https://api.supabase.com/v1/projects/$env:SUPABASE_PROJECT_REF/database/query" `
  -Headers $mgmt -Body (@{ query = $sql } | ConvertTo-Json -Depth 3)
```

Resultado esperado: `marketplace RLS OK`. La suite termina con `rollback`, así que no deja datos de prueba.

La prueba de la portada se ejecuta igual, cambiando el archivo:

```powershell
$sql = Get-Content 'supabase/tests/marketplace_home_rls.sql' -Raw
```

Resultado esperado: `marketplace home RLS OK`. Cubre RLS owner-only, el máximo de 8 productos, el orden completo, el límite de 40 bloques activos y la reactivación del bloque 41. También termina con `rollback`.

La prueba de proveedores se ejecuta igual, cambiando el archivo:

```powershell
$sql = Get-Content 'supabase/tests/marketplace_suppliers_rls.sql' -Raw
```

Resultado esperado: `marketplace suppliers RLS OK`. Cubre la ausencia de privilegios para `anon` y `service_role` en las tres tablas y la RPC, el CRUD de `authenticated`, el recorte y orden de campos y vales, duplicados, validaciones, atomicidad de la RPC, RLS entre usuarios, FKs compuestas, asignación sin tocar `marketplace_listings.updated_at` y cascadas. No consume `marketplace_reference_seq` (los productos de prueba quedan en `draft`) y termina con `rollback`.

La prueba de borrado de publicaciones se ejecuta igual, cambiando el archivo:

```powershell
$sql = Get-Content 'supabase/tests/marketplace_listing_delete_rls.sql' -Raw
```

Resultado esperado: `marketplace listing delete RLS OK`. Cubre la ausencia de `DELETE` para `anon` y `service_role` (que conserva `SELECT` para el feed), el `DELETE` de `authenticated`, el bloqueo RLS entre usuarios, el borrado efectivo con cascada de imágenes, vínculos de portada y asignación de proveedor sin borrar el bloque ni el proveedor, la conservación de otros productos y el avance de `updated_at` en ajustes (trigger nuevo) y en el bloque de portada al insertar su vínculo (trigger de `0002`). No consume `marketplace_reference_seq` (usa `reference_code` y `published_at` explícitos) y termina con `rollback`.

La prueba de estafadores se ejecuta igual, cambiando el archivo:

```powershell
$sql = Get-Content 'supabase/tests/marketplace_scammers_rls.sql' -Raw
```

Resultado esperado: `marketplace scammers RLS OK`. Cubre la ausencia de privilegios para `anon` y `service_role`, los grants de `authenticated`, el CRUD de `authenticated`, la unicidad por dueño ignorando el formato del teléfono, RLS entre usuarios, las validaciones de longitud y dígitos, el trigger `updated_at` y el aislamiento de `marketplace_settings` y `marketplace_listings`. No consume `marketplace_reference_seq` (las publicaciones de prueba quedan en `draft`) y termina con `rollback`.

Comprobaciones de esquema útiles:

```sql
select table_name
from information_schema.tables
where table_schema = 'public' and table_name like 'marketplace_%'
order by 1;

select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and table_name like 'marketplace_%'
  and grantee in ('anon', 'authenticated')
order by 1, 2, 3;
```

Esperado: solo tablas `marketplace_*` y cero filas de `anon`.

### Secretos y despliegue de funciones

Guarda los secretos de las funciones en `supabase/.env.functions` (ignorado) y aplícalos:

```powershell
npx supabase secrets set --project-ref $env:SUPABASE_PROJECT_REF --env-file supabase/.env.functions
npx supabase functions deploy marketplace-feed --project-ref $env:SUPABASE_PROJECT_REF --no-verify-jwt
npx supabase functions deploy marketplace-rebuild --project-ref $env:SUPABASE_PROJECT_REF
```

`verify_jwt` debe coincidir con `supabase/config.toml`: `false` para `marketplace-feed` (se autentica con `x-marketplace-build-key`) y `true` para `marketplace-rebuild` (JWT + owner).

Verificación del feed (sin imprimir la clave):

```powershell
Invoke-RestMethod -Uri "$env:SUPABASE_URL/functions/v1/marketplace-feed" `
  -Headers @{ 'x-marketplace-build-key' = $env:MARKETPLACE_BUILD_KEY } |
  Select-Object whatsapp, site
```

Esperado: `200` con el feed; `401` sin clave; `405` con `POST`.

Verificación del rebuild:

- Sin JWT: `401`.
- Con JWT de un usuario que no es el owner: `403`.
- Con JWT del owner: `202 {"status":"scheduled"}`.
- Segunda solicitud inmediata del owner: `429 {"error":"rate_limited"}` con `Retry-After`.

Si el CLI se cuelga, las funciones también se pueden desplegar con la Management API (`POST /v1/projects/{ref}/functions/deploy`) usando el mismo `verify_jwt`; este proyecto se desplegó así.

## 6. Bucket de imágenes y políticas

No hay que crear el bucket a mano: `0001_marketplace.sql` crea y actualiza `storage.buckets` con:

- id y nombre: `marketplace-images`.
- `public = false`.
- Límite: 8 MB (`8388608`).
- MIME permitidos: `image/jpeg`, `image/png`, `image/webp`.

La política `marketplace_storage_images_own` permite a `authenticated` operar solo sobre objetos cuyo primer segmento de ruta sea su `auth.uid()`. La ruta que usa el backoffice es:

```text
<user_id>/<listing_id>/<uuid>.<ext>
```

El backoffice muestra las imágenes con URLs firmadas de una hora. El build del storefront descarga copias locales; el navegador del comprador nunca recibe la clave de servicio ni la ruta firmada de forma permanente.

Si el bucket desaparece, vuelve a aplicar la migración (idempotente). No crees políticas globales sobre `storage.objects` para este bucket.

## 7. Build y pruebas en local

### Storefront

```powershell
npm install
npm run dev               # Astro con el feed de prueba
npm test                  # Vitest del storefront
npm run check             # astro check con el feed de prueba
npm run build:fixture     # build estático con el feed de prueba
npm run preview           # sirve dist/ localmente
npm run verify:build      # gate del fixture: exige sus productos, categorías e imágenes
npm run e2e:marketplace   # Playwright + AXE del storefront
npm run test:functions    # tests de las Edge Functions
npm run typecheck:functions
```

Build de producción en local:

```powershell
$env:MARKETPLACE_FEED_URL = 'https://lxiomidrlsyrsybwbjaq.supabase.co/functions/v1/marketplace-feed'
$env:MARKETPLACE_BUILD_KEY = '<clave de .secrets/deploy.env>'
$env:PUBLIC_SITE_URL = 'https://nexventamarketplace.danyswebdeve.workers.dev'
npm run build
```

`verify:build` valida el build del **fixture** (exige los 3 productos, categorías e imágenes de `fixtures/feed.json`); no se ejecuta sobre el build de producción. Antes de `wrangler deploy`, comprueba que `dist/` no contiene secretos, campos privados ni el owner ID.

No pongas la clave directamente en el historial de la shell; cárgala desde `.secrets/deploy.env`.

El fixture (`fixtures/feed.json`) es solo para `dev`, `build:fixture`, `check` y E2E. No se copia a `dist`.

### Backoffice

```powershell
npm install
# Crea .env.local con SUPABASE_URL y SUPABASE_ANON_KEY, o expórtalas en el entorno.
npm start                 # ng serve; genera environment.ts
npm test                  # Vitest
npm run build             # build de producción
npm run e2e               # Playwright + AXE + responsive
```

E2E del backoffice crea/actualiza un usuario de pruebas, siembra solo sus filas y las limpia en el teardown. **No ejecutes `npm run e2e` contra producción**: el teardown borra filas y restablece la contraseña del usuario E2E. El harness no pulsa **Publicar cambios** para no disparar un deploy real.

## 8. Cloudflare Workers

### Storefront `nexventamarketplace`

- Repo: `danysDeveloper/NexVentaMarketplace`, rama `main`, root `/`.
- Build command: `npm run build`.
- Deploy command: `npx wrangler deploy`.
- Assets: `./dist` con `not_found_handling: "404-page"` (`wrangler.jsonc`).
- Variables: `MARKETPLACE_FEED_URL`, `MARKETPLACE_BUILD_KEY` (secreta) y `PUBLIC_SITE_URL`.
- URL: `https://nexventamarketplace.danyswebdeve.workers.dev`.
- CSP y cabeceras: `public/_headers` se copia a `dist/_headers`; permite `script-src 'self' 'unsafe-inline'` solo para el JSON-LD y el estilo inline del build.

Deploy hook:

1. En la configuración de Workers Builds del Worker, crea un deploy hook.
2. Guárdalo como `CLOUDFLARE_DEPLOY_HOOK_URL` en `.secrets/deploy.env`.
3. Fíjalo como secreto de Supabase para `marketplace-rebuild`.
4. No lo publiques ni lo pongas en el repositorio.

Despliegue manual autorizado:

```powershell
npm run build
npx wrangler deploy
```

`wrangler` lee `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID` del entorno.

Ambos Workers compilan la rama `main` de su repositorio. Un push a `main` dispara un build automático; el deploy hook del storefront hace lo mismo. Un despliegue manual no cambia la rama y el siguiente build lo sobrescribe.

### Backoffice `nexventa-backoffice`

- Repo: `danysDeveloper/NexVentaBackoffice`, rama `main`, root `/`.
- Build command: `npm run build`.
- Deploy command: `npx wrangler deploy`.
- Assets: `./dist/backoffice/browser` con `not_found_handling: "single-page-application"` (`wrangler.jsonc`).
- Variables: `SUPABASE_URL` y `SUPABASE_ANON_KEY` (publishable).
- URL: `https://nexventa-backoffice.danyswebdeve.workers.dev`.
- CSP y cabeceras: `public/_headers`; `connect-src` e `img-src` incluyen el host del proyecto Supabase.

No añadas un catch-all `/* /index.html 200` en `_redirects`: Workers static assets aplica `_redirects` antes de resolver assets y rompería JS/CSS. El fallback SPA vive en `wrangler.jsonc`.

La build de producción usa `optimization.styles.inlineCritical = false` en `angular.json`. Angular/Beasties genera un script inline para restaurar la hoja de estilos; el CSP `script-src 'self'` lo bloquea. No reactives `inlineCritical` sin ajustar el CSP.

## 9. Rollback

### Código y despliegue

- **Git:** `git revert <commit>` en el repo afectado y push autorizado. Workers Builds vuelve a construir la rama `main`.
- **Cloudflare Workers:** desde el dashboard del Worker, abre **Deployments**, elige el despliegue anterior y rollback; o ejecuta `npx wrangler rollback`. El último despliegue bueno se conserva si un build falla.
- **Backoffice y storefront son independientes:** un rollback del backoffice no cambia el storefront, y viceversa.

### Supabase

- **Funciones:** vuelve a desplegar la versión anterior desde el dashboard o el CLI, o revierte el commit y redespliega.
- **Secretos:** se pueden volver a fijar con `supabase secrets set`; un secreto nuevo reinicia la función.
- **Migraciones:** `0001_marketplace.down.sql` borra tablas, políticas, el bucket y todos los objetos de Storage. `0002_marketplace_home.down.sql` borra solo las tablas y RPCs de la portada; las imágenes de banner bajo `<user_id>/home-banners/` quedan en Storage. `0003_marketplace_suppliers.down.sql` elimina la RPC `save_marketplace_supplier` y las tres tablas privadas de proveedores (proveedores, vales y asignaciones); no toca las demás tablas ni Storage. `0004_marketplace_listing_delete.down.sql` revoca `DELETE` sobre `marketplace_listings` y elimina el trigger y la función de aviso de la publicación; no restaura productos eliminados ni imágenes. `0005_marketplace_scammers.down.sql` elimina la tabla y todos los registros de estafadores. Los cinco son irreversibles y **solo se ejecutan con autorización explícita**, después de exportar los datos necesarios. La opción preferida para la portada es dejar la migración aplicada y desactivar los bloques; para estafadores, la opción preferida si solo se quiere retirar la UI es dejar aplicada la migración.
- **Proyecto:** es nuevo y aislado; eliminarlo requiere autorización explícita y no afecta al sistema privado.

### Datos

Ocultar una publicación (`unpublished`) conserva la fila y sus imágenes. Eliminar un producto desde `/productos` borra la fila, sus imágenes, sus vínculos con secciones de portada y su asignación de proveedor en cascada, y borra las imágenes de Storage en mejor esfuerzo; la acción es irreversible y se refleja en el sitio público solo al pulsar **Publicar cambios**. Si falla la limpieza de Storage tras confirmar el borrado en base de datos, pueden quedar objetos huérfanos en el bucket. Para cualquier borrado manual fuera de la interfaz (producto, imagen, objeto huérfano), confirma el alcance exacto y haz copia/exportación antes; un borrado de fila no se puede deshacer.

## 10. Operación diaria

### Publicar cambios

1. Inicia sesión en el backoffice.
2. Crea o edita categorías, publicaciones, imágenes o ajustes.
3. Guarda. El shell muestra **Cambios sin publicar**.
4. Pulsa **Publicar cambios**. El estado pasa a **Publicando…** y luego a **Publicado**.
5. Espera a que Workers Builds termine (normalmente 40–60 segundos). El storefront cambia cuando el build publica los nuevos assets.

Solo se publican las filas con `status = 'published'`; borradores, ocultos (`unpublished`) y eliminados no aparecen en el storefront. Ocultar o eliminar desde el backoffice no cambia el sitio hasta pulsar **Publicar cambios**.

Publicar una publicación con **Publicar** solo cambia su estado; no reconstruye la tienda. Para que aparezca en el marketplace hay que pulsar **Publicar cambios**. El rebuild tiene un cooldown de 60 segundos: dos pulsaciones seguidas hacen que la segunda se rechace.

### Estafadores

La sección **Estafadores** del backoffice es privada: registra clientes reportados como estafadores y no aparece en la tienda, el feed, el sitemap ni los datos estructurados.

- **Teléfono:** obligatorio y único por dueño; se comparan solo los dígitos ASCII (5–15) y se conserva el formato escrito (hasta 40 caracteres).
- **Nombre o alias, dirección y detalles:** opcionales (hasta 120, 300 y 4000 caracteres).
- Crear, editar o eliminar registros **no marca «Cambios sin publicar»** ni requiere pulsar **Publicar cambios**.
- Eliminar es irreversible y se confirma desde la lista.

### Portada editorial

La portada combina bloques manuales (secciones y banners) en un único orden global, seguidos de los cintillos automáticos por categoría. Los cintillos muestran hasta 8 productos y un enlace «Ver todos»; no se configuran a mano.

#### Crear y llenar una sección

1. Entra en **Portada → Nueva sección**.
2. Escribe un título (1–80 caracteres) y un subtítulo opcional (≤200).
3. Añade hasta 8 productos publicados. El selector busca por título o código de referencia y no permite repetir un producto.
4. Ordena con **Subir**/**Bajar** y quita con **Quitar**.
5. Deja **Sección activa** marcada y pulsa **Guardar sección**. Vuelve al gestor y el shell muestra **Cambios sin publicar**.
6. Una sección sin productos se guarda, pero el build la omite y no aparece en la portada.

Si un producto seleccionado deja de estar publicado, se muestra con la marca **No publicado**. Puedes quitarlo, pero no volver a añadirlo hasta publicarlo.

#### Crear un banner de afiliado

1. Entra en **Portada → Nuevo banner**.
2. Completa marca (1–60), titular (1–120), descripción opcional (≤240), URL de afiliado `https://` (≤2048) y texto alternativo de la imagen (≤200).
3. Sube una imagen JPG, PNG o WebP de hasta 8 MB. El backoffice no recorta ni redimensiona; usa una imagen horizontal (16:9 funciona bien).
4. La comisión estimada en USD es privada: solo se ve en el backoffice y no viaja al feed público.
5. Deja **Banner activo** marcado y pulsa **Guardar banner**.
6. El build descarga la imagen, genera un QR real de la URL y publica ambos como assets locales. La etiqueta **Publicidad**, `target="_blank"` y `rel="sponsored noopener noreferrer"` son fijas.

#### Orden, límite y estados

- **Subir**/**Bajar** cambia el orden global. Los cintillos por categoría van siempre después de los bloques manuales.
- Máximo **8 productos por sección** y **40 bloques activos**. Desactivar libera cupo; los inactivos se conservan, no se publican y no consumen el límite. La interfaz no borra bloques.
- La vista previa del gestor muestra solo los bloques activos, en orden, y nunca la comisión. Los cintillos se indican como automáticos.
- Con 40 bloques activos, **Nueva sección** y **Nuevo banner** quedan deshabilitados. Al desactivar uno, vuelven a habilitarse.

#### Contrato `home` del feed

`home` es opcional; si falta, el parser devuelve `{ "blocks": [] }`.

- **Sección:** `{ "kind": "section", "title", "subtitle", "listings": ["NV-0001", "NV-0003"] }`. `listings` contiene de 0 a 8 códigos de referencia; el feed público omite las secciones que quedan sin productos publicados.
- **Banner:** `{ "kind": "banner", "brand", "headline", "description", "url", "image_url", "image_alt" }`. `url` e `image_url` deben ser https en el feed público; el parser acepta además data URL para la imagen (el fixture las usa).
- El feed omite bloques inactivos y secciones sin productos publicados. La comisión no forma parte del contrato.
- `prepare-feed` transforma cada banner en `image.local_path`, `image.width`, `image.height`, `image.alt` y `qr_path`, y publica esas rutas locales en `dist`.

### Si el rebuild falla

1. Revisa el error en el backoffice y el log del build en Cloudflare Workers Builds.
2. Causas habituales: feed no disponible, imagen que no descarga, fallo de validación o límite de frecuencia.
3. Corrige el dato o la imagen y vuelve a pulsar **Publicar cambios**.
4. El storefront mantiene el último despliegue bueno mientras el build falla.

Códigos de `marketplace-rebuild`:

- `401`: sesión ausente o expirada; vuelve a iniciar sesión.
- `403`: el usuario no es el owner; revisa `MARKETPLACE_OWNER_ID`.
- `429`: rate limit de 60 segundos; espera `Retry-After` y reintenta.
- `202`: solicitud aceptada; el build corre en Cloudflare.

### Verificar el feed

```powershell
Invoke-RestMethod -Uri "$env:SUPABASE_URL/functions/v1/marketplace-feed" `
  -Headers @{ 'x-marketplace-build-key' = $env:MARKETPLACE_BUILD_KEY } |
  Select-Object whatsapp, site, listings, categories, home
```

Comprueba que `listings` solo contiene publicadas, que `whatsapp` es el número real, que `site` tiene los textos configurados y que `home.blocks` solo trae bloques activos, con secciones resueltas a códigos publicados y banners sin `commission`. No imprimas la clave ni la incluyas en capturas.

### Limpiar imágenes huérfanas

Un objeto de Storage puede quedar huérfano si se borra la fila de `marketplace_images` o la publicación sin borrar el archivo. La FK borra la fila de imagen en cascada, pero **no** borra el objeto de Storage.

Listar candidatos (solo lectura):

```sql
select o.name
from storage.objects o
where o.bucket_id = 'marketplace-images'
  and not exists (
    select 1
    from public.marketplace_images i
    where i.storage_path = o.name
  )
order by o.name;
```

Antes de borrar:

1. Revisa la lista y confirma que ningún objeto pertenece a una publicación en uso.
2. Pide autorización explícita indicando los objetos exactos.
3. Borra desde **Storage > marketplace-images** del dashboard o con la Storage API.
4. Verifica de nuevo la lista y que el bucket sigue privado.

No borres el bucket ni ejecutes el `down` de la migración para limpiar imágenes.

Las imágenes de banner viven bajo `<user_id>/home-banners/` y no tienen fila en `marketplace_images`, así que la consulta anterior no las detecta. Pueden quedar huérfanas al ejecutar el `down` de `0002`, al borrar filas por SQL o si falla la limpieza best-effort de la imagen anterior o de la recién subida tras un error de escritura; no hay borrado de banners en la interfaz. Para listarlas (solo lectura):

```sql
select o.name
from storage.objects o
where o.bucket_id = 'marketplace-images'
  and o.name like '%/home-banners/%'
order by o.name;
```

Confirma que ningún banner activo las usa antes de borrar y pide autorización con los objetos exactos.

### Comprobar que el build no filtra secretos

```powershell
npm run verify:build
```

Debe pasar sin encontrar `service_role`, claves privadas ni referencias a Supabase en `dist/`.
