import { describe, expect, it } from 'vitest';

import { productJsonLd, safeJsonLd } from './jsonld';

const input = {
  name: 'Nevera Mabe',
  description: 'Nevera de 9 pies cúbicos.',
  images: ['https://nexventamarketplace.danyswebdeve.workers.dev/media/nv-0001/0-abc12345.png'],
  fallbackImage: 'https://nexventamarketplace.danyswebdeve.workers.dev/placeholder.svg',
  sku: 'NV-0001',
  priceUsd: 440,
  url: 'https://nexventamarketplace.danyswebdeve.workers.dev/p/nevera-mabe-nv-0001',
};

describe('productJsonLd', () => {
  it('genera el Product con los campos públicos', () => {
    const jsonLd = productJsonLd(input);

    expect(jsonLd['@context']).toBe('https://schema.org');
    expect(jsonLd['@type']).toBe('Product');
    expect(jsonLd.name).toBe('Nevera Mabe');
    expect(jsonLd.description).toBe('Nevera de 9 pies cúbicos.');
    expect(jsonLd.image).toEqual(input.images);
    expect(jsonLd.sku).toBe('NV-0001');
    expect(jsonLd.brand).toEqual({ '@type': 'Brand', name: 'NexVenta' });
    expect(jsonLd.offers.priceCurrency).toBe('USD');
    expect(jsonLd.offers.price).toBe('440.00');
    expect(jsonLd.offers.availability).toBe('https://schema.org/InStock');
    expect(jsonLd.offers.url).toBe(input.url);
  });

  it('usa el placeholder cuando la ficha no tiene fotos', () => {
    const jsonLd = productJsonLd({ ...input, images: [] });

    expect(jsonLd.image).toEqual([input.fallbackImage]);
  });
});

describe('safeJsonLd', () => {
  it('escapa las etiquetas de script', () => {
    const serialized = safeJsonLd({ description: '<script>alert(1)</script>' });

    expect(serialized).toContain('\\u003cscript');
    expect(serialized).not.toContain('</script>');
  });

  it('escapa ampersands y separadores de línea', () => {
    const serialized = safeJsonLd({ value: 'A&B\u2028C\u2029D' });

    expect(serialized).toContain('\\u0026');
    expect(serialized).toContain('\\u2028');
    expect(serialized).toContain('\\u2029');
  });
});
