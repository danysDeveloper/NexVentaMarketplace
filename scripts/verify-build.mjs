import { existsSync } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const CONTENT_EXTENSIONS = new Set([
  '.html',
  '.json',
  '.xml',
  '.txt',
  '.svg',
  '.webmanifest',
]);

// Secretos inequívocos: no deberían aparecer ni como texto ni como clave.
const FORBIDDEN_LITERALS = [
  'supabase',
  'service_role',
  'apikey',
  'MARKETPLACE_BUILD_KEY',
];

// Campos privados: se buscan como clave JSON o atributo, no como prosa.
// `offers` queda fuera porque es la clave estándar de schema.org.
const PRIVATE_JSON_KEY =
  /"(?:user_id|supplier|supplier_id|suppliers|offer|offer_id|commission|commission_usd|commission_amount|price_amount|currency|rate_used|owner_id|email)"\s*:/i;
const PRIVATE_ATTRIBUTE =
  /\b(?:data-)?(?:user[_-]id|supplier(?:[_-]id|s)?|offer[_-]id|commission(?:[_-](?:usd|amount))?|price[_-]amount|currency|rate[_-]used|owner[_-]id|email)\s*=/i;

const REQUIRED = [
  'index.html',
  'productos.html',
  'buscar.html',
  '404.html',
  'sitemap.xml',
  'robots.txt',
  'search-index.json',
  'placeholder.svg',
  'favicon-32.png',
  'brand/og-default.jpg',
  'fonts/geist-latin.woff2',
  'c/electrodomesticos.html',
  'c/otros.html',
  'p/nevera-mabe-nv-0001.html',
  'p/cafetera-nv-0002.html',
];

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFiles(absolute)));
    } else if (entry.isFile()) {
      files.push(absolute);
    }
  }

  return files;
}

function fail(message) {
  throw new Error(message);
}

async function main() {
  if (!existsSync(dist)) {
    fail('No existe dist/. Ejecuta primero build:fixture.');
  }

  for (const relative of REQUIRED) {
    const absolute = path.join(dist, relative);
    if (!existsSync(absolute)) {
      fail(`Falta ${relative} en dist/.`);
    }
  }

  const mediaFiles = existsSync(path.join(dist, 'media'))
    ? await listFiles(path.join(dist, 'media'))
    : [];
  if (mediaFiles.length === 0) {
    fail('No se generó ninguna imagen en dist/media/.');
  }

  const allFiles = await listFiles(dist);
  const htmlFiles = allFiles.filter((file) => file.endsWith('.html'));
  const ownerId = process.env.MARKETPLACE_OWNER_ID;

  for (const file of allFiles) {
    if (!CONTENT_EXTENSIONS.has(path.extname(file).toLowerCase())) {
      continue;
    }

    const text = await readFile(file, 'utf8');
    const lower = text.toLowerCase();
    const relative = path.relative(dist, file).replaceAll('\\', '/');

    for (const forbidden of FORBIDDEN_LITERALS) {
      if (lower.includes(forbidden.toLowerCase())) {
        fail(`El archivo ${relative} contiene el texto prohibido "${forbidden}".`);
      }
    }

    if (PRIVATE_JSON_KEY.test(text) || PRIVATE_ATTRIBUTE.test(text)) {
      fail(`El archivo ${relative} contiene una clave o atributo privado.`);
    }

    if (ownerId && lower.includes(ownerId.toLowerCase())) {
      fail(`El archivo ${relative} contiene el identificador privado del dueño.`);
    }

    if (text.includes('<script>alert(1)</script>')) {
      fail(`El archivo ${relative} contiene el script del fixture sin escapar.`);
    }

    if (file.endsWith('.html') && /<link rel="canonical" href="[^"]*\.html"/.test(text)) {
      fail(`El HTML ${relative} publica un canonical con extensión .html.`);
    }
  }

  const product = await readFile(path.join(dist, 'p/nevera-mabe-nv-0001.html'), 'utf8');
  if (!product.includes('$440.00 USD')) {
    fail('La ficha no contiene el precio formateado.');
  }
  if (!product.includes('NV-0001')) {
    fail('La ficha no contiene el código de referencia.');
  }
  if (!product.includes('https://wa.me/')) {
    fail('La ficha no contiene el enlace de WhatsApp.');
  }
  if (!product.includes('Preguntar por WhatsApp')) {
    fail('La ficha no contiene el texto del CTA.');
  }
  if (!product.includes('&lt;script&gt;')) {
    fail('La descripción con script no aparece escapada en la ficha.');
  }

  const ogImage = /property="og:image" content="(https:\/\/[^"]+)"/.exec(product)?.[1];
  if (!ogImage) {
    fail('La ficha con foto no publica una imagen OG absoluta.');
  } else if (!ogImage.includes('/media/nv-0001/')) {
    fail('La ficha con foto no usa su imagen principal en OG.');
  }
  const twitterImage = /name="twitter:image" content="(https:\/\/[^"]+)"/.exec(product)?.[1];
  if (!twitterImage) {
    fail('La ficha con foto no publica una imagen Twitter absoluta.');
  } else if (!twitterImage.includes('/media/nv-0001/')) {
    fail('La ficha con foto no usa su imagen principal en Twitter.');
  }
  if (!/"image":\["https?:\/\/[^"]*\/media\/nv-0001\//.test(product)) {
    fail('El JSON-LD de la ficha con foto no usa su imagen principal.');
  }

  const productWithoutImage = await readFile(
    path.join(dist, 'p/cafetera-nv-0002.html'),
    'utf8',
  );
  if (!productWithoutImage.includes('/placeholder.svg')) {
    fail('La ficha sin foto no usa el placeholder.');
  }
  const placeholderOg = /property="og:image" content="(https:\/\/[^"]+)"/.exec(
    productWithoutImage,
  )?.[1];
  if (!placeholderOg) {
    fail('La ficha sin foto no publica una imagen OG absoluta.');
  } else if (!placeholderOg.includes('/placeholder.svg')) {
    fail('La ficha sin foto no usa el placeholder en OG.');
  }
  const placeholderTwitter = /name="twitter:image" content="(https:\/\/[^"]+)"/.exec(
    productWithoutImage,
  )?.[1];
  if (!placeholderTwitter) {
    fail('La ficha sin foto no publica una imagen Twitter absoluta.');
  } else if (!placeholderTwitter.includes('/placeholder.svg')) {
    fail('La ficha sin foto no usa el placeholder en Twitter.');
  }
  if (/"image":\[\]/.test(productWithoutImage)) {
    fail('El JSON-LD de la ficha sin foto tiene image vacío.');
  }
  if (!/"image":\["https?:\/\/[^"]*\/placeholder\.svg"/.test(productWithoutImage)) {
    fail('El JSON-LD de la ficha sin foto no usa el placeholder.');
  }

  const searchPage = await readFile(path.join(dist, 'buscar.html'), 'utf8');
  if (!searchPage.includes('name="robots" content="noindex"')) {
    fail('La página de búsqueda no es noindex.');
  }

  const notFound = await readFile(path.join(dist, '404.html'), 'utf8');
  if (!notFound.includes('name="robots" content="noindex"')) {
    fail('La página 404 no es noindex.');
  }

  const sitemap = await readFile(path.join(dist, 'sitemap.xml'), 'utf8');
  if (
    sitemap.includes('/buscar') ||
    sitemap.includes('/404') ||
    !sitemap.includes('/c/electrodomesticos') ||
    !sitemap.includes('/p/nevera-mabe-nv-0001')
  ) {
    fail('sitemap.xml no contiene exactamente las rutas públicas esperadas.');
  }

  const robots = await readFile(path.join(dist, 'robots.txt'), 'utf8');
  if (!robots.includes('Allow: /') || !robots.includes('Sitemap: https://')) {
    fail('robots.txt no permite el sitio o no declara el sitemap absoluto.');
  }

  const searchIndex = JSON.parse(
    await readFile(path.join(dist, 'search-index.json'), 'utf8'),
  );
  if (!Array.isArray(searchIndex) || searchIndex.length !== 3) {
    fail('search-index.json no contiene las tres publicaciones del fixture.');
  }

  for (const entry of searchIndex) {
    if (typeof entry.path !== 'string' || typeof entry.image !== 'string') {
      fail('search-index.json tiene una entrada sin path o imagen.');
    }

    const productFile = path.join(dist, `${entry.path.replace(/^\//, '')}.html`);
    if (!existsSync(productFile)) {
      fail(`search-index.json apunta a una ficha inexistente: ${entry.path}.`);
    }

    const imageFile = path.join(dist, entry.image.replace(/^\//, ''));
    if (!existsSync(imageFile)) {
      fail(`search-index.json apunta a una imagen inexistente: ${entry.image}.`);
    }
  }

  const mediaSizes = await Promise.all(mediaFiles.map((file) => stat(file)));
  if (mediaSizes.some((size) => size.size === 0)) {
    fail('Hay una imagen generada vacía en dist/media/.');
  }

  for (const file of mediaFiles) {
    try {
      const stats = await sharp(file).stats();
      if (stats.channels.length === 0) {
        fail(`La imagen ${path.basename(file)} no tiene canales decodificables.`);
      }
    } catch {
      fail(`La imagen ${path.basename(file)} no se pudo decodificar.`);
    }
  }

  console.log(
    `verify:build OK: ${htmlFiles.length} HTML, ${mediaFiles.length} imágenes, ${searchIndex.length} entradas de búsqueda.`,
  );
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : 'Error desconocido';
  console.error(`verify:build falló: ${message}`);
  process.exit(1);
});
