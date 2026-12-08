import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { downloadImage } from './media';

const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=';

function pngBytes(): ArrayBuffer {
  const bytes = Buffer.from(PNG_BASE64, 'base64');
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
}

function response(
  body: ArrayBuffer | string | null,
  status: number,
  contentType: string,
): Response {
  return new Response(body, {
    status,
    headers: { 'content-type': contentType },
  });
}

async function encodedImage(format: 'webp' | 'jpeg'): Promise<ArrayBuffer> {
  const bytes = await sharp({
    create: { width: 1, height: 1, channels: 3, background: '#ffffff' },
  })
    .toFormat(format)
    .toBuffer();

  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
}

describe('downloadImage', () => {
  it('acepta un PNG válido y devuelve dimensiones, extensión y hash', async () => {
    const result = await downloadImage('https://example.test/foto.png', async () =>
      response(pngBytes(), 200, 'image/png'),
    );

    expect(result.width).toBe(1);
    expect(result.height).toBe(1);
    expect(result.extension).toBe('png');
    expect(result.hash).toMatch(/^[a-f0-9]{8}$/);
  });

  it('acepta WebP y JPEG válidos y devuelve la extensión normalizada', async () => {
    const webp = await downloadImage('https://example.test/foto.webp', async () =>
      response(await encodedImage('webp'), 200, 'image/webp'),
    );
    expect(webp.extension).toBe('webp');

    const jpeg = await downloadImage('https://example.test/foto.jpg', async () =>
      response(await encodedImage('jpeg'), 200, 'image/jpeg'),
    );
    expect(jpeg.extension).toBe('jpg');
  });

  it('rechaza una respuesta vacía', async () => {
    await expect(
      downloadImage('https://example.test/vacia.png', async () =>
        response(new ArrayBuffer(0), 200, 'image/png'),
      ),
    ).rejects.toThrow(/image_empty/);
  });

  it('rechaza una respuesta 404', async () => {
    await expect(
      downloadImage('https://example.test/falta.png', async () =>
        response(null, 404, 'text/plain'),
      ),
    ).rejects.toThrow(/image_fetch_failed/);
  });

  it('rechaza un MIME no permitido', async () => {
    await expect(
      downloadImage('https://example.test/foto.png', async () =>
        response(pngBytes(), 200, 'text/html'),
      ),
    ).rejects.toThrow(/image_type_invalid/);
  });

  it('rechaza una imagen de más de 8 MB', async () => {
    const oversized = new ArrayBuffer(8 * 1024 * 1024 + 1);

    await expect(
      downloadImage('https://example.test/grande.png', async () =>
        response(oversized, 200, 'image/png'),
      ),
    ).rejects.toThrow(/image_too_large/);
  });

  it('rechaza un archivo que dice ser PNG pero no lo es', async () => {
    await expect(
      downloadImage('https://example.test/falso.png', async () =>
        response(new Uint8Array([1, 2, 3]).buffer, 200, 'image/png'),
      ),
    ).rejects.toThrow();
  });
});
