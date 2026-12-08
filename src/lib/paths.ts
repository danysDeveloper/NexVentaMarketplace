export { publicPath, publicSegment } from './copy.ts';

/** Ruta pública de una categoría. */
export function categoryPath(slug: string): string {
  return `/c/${slug}`;
}
