export interface ProductJsonLdInput {
  readonly name: string;
  readonly description: string;
  readonly images: readonly string[];
  readonly fallbackImage: string;
  readonly sku: string;
  readonly priceUsd: number;
  readonly url: string;
}

export interface ProductJsonLd {
  readonly '@context': 'https://schema.org';
  readonly '@type': 'Product';
  readonly name: string;
  readonly description: string;
  readonly image: readonly string[];
  readonly sku: string;
  readonly brand: {
    readonly '@type': 'Brand';
    readonly name: 'NexVenta';
  };
  readonly offers: {
    readonly '@type': 'Offer';
    readonly priceCurrency: 'USD';
    readonly price: string;
    readonly availability: 'https://schema.org/InStock';
    readonly url: string;
  };
}

/** JSON-LD `Product` público, sin proveedor ni comisión. */
export function productJsonLd(input: ProductJsonLdInput): ProductJsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: input.name,
    description: input.description,
    image: input.images.length > 0 ? input.images : [input.fallbackImage],
    sku: input.sku,
    brand: { '@type': 'Brand', name: 'NexVenta' },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'USD',
      price: input.priceUsd.toFixed(2),
      availability: 'https://schema.org/InStock',
      url: input.url,
    },
  };
}

/**
 * Serializa JSON-LD para insertarlo con `set:html`.
 * Escapa `<`, `>` y `&` para que una descripción no pueda cerrar el script.
 */
export function safeJsonLd(value: unknown): string {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) {
    throw new Error('jsonld_no_serializable');
  }

  return serialized
    .replace(/&/g, '\\u0026')
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
