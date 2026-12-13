import { describe, expect, it } from 'vitest';

import { bannerQrSvg } from './qr';

describe('bannerQrSvg', () => {
  it('genera un SVG no vacío con viewBox', async () => {
    const svg = await bannerQrSvg('https://example.com/oferta');

    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('viewBox');
    expect(svg.length).toBeGreaterThan(0);
  });

  it('genera SVG distintos para URLs distintas', async () => {
    const first = await bannerQrSvg('https://example.com/oferta');
    const second = await bannerQrSvg('https://example.com/otra');

    expect(first).not.toBe(second);
  });
});
