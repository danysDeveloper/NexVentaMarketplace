import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const WHATSAPP_NUMBER = '5355555555';
const HOME_HEADING = 'Electrodomésticos y hogar, directo por WhatsApp.';
const NEVERA_PATH = '/p/nevera-mabe-nv-0001';
const CAFETERA_PATH = '/p/cafetera-nv-0002';

const PAGES = [
  { path: '/', name: 'home' },
  { path: '/c/electrodomesticos', name: 'categoría' },
  { path: NEVERA_PATH, name: 'ficha' },
  { path: '/buscar', name: 'búsqueda' },
  { path: '/ruta-inexistente', name: '404' },
] as const;

async function expectNoHorizontalOverflow(page: Page, label: string): Promise<void> {
  const metrics = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));

  expect(metrics.scrollWidth, `${label}: overflow del documento`).toBeLessThanOrEqual(
    metrics.clientWidth,
  );
  expect(metrics.bodyScrollWidth, `${label}: overflow del body`).toBeLessThanOrEqual(
    metrics.clientWidth,
  );
}

async function expectAxeClean(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const violations = results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    targets: violation.nodes.map((node) => node.target.join(' ')),
  }));

  expect(violations, `${label}: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
}

async function waitForAssets(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => {
        setTimeout(resolve, 2_000);
      }),
    ]);

    const images = Array.from(document.images);
    for (const image of images) {
      image.loading = 'eager';
    }

    await Promise.all(
      images.map(
        (image) =>
          new Promise<void>((resolve) => {
            if (image.complete) {
              resolve();
              return;
            }
            const timer = setTimeout(resolve, 5_000);
            const finish = () => {
              clearTimeout(timer);
              resolve();
            };
            image.addEventListener('load', finish, { once: true });
            image.addEventListener('error', finish, { once: true });
          }),
      ),
    );
  });
}

async function capture(page: Page, fileName: string): Promise<void> {
  await waitForAssets(page);
  await page.screenshot({ path: `e2e/shots/${fileName}`, fullPage: true });
}

test('home: hero, categorías y enlaces principales', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/NexVenta/);
  await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeVisible();
  await expect(page.locator('.category-card')).toHaveCount(3);
  await expect(page.locator('.category-card', { hasText: 'Electrodomésticos' })).toBeVisible();
  await expect(page.locator('.category-card', { hasText: 'Hogar' })).toBeVisible();
  await expect(page.locator('.category-card', { hasText: 'Otros' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Ver todos los productos/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Cómo comprar' })).toBeVisible();

  await page.locator('a[href="/c/electrodomesticos"]').click();
  await expect(page).toHaveURL(/\/c\/electrodomesticos$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Electrodomésticos' })).toBeVisible();

  await page.goto('/');
  await page.locator(`a[href="${NEVERA_PATH}"]`).click();
  await expect(page).toHaveURL(new RegExp(`${NEVERA_PATH}$`));
  await expect(page.getByRole('heading', { level: 1, name: 'Nevera Mabe' })).toBeVisible();
});

test('categoría: productos y estado vacío', async ({ page }) => {
  await page.goto('/c/electrodomesticos');
  await expect(page.getByRole('heading', { level: 1, name: 'Electrodomésticos' })).toBeVisible();
  await expect(page.locator(`a[href="${NEVERA_PATH}"]`)).toBeVisible();
  await expect(page.locator(`a[href="${CAFETERA_PATH}"]`)).toBeVisible();

  await page.goto('/c/otros');
  await expect(page.getByRole('heading', { level: 1, name: 'Otros' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Esta categoría todavía está vacía' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ver todos los productos' })).toBeVisible();
});

test('ficha: precio, código, descripción, galería y WhatsApp', async ({ page }) => {
  await page.goto(NEVERA_PATH);
  await expect(page.getByRole('heading', { level: 1, name: 'Nevera Mabe' })).toBeVisible();
  await expect(page.locator('.product-info__price')).toHaveText('$440.00 USD');
  await expect(page.locator('.product-info__code')).toHaveText('Código NV-0001');
  await expect(page.locator('.product-description')).toContainText('Nevera de 9 pies cúbicos');
  await expect(page.locator('.product-description')).toContainText('<script>alert(1)</script>');

  const mainImage = page.locator('#gallery-main');
  await expect(mainImage).toBeVisible();
  await expect(mainImage).toHaveAttribute('src', /^\/media\/nv-0001\/0-/);
  const naturalWidth = await mainImage.evaluate((image: HTMLImageElement) => image.naturalWidth);
  expect(naturalWidth).toBeGreaterThan(0);

  const cta = page.getByRole('link', { name: 'Preguntar por WhatsApp' });
  const href = await cta.getAttribute('href');
  expect(href).not.toBeNull();
  const whatsappUrl = new URL(href!);
  expect(whatsappUrl.origin).toBe('https://wa.me');
  expect(whatsappUrl.pathname).toBe(`/${WHATSAPP_NUMBER}`);
  const message = whatsappUrl.searchParams.get('text') ?? '';
  expect(message).toContain('Nevera Mabe');
  expect(message).toContain('código NV-0001');
  expect(message).toContain('/p/nevera-mabe-nv-0001');
  for (const privateKey of ['supplier', 'offer_id', 'commission', 'price_amount']) {
    expect(href).not.toContain(privateKey);
  }

  await page.goto(CAFETERA_PATH);
  await expect(page.getByRole('heading', { level: 1, name: 'Cafetera' })).toBeVisible();
  await expect(page.locator('.product-info__price')).toHaveText('$35.50 USD');
  const placeholder = page.locator('#gallery-main');
  await expect(placeholder).toHaveAttribute('src', '/placeholder.svg');
  await expect(placeholder).toHaveAttribute('alt', /foto no disponible/);
});

test('búsqueda: título, código, acentos, sin resultados y filtro', async ({ page }) => {
  await page.goto('/buscar');
  const items = page.locator('[data-search-results] > li');
  const status = page.locator('#search-status');
  const input = page.getByLabel('Buscar productos');

  await expect(items).toHaveCount(3);

  await input.fill('nevera');
  await expect(status).toHaveText('1 producto');
  await expect(items.filter({ hasText: 'Nevera Mabe' })).toBeVisible();
  await expect(items.filter({ hasText: 'Cafetera' })).toBeHidden();

  await input.fill('nv-0001');
  await expect(status).toHaveText('1 producto');
  await expect(items.filter({ hasText: 'Nevera Mabe' })).toBeVisible();

  await input.fill('cafe');
  await expect(status).toHaveText('1 producto');
  await expect(items.filter({ hasText: 'Cafetera' })).toBeVisible();

  await input.fill('sabanas');
  await expect(status).toHaveText('1 producto');
  await expect(items.filter({ hasText: 'Juego de sábanas' })).toBeVisible();

  await input.fill('producto que no existe');
  await expect(status).toHaveText('Sin resultados');
  await expect(page.getByRole('heading', { name: 'Sin resultados' })).toBeVisible();

  await input.fill('');
  await page.getByLabel('Categoría').selectOption('hogar');
  await expect(status).toHaveText('1 producto');
  await expect(items.filter({ hasText: 'Juego de sábanas' })).toBeVisible();
  await expect(items.filter({ hasText: 'Nevera Mabe' })).toBeHidden();
});

test('404: ruta inexistente', async ({ page }) => {
  const response = await page.goto('/ruta-inexistente');
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole('heading', { level: 1, name: 'No encontramos esa página.' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Volver al inicio' })).toBeVisible();
});

test('sin overflow horizontal en 375, 768, 1024 y 1440', async ({ page }) => {
  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const { path, name } of PAGES) {
      await page.goto(path);
      await expect(page.locator('h1').first()).toBeVisible();
      await expectNoHorizontalOverflow(page, `${name} @ ${width}px`);
    }
  }
});

test('AXE sin violaciones en home, categoría, ficha, búsqueda y 404', async ({ page }) => {
  for (const { path, name } of PAGES) {
    await page.goto(path);
    await expect(page.locator('h1').first()).toBeVisible();
    await expectAxeClean(page, name);
  }
});

test('capturas de evidencia', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto('/');
  await capture(page, 'marketplace-home-375.png');

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await capture(page, 'marketplace-home-1440.png');

  await page.goto(NEVERA_PATH);
  await capture(page, 'marketplace-producto-1440.png');
});
