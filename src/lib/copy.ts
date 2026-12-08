export interface WhatsappMessageInput {
  readonly title: string;
  readonly referenceCode: string;
  readonly url: string;
  readonly storeName?: string;
}

const USD_FORMATTER = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** `$440.00 USD`. */
export function formatUsd(amount: number): string {
  return `$${USD_FORMATTER.format(amount)} USD`;
}

/** Segmento público `<slug>-<ref>` en minúsculas. */
export function publicSegment(slug: string, referenceCode: string): string {
  return `${slug}-${referenceCode.toLowerCase()}`;
}

/** Ruta pública `/p/<slug>-<ref>`. */
export function publicPath(slug: string, referenceCode: string): string {
  return `/p/${publicSegment(slug, referenceCode)}`;
}

/** Mensaje exacto del CTA de la ficha pública. */
export function whatsappMessage(input: WhatsappMessageInput): string {
  const storeName = input.storeName?.trim() || 'NexVenta';
  return (
    `Hola, me interesa ${input.title} (código ${input.referenceCode}). ` +
    `Lo vi en ${storeName}: ${input.url}`
  );
}

/** Enlace `wa.me` con el mensaje codificado. */
export function whatsappUrl(number: string, message: string): string {
  return `https://wa.me/${digits(number)}?text=${encodeURIComponent(message)}`;
}

function digits(value: string): string {
  return value.replace(/\D/g, '');
}
