/**
 * Datos de ejemplo para el prototipo de portada.
 * No se usan en producción: solo alimentan /prototipo y /prototipo/[slug].
 */

export interface DemoCategory {
  readonly slug: string;
  readonly name: string;
  readonly sortOrder: number;
}

export interface DemoProduct {
  readonly id: string;
  readonly title: string;
  readonly referenceCode: string;
  readonly categorySlug: string;
  readonly categoryName: string;
  readonly priceUsd: number;
  readonly image: string;
  readonly imageAlt: string;
  readonly href?: string;
}

export interface DemoSection {
  readonly title: string;
  readonly subtitle: string;
  readonly productIds: readonly string[];
}

export interface DemoBanner {
  readonly id: string;
  readonly brand: string;
  readonly headline: string;
  readonly description: string;
  readonly cta: string;
  readonly href: string;
  readonly accent: string;
  readonly footnote: string;
}

export const demoCategories: readonly DemoCategory[] = [
  { slug: 'electrodomesticos', name: 'Electrodomésticos', sortOrder: 0 },
  { slug: 'hogar', name: 'Hogar', sortOrder: 1 },
  { slug: 'tecnologia', name: 'Tecnología', sortOrder: 2 },
  { slug: 'belleza', name: 'Belleza', sortOrder: 3 },
  { slug: 'mascotas', name: 'Mascotas', sortOrder: 4 },
];

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (character) => {
    switch (character) {
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '&':
        return '&amp;';
      case '"':
        return '&quot;';
      case "'":
        return '&apos;';
      default:
        return character;
    }
  });
}

function productArt(background: string, accent: string, variant: number): string {
  const offset = (variant % 5) * 24;
  const label = escapeXml(`Producto de ejemplo ${variant}`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" role="img" aria-label="${label}">
    <rect width="800" height="1000" fill="${background}"/>
    <circle cx="${340 + offset}" cy="${360 + offset}" r="190" fill="${accent}" opacity="0.16"/>
    <circle cx="${520 - offset}" cy="${560 - offset}" r="120" fill="${accent}" opacity="0.1"/>
    <rect x="150" y="700" width="500" height="22" rx="11" fill="${accent}" opacity="0.38"/>
    <rect x="220" y="748" width="360" height="14" rx="7" fill="${accent}" opacity="0.22"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const homeArt = (variant: number) => productArt('#F7F1E6', '#C25B3A', variant);
const techArt = (variant: number) => productArt('#EEF1F6', '#142E5F', variant);
const beautyArt = (variant: number) => productArt('#F8EFEA', '#D99A2B', variant);
const petArt = (variant: number) => productArt('#F1F3EC', '#075E54', variant);

const categoryNames: Record<string, string> = {
  electrodomesticos: 'Electrodomésticos',
  hogar: 'Hogar',
  tecnologia: 'Tecnología',
  belleza: 'Belleza',
  mascotas: 'Mascotas',
};

const products: readonly DemoProduct[] = [
  {
    id: 'nevera-mabe',
    title: 'Nevera Mabe',
    referenceCode: 'NV-0001',
    categorySlug: 'electrodomesticos',
    categoryName: categoryNames['electrodomesticos'],
    priceUsd: 440,
    image: '/media/nv-0001/0-b4f3302f.png',
    imageAlt: 'Nevera Mabe',
    href: '/p/nevera-mabe-nv-0001',
  },
  {
    id: 'cafetera',
    title: 'Cafetera',
    referenceCode: 'NV-0002',
    categorySlug: 'electrodomesticos',
    categoryName: categoryNames['electrodomesticos'],
    priceUsd: 35.5,
    image: productArt('#F2EEE5', '#C25B3A', 1),
    imageAlt: 'Cafetera: imagen de ejemplo',
    href: '/p/cafetera-nv-0002',
  },
  {
    id: 'juego-de-sabanas',
    title: 'Juego de sábanas',
    referenceCode: 'NV-0003',
    categorySlug: 'hogar',
    categoryName: categoryNames['hogar'],
    priceUsd: 22,
    image: homeArt(2),
    imageAlt: 'Juego de sábanas: imagen de ejemplo',
    href: '/p/juego-de-sabanas-nv-0003',
  },
  {
    id: 'set-de-ollas',
    title: 'Set de ollas antiadherentes',
    referenceCode: 'NV-0104',
    categorySlug: 'hogar',
    categoryName: categoryNames['hogar'],
    priceUsd: 59.99,
    image: homeArt(3),
    imageAlt: 'Set de ollas: imagen de ejemplo',
  },
  {
    id: 'lampara-de-mesa',
    title: 'Lámpara de mesa',
    referenceCode: 'NV-0105',
    categorySlug: 'hogar',
    categoryName: categoryNames['hogar'],
    priceUsd: 34.5,
    image: homeArt(4),
    imageAlt: 'Lámpara de mesa: imagen de ejemplo',
  },
  {
    id: 'organizador-de-cocina',
    title: 'Organizador de cocina',
    referenceCode: 'NV-0106',
    categorySlug: 'hogar',
    categoryName: categoryNames['hogar'],
    priceUsd: 18.75,
    image: homeArt(5),
    imageAlt: 'Organizador de cocina: imagen de ejemplo',
  },
  {
    id: 'microondas',
    title: 'Microondas 20 L',
    referenceCode: 'NV-0107',
    categorySlug: 'electrodomesticos',
    categoryName: categoryNames['electrodomesticos'],
    priceUsd: 129,
    image: productArt('#F2EEE5', '#C25B3A', 2),
    imageAlt: 'Microondas: imagen de ejemplo',
  },
  {
    id: 'licuadora',
    title: 'Licuadora de vaso',
    referenceCode: 'NV-0108',
    categorySlug: 'electrodomesticos',
    categoryName: categoryNames['electrodomesticos'],
    priceUsd: 49.99,
    image: productArt('#F2EEE5', '#C25B3A', 6),
    imageAlt: 'Licuadora: imagen de ejemplo',
  },
  {
    id: 'audifonos',
    title: 'Audífonos inalámbricos',
    referenceCode: 'NV-0109',
    categorySlug: 'tecnologia',
    categoryName: categoryNames['tecnologia'],
    priceUsd: 29.99,
    image: techArt(3),
    imageAlt: 'Audífonos inalámbricos: imagen de ejemplo',
  },
  {
    id: 'parlante-bluetooth',
    title: 'Parlante Bluetooth',
    referenceCode: 'NV-0110',
    categorySlug: 'tecnologia',
    categoryName: categoryNames['tecnologia'],
    priceUsd: 39.5,
    image: techArt(4),
    imageAlt: 'Parlante Bluetooth: imagen de ejemplo',
  },
  {
    id: 'smartwatch',
    title: 'Smartwatch',
    referenceCode: 'NV-0111',
    categorySlug: 'tecnologia',
    categoryName: categoryNames['tecnologia'],
    priceUsd: 59,
    image: techArt(5),
    imageAlt: 'Smartwatch: imagen de ejemplo',
  },
  {
    id: 'secador-de-cabello',
    title: 'Secador de cabello',
    referenceCode: 'NV-0112',
    categorySlug: 'belleza',
    categoryName: categoryNames['belleza'],
    priceUsd: 27.99,
    image: beautyArt(2),
    imageAlt: 'Secador de cabello: imagen de ejemplo',
  },
  {
    id: 'set-de-cuidado-facial',
    title: 'Set de cuidado facial',
    referenceCode: 'NV-0113',
    categorySlug: 'belleza',
    categoryName: categoryNames['belleza'],
    priceUsd: 24.5,
    image: beautyArt(5),
    imageAlt: 'Set de cuidado facial: imagen de ejemplo',
  },
  {
    id: 'cama-para-mascotas',
    title: 'Cama para mascotas',
    referenceCode: 'NV-0114',
    categorySlug: 'mascotas',
    categoryName: categoryNames['mascotas'],
    priceUsd: 32,
    image: petArt(1),
    imageAlt: 'Cama para mascotas: imagen de ejemplo',
  },
  {
    id: 'comedero-doble',
    title: 'Comedero doble',
    referenceCode: 'NV-0115',
    categorySlug: 'mascotas',
    categoryName: categoryNames['mascotas'],
    priceUsd: 14.99,
    image: petArt(4),
    imageAlt: 'Comedero doble: imagen de ejemplo',
  },
];

export const demoProducts: readonly DemoProduct[] = products;

const productMap = new Map(products.map((product) => [product.id, product]));

export function productById(id: string): DemoProduct {
  const product = productMap.get(id);
  if (!product) {
    throw new Error(`Producto de prototipo desconocido: ${id}`);
  }
  return product;
}

export function productsForSection(section: DemoSection): readonly DemoProduct[] {
  return section.productIds.map(productById);
}

export function productsByCategory(categorySlug: string): readonly DemoProduct[] {
  return products.filter((product) => product.categorySlug === categorySlug);
}

export const demoSections: readonly DemoSection[] = [
  {
    title: 'Más vendidos',
    subtitle: 'Los que más se están llevando esta temporada.',
    productIds: ['nevera-mabe', 'cafetera', 'audifonos', 'set-de-ollas'],
  },
  {
    title: 'Nuevos',
    subtitle: 'Recién llegados al catálogo.',
    productIds: ['juego-de-sabanas', 'microondas', 'smartwatch', 'set-de-cuidado-facial'],
  },
  {
    title: 'En tendencia',
    subtitle: 'Lo que más están buscando los clientes.',
    productIds: ['licuadora', 'parlante-bluetooth', 'lampara-de-mesa', 'comedero-doble'],
  },
];

export const demoBanners: readonly DemoBanner[] = [
  {
    id: 'cocina-total',
    brand: 'Cocina Total',
    headline: 'Hasta 30% en ollas y utensilios',
    description:
      'Compra en la tienda aliada y llévate un descuento especial. Nosotros recibimos una comisión por tu compra.',
    cta: 'Ir a la tienda',
    href: '#',
    accent: '#D99A2B',
    footnote: 'Publicidad · enlace de afiliado de ejemplo',
  },
  {
    id: 'tecnoaliados',
    brand: 'TecnoAliados',
    headline: 'Tecnología con garantía y envío',
    description:
      'Audífonos, parlantes y accesorios con precios de aliado. Compra directo en su tienda.',
    cta: 'Ver ofertas',
    href: '#',
    accent: '#C25B3A',
    footnote: 'Publicidad · enlace de afiliado de ejemplo',
  },
  {
    id: 'mascotas-felices',
    brand: 'Mascotas Felices',
    headline: 'Todo para consentir a tu mascota',
    description:
      'Camas, comederos y juguetes con entrega a domicilio. Comisión para NexVenta por cada venta.',
    cta: 'Ir a la tienda',
    href: '#',
    accent: '#075E54',
    footnote: 'Publicidad · enlace de afiliado de ejemplo',
  },
];

export const demoAllProducts: readonly DemoProduct[] = products;

export function getPrototypeCategoryPaths(): Array<{
  params: { slug: string };
  props: { category: DemoCategory; products: readonly DemoProduct[] };
}> {
  const allCategory: DemoCategory = {
    slug: 'todos',
    name: 'Todos los productos',
    sortOrder: -1,
  };

  return [
    { params: { slug: allCategory.slug }, props: { category: allCategory, products } },
    ...demoCategories.map((category) => ({
      params: { slug: category.slug },
      props: { category, products: productsByCategory(category.slug) },
    })),
  ];
}
