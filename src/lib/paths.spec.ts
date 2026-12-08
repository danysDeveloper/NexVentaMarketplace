import { describe, expect, it } from 'vitest';

import { categoryPath, publicPath, publicSegment } from './paths';

describe('paths', () => {
  it('construye el segmento público con el código en minúsculas', () => {
    expect(publicSegment('nevera-mabe', 'NV-0001')).toBe('nevera-mabe-nv-0001');
  });

  it('construye la ruta pública de la ficha', () => {
    expect(publicPath('nevera-mabe', 'NV-0001')).toBe('/p/nevera-mabe-nv-0001');
  });

  it('construye la ruta pública de la categoría', () => {
    expect(categoryPath('electrodomesticos')).toBe('/c/electrodomesticos');
  });
});
