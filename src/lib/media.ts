import sharp from 'sharp';

const MAX_BYTES = 8 * 1024 * 1024;

export type ImageExtension = 'webp' | 'jpg' | 'png';

export interface DownloadedImage {
  readonly bytes: Uint8Array;
  readonly extension: ImageExtension;
  readonly width: number;
  readonly height: number;
  readonly hash: string;
}

export type ImageFetch = (url: string) => Promise<Response>;

const MIME_EXTENSIONS: Record<string, ImageExtension> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

const FORMAT_EXTENSIONS: Record<string, ImageExtension> = {
  webp: 'webp',
  jpeg: 'jpg',
  png: 'png',
};

/**
 * Descarga una imagen pública, valida MIME y tamaño, y obtiene sus dimensiones.
 * El hash SHA-1 corto forma parte del nombre local para invalidar caché.
 */
export async function downloadImage(
  url: string,
  fetchImpl: ImageFetch = (input) => fetch(input),
): Promise<DownloadedImage> {
  let response: Response;
  try {
    response = await fetchImpl(url);
  } catch {
    throw new Error('image_fetch_failed');
  }

  if (!response.ok) {
    throw new Error(`image_fetch_failed: ${response.status}`);
  }

  const contentType = (response.headers.get('content-type') ?? '')
    .split(';')[0]
    ?.trim()
    .toLowerCase();

  if (!contentType || !(contentType in MIME_EXTENSIONS)) {
    throw new Error('image_type_invalid');
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength === 0) {
    throw new Error('image_empty');
  }
  if (bytes.byteLength > MAX_BYTES) {
    throw new Error('image_too_large');
  }

  let width: number | undefined;
  let height: number | undefined;
  let format: string | undefined;
  try {
    const metadata = await sharp(bytes).metadata();
    width = metadata.width;
    height = metadata.height;
    format = metadata.format;
  } catch {
    throw new Error('image_invalid');
  }

  if (!width || !height) {
    throw new Error('image_dimensions_missing');
  }

  const extension = format ? FORMAT_EXTENSIONS[format] : undefined;
  if (!extension) {
    throw new Error('image_format_invalid');
  }

  const digest = await crypto.subtle.digest('SHA-1', bytes);
  const hash = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 8);

  return {
    bytes,
    extension,
    width,
    height,
    hash,
  };
}
