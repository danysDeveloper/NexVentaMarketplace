import { describe, expect, it } from 'vitest';
import {
  formatUsd,
  publicPath,
  publicSegment,
  whatsappMessage,
  whatsappUrl,
} from './copy';

describe('formatUsd', () => {
  it('formatea enteros y decimales con dos cifras', () => {
    expect(formatUsd(440)).toBe('$440.00 USD');
    expect(formatUsd(35.5)).toBe('$35.50 USD');
    expect(formatUsd(0.1 + 0.2)).toBe('$0.30 USD');
  });
});

describe('publicSegment', () => {
  it('une el slug y el código en minúsculas', () => {
    expect(publicSegment('nevera-mabe', 'NV-0001')).toBe('nevera-mabe-nv-0001');
  });
});

describe('publicPath', () => {
  it('construye la ruta pública de la ficha', () => {
    expect(publicPath('nevera-mabe', 'NV-0001')).toBe('/p/nevera-mabe-nv-0001');
  });
});

describe('whatsappUrl', () => {
  it('deja solo dígitos y codifica el mensaje', () => {
    const url = new URL(whatsappUrl('+53 5555 5555', 'Hola, ¿precio?'));

    expect(url.origin).toBe('https://wa.me');
    expect(url.pathname).toBe('/5355555555');
    expect(url.searchParams.get('text')).toBe('Hola, ¿precio?');
  });
});

describe('whatsappMessage', () => {
  it('incluye título, código y enlace con el texto de NexVenta', () => {
    const message = whatsappMessage({
      title: 'Nevera Mabe',
      referenceCode: 'NV-0001',
      url: 'https://nexventamarketplace.danyswebdeve.workers.dev/p/nevera-mabe-nv-0001',
    });

    expect(message).toBe(
      'Hola, me interesa Nevera Mabe (código NV-0001). ' +
        'Lo vi en NexVenta: https://nexventamarketplace.danyswebdeve.workers.dev/p/nevera-mabe-nv-0001',
    );
  });

  it('usa el nombre de tienda opcional', () => {
    const message = whatsappMessage({
      title: 'Nevera Mabe',
      referenceCode: 'NV-0001',
      url: 'https://nexventamarketplace.danyswebdeve.workers.dev/p/nevera-mabe-nv-0001',
      storeName: 'Mi Tienda',
    });

    expect(message).toContain('Lo vi en Mi Tienda:');
  });

  it('vuelve a NexVenta si el nombre de tienda está vacío', () => {
    const message = whatsappMessage({
      title: 'Nevera Mabe',
      referenceCode: 'NV-0001',
      url: 'https://nexventamarketplace.danyswebdeve.workers.dev/p/nevera-mabe-nv-0001',
      storeName: '   ',
    });

    expect(message).toContain('Lo vi en NexVenta:');
  });
});
