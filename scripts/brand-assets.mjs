import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');
const brandDir = path.join(publicDir, 'brand');
const source = path.join(brandDir, 'nexventa-avatar.jpg');

function circleMask(size) {
  return Buffer.from(
    `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">` +
      `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/>` +
      '</svg>',
  );
}

async function circularLogo(size) {
  const logo = await sharp(source).resize(size, size, { fit: 'cover' }).toBuffer();
  return sharp(logo)
    .composite([{ input: circleMask(size), blend: 'dest-in' }])
    .png()
    .toBuffer();
}

async function writeFavicon(size, filename) {
  const logo = await circularLogo(size);
  const canvas = sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: '#F7F1E6',
    },
  });

  await canvas
    .composite([{ input: logo }])
    .png()
    .toFile(path.join(publicDir, filename));
}

async function writeHeaderLogo() {
  await sharp(source)
    .resize(132, 132, { fit: 'cover' })
    .jpeg({ quality: 90 })
    .toFile(path.join(brandDir, 'nexventa-avatar-132.jpg'));
}

async function writeOpenGraph() {
  const logo = await circularLogo(320);
  const layout = Buffer.from(
    '<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">' +
      '<rect width="1200" height="630" fill="#F7F1E6"/>' +
      '<text x="460" y="258" font-family="Segoe UI, Arial, sans-serif" font-size="84" font-weight="700" fill="#142E5F">NexVenta</text>' +
      '<rect x="460" y="292" width="96" height="4" fill="#C25B3A"/>' +
      '<text x="460" y="370" font-family="Segoe UI, Arial, sans-serif" font-size="40" fill="#4A4A4A">Electrodomésticos y hogar,</text>' +
      '<text x="460" y="422" font-family="Segoe UI, Arial, sans-serif" font-size="40" fill="#4A4A4A">directo por WhatsApp.</text>' +
      '</svg>',
  );

  await sharp(layout)
    .composite([{ input: logo, left: 96, top: 155 }])
    .jpeg({ quality: 88 })
    .toFile(path.join(brandDir, 'og-default.jpg'));
}

async function main() {
  await mkdir(brandDir, { recursive: true });
  await writeFavicon(32, 'favicon-32.png');
  await writeFavicon(192, 'favicon-192.png');
  await writeFavicon(180, 'apple-touch-icon.png');
  await writeHeaderLogo();
  await writeOpenGraph();
  console.log(
    'Assets de marca generados: favicon-32, favicon-192, apple-touch-icon, avatar-132, og-default.',
  );
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : 'Error desconocido';
  console.error(`No se pudieron generar los assets: ${message}`);
  process.exit(1);
});
