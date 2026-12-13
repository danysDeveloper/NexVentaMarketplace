import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rmdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { publicPath } from '../src/lib/copy.ts';
import { assertNoPrivateKeys, parseFeed } from '../src/lib/feed.ts';
import { downloadImage } from '../src/lib/media.ts';
import { bannerQrSvg } from '../src/lib/qr.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicMedia = path.join(root, 'public', 'media');
const dataFile = path.join(root, 'src', 'data', 'feed.json');
const searchIndexFile = path.join(root, 'public', 'search-index.json');

function fixturePathFromArgs(argv) {
  const inline = argv.find((arg) => arg.startsWith('--fixture='));
  if (inline) {
    return path.resolve(root, inline.slice('--fixture='.length));
  }

  const index = argv.indexOf('--fixture');
  if (index === -1) {
    return null;
  }

  const next = argv[index + 1];
  if (next && !next.startsWith('--')) {
    return path.resolve(root, next);
  }

  return path.join(root, 'fixtures', 'feed.json');
}

async function readRawFeed(fixturePath) {
  if (fixturePath) {
    return JSON.parse(await readFile(fixturePath, 'utf8'));
  }

  const feedUrl = process.env.MARKETPLACE_FEED_URL;
  const buildKey = process.env.MARKETPLACE_BUILD_KEY;
  if (!feedUrl || !buildKey) {
    throw new Error('Faltan MARKETPLACE_FEED_URL y MARKETPLACE_BUILD_KEY.');
  }

  const response = await fetch(feedUrl, {
    headers: { 'x-marketplace-build-key': buildKey },
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`El feed respondió ${response.status}.`);
  }

  return response.json();
}

function listingDirectory(referenceCode) {
  return referenceCode.toLowerCase();
}

function localImagePath(referenceCode, index, downloaded) {
  return `/media/${listingDirectory(referenceCode)}/${index}-${downloaded.hash}.${downloaded.extension}`;
}

function bannerImagePath(downloaded) {
  return `/media/banners/${downloaded.hash}.${downloaded.extension}`;
}

function bannerQrPath(url) {
  const hash = createHash('sha1').update(url).digest('hex').slice(0, 8);
  return `/media/banners/qr-${hash}.svg`;
}

function imageFile(relativePath) {
  return path.join(root, 'public', ...relativePath.replace(/^\//, '').split('/'));
}

async function writeImage(absolutePath, bytes) {
  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, bytes);
}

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

async function removeEmptyDirectories(directory) {
  const entries = await readdir(directory, { withFileTypes: true });

  for (const entry of entries) {
    if (entry.isDirectory()) {
      await removeEmptyDirectories(path.join(directory, entry.name));
    }
  }

  if ((await readdir(directory)).length === 0) {
    await rmdir(directory);
  }
}

async function cleanStaleMedia(keep) {
  if (!existsSync(publicMedia)) {
    return;
  }

  const files = await listFiles(publicMedia);
  for (const file of files) {
    if (!keep.has(file)) {
      await unlink(file);
    }
  }

  if (existsSync(publicMedia)) {
    await removeEmptyDirectories(publicMedia);
  }
}

async function main() {
  const fixturePath = fixturePathFromArgs(process.argv.slice(2));
  const raw = await readRawFeed(fixturePath);

  assertNoPrivateKeys(raw);
  const feed = parseFeed(raw);
  const keep = new Set();
  const listings = [];
  const pendingWrites = [];

  for (const listing of feed.listings) {
    const images = [];

    for (const [index, image] of listing.images.entries()) {
      const downloaded = await downloadImage(image.url);
      const relativePath = localImagePath(listing.reference_code, index, downloaded);
      const absolutePath = imageFile(relativePath);
      pendingWrites.push({ absolutePath, bytes: downloaded.bytes });
      keep.add(absolutePath);

      images.push({
        local_path: relativePath,
        alt: image.alt,
        sort_order: image.sort_order,
        width: downloaded.width,
        height: downloaded.height,
      });
    }

    listings.push({
      title: listing.title,
      slug: listing.slug,
      reference_code: listing.reference_code,
      description: listing.description,
      price_usd: listing.price_usd,
      category_slug: listing.category_slug,
      category_name: listing.category_name,
      published_at: listing.published_at,
      updated_at: listing.updated_at,
      images,
    });
  }

  const homeBlocks = [];
  let bannerCount = 0;

  for (const block of feed.home.blocks) {
    if (block.kind === 'section') {
      homeBlocks.push({
        kind: 'section',
        title: block.title,
        subtitle: block.subtitle,
        listings: [...block.listings],
      });
      continue;
    }

    const downloaded = await downloadImage(block.image_url);
    const relativePath = bannerImagePath(downloaded);
    const absolutePath = imageFile(relativePath);
    pendingWrites.push({ absolutePath, bytes: downloaded.bytes });
    keep.add(absolutePath);

    const qrPath = bannerQrPath(block.url);
    const qrAbsolutePath = imageFile(qrPath);
    const qrSvg = await bannerQrSvg(block.url);
    pendingWrites.push({ absolutePath: qrAbsolutePath, bytes: new TextEncoder().encode(qrSvg) });
    keep.add(qrAbsolutePath);

    homeBlocks.push({
      kind: 'banner',
      brand: block.brand,
      headline: block.headline,
      description: block.description,
      url: block.url,
      image: {
        local_path: relativePath,
        alt: block.image_alt,
        width: downloaded.width,
        height: downloaded.height,
      },
      qr_path: qrPath,
    });
    bannerCount += 1;
  }

  const siteFeed = {
    generated_at: feed.generated_at,
    whatsapp: feed.whatsapp,
    site: feed.site,
    categories: feed.categories,
    listings,
    home: { blocks: homeBlocks },
  };

  const searchIndex = listings.map((listing) => {
    const firstImage = listing.images[0];
    const alt = firstImage
      ? firstImage.alt.trim() || `${listing.title}: foto`
      : `${listing.title}: foto no disponible`;

    return {
      title: listing.title,
      reference_code: listing.reference_code,
      category_slug: listing.category_slug,
      category_name: listing.category_name,
      path: publicPath(listing.slug, listing.reference_code),
      price_usd: listing.price_usd,
      image: firstImage?.local_path ?? '/placeholder.svg',
      width: firstImage?.width ?? 800,
      height: firstImage?.height ?? 1000,
      alt,
    };
  });

  // Se escriben las imágenes solo cuando todas las descargas han pasado, para
  // que un fallo tardío no deje media nueva de un build incompleto.
  for (const pending of pendingWrites) {
    await writeImage(pending.absolutePath, pending.bytes);
  }

  await mkdir(path.dirname(dataFile), { recursive: true });
  await writeFile(dataFile, `${JSON.stringify(siteFeed, null, 2)}\n`, 'utf8');
  await writeFile(searchIndexFile, `${JSON.stringify(searchIndex, null, 2)}\n`, 'utf8');
  await cleanStaleMedia(keep);

  const imageCount = listings.reduce((total, listing) => total + listing.images.length, 0);
  console.log(
    `Feed listo: ${listings.length} publicaciones, ${feed.categories.length} categorías, ${imageCount} imágenes de producto y ${bannerCount} banners.`,
  );
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : 'Error desconocido';
  console.error(`No se pudo preparar el feed: ${message}`);
  process.exit(1);
});
