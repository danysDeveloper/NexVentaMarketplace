import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const WHATSAPP_NUMBER = "5355555555";
const HOME_HEADING = "Electrodomésticos y hogar, directo por WhatsApp.";
const NEVERA_PATH = "/p/nevera-mabe-nv-0001";
const CAFETERA_PATH = "/p/cafetera-nv-0002";

const PAGES = [
  { path: "/", name: "home" },
  { path: "/productos", name: "productos" },
  { path: "/c/electrodomesticos", name: "categoría" },
  { path: NEVERA_PATH, name: "ficha" },
  { path: "/buscar", name: "búsqueda" },
  { path: "/ruta-inexistente", name: "404" },
] as const;

async function expectNoHorizontalOverflow(
  page: Page,
  label: string,
): Promise<void> {
  const metrics = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));

  expect(
    metrics.scrollWidth,
    `${label}: overflow del documento`,
  ).toBeLessThanOrEqual(metrics.clientWidth);
  expect(
    metrics.bodyScrollWidth,
    `${label}: overflow del body`,
  ).toBeLessThanOrEqual(metrics.clientWidth);
}

async function expectAxeClean(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const violations = results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    targets: violation.nodes.map((node) => node.target.join(" ")),
  }));

  expect(
    violations,
    `${label}: ${JSON.stringify(violations, null, 2)}`,
  ).toEqual([]);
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
      image.loading = "eager";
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
            image.addEventListener("load", finish, { once: true });
            image.addEventListener("error", finish, { once: true });
          }),
      ),
    );
  });
}

async function capture(page: Page, fileName: string): Promise<void> {
  await waitForAssets(page);
  await page.screenshot({ path: `e2e/shots/${fileName}`, fullPage: true });
}

test("home: sección editorial, banner con QR, cintillos y enlaces", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/NexVenta/);
  await expect(
    page.getByRole("heading", { level: 1, name: HOME_HEADING }),
  ).toBeVisible();

  const section = page
    .locator(".home-editorial .home-rail-section")
    .filter({ hasText: "Más vendidos" });
  await expect(
    section.getByRole("heading", { level: 2, name: "Más vendidos" }),
  ).toBeVisible();
  await expect(section).toContainText("Los favoritos de la casa.");
  await expect(section.locator(`a[href="${NEVERA_PATH}"]`)).toBeVisible();
  await expect(
    section.locator('a[href="/p/juego-de-sabanas-nv-0003"]'),
  ).toBeVisible();

  const banner = page.getByRole("complementary", {
    name: "Publicidad de Tienda aliada",
  });
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("Publicidad · Tienda aliada");
  await expect(banner).toContainText("Equipa tu cocina con descuento");
  await expect(banner).toContainText(
    "Beneficio exclusivo para clientes de NexVenta.",
  );
  const cta = banner.getByRole("link", { name: /Ir a la tienda/ });
  await expect(cta).toHaveAttribute("href", "https://tienda.example/oferta");
  await expect(cta).toHaveAttribute("target", "_blank");
  await expect(cta).toHaveAttribute("rel", "sponsored noopener noreferrer");
  await expect(
    banner.getByRole("img", { name: "Cocina equipada de la tienda aliada" }),
  ).toBeVisible();
  await expect(
    banner.getByRole("img", { name: "Código QR de Tienda aliada" }),
  ).toHaveAttribute("src", /^\/media\/banners\/qr-[0-9a-f]+\.svg$/);

  const rails = page.locator(".home-category");
  await expect(rails).toHaveCount(3);
  await expect(
    rails
      .filter({ hasText: "Electrodomésticos" })
      .getByRole("link", {
        name: "Ver todos los productos de Electrodomésticos",
      }),
  ).toHaveAttribute("href", "/c/electrodomesticos");
  await expect(
    rails
      .filter({ hasText: "Hogar" })
      .getByRole("link", { name: "Ver todos los productos de Hogar" }),
  ).toHaveAttribute("href", "/c/hogar");

  await page.locator(`a[href="${NEVERA_PATH}"]`).first().click();
  await expect(page).toHaveURL(new RegExp(`${NEVERA_PATH}$`));
  await expect(
    page.getByRole("heading", { level: 1, name: "Nevera Mabe" }),
  ).toBeVisible();
});

test("barra de categorías en home, productos y categoría", async ({ page }) => {
  const bar = page.getByRole("navigation", { name: "Categorías del catálogo" });

  await page.goto("/");
  await expect(bar.getByRole("link", { name: "Todos" })).toHaveAttribute(
    "href",
    "/productos",
  );
  await expect(
    bar.getByRole("link", { name: "Electrodomésticos" }),
  ).toHaveAttribute("href", "/c/electrodomesticos");
  await expect(bar.getByRole("link", { name: "Hogar" })).toHaveAttribute(
    "href",
    "/c/hogar",
  );
  await expect(bar.getByRole("link", { name: "Otros" })).toHaveAttribute(
    "href",
    "/c/otros",
  );

  await page.goto("/productos");
  await expect(bar.getByRole("link", { name: "Todos" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    bar.getByRole("link", { name: "Electrodomésticos" }),
  ).not.toHaveAttribute("aria-current", "page");

  await page.goto("/c/electrodomesticos");
  await expect(
    bar.getByRole("link", { name: "Electrodomésticos" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(bar.getByRole("link", { name: "Todos" })).not.toHaveAttribute(
    "aria-current",
    "page",
  );

  const chips = page.getByRole("navigation", {
    name: "Categorías",
    exact: true,
  });
  await expect(
    chips.getByRole("link", { name: "Electrodomésticos" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(chips.getByRole("link", { name: "Todos" })).not.toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("cada tarjeta ofrece WhatsApp directo sin abrir la ficha", async ({
  page,
}) => {
  await page.goto("/productos");

  const cards = page.locator(".product-card");
  await expect(cards).toHaveCount(3);

  for (const card of await cards.all()) {
    const whatsapp = card.getByRole("link", { name: /WhatsApp/i });
    await expect(whatsapp).toBeVisible();
    await expect(whatsapp).toHaveAttribute("href", /^https:\/\/wa\.me\//);
    await expect(whatsapp).toHaveAttribute("target", "_blank");
    await expect(whatsapp).toHaveAttribute(
      "rel",
      "noopener noreferrer",
    );
  }

  const card = cards.filter({ hasText: "Nevera Mabe" });
  const cta = card.getByRole("link", { name: /WhatsApp/i });
  const href = await cta.getAttribute("href");
  expect(href).not.toBeNull();

  const whatsappUrl = new URL(href!);
  expect(whatsappUrl.origin).toBe("https://wa.me");
  expect(whatsappUrl.pathname).toBe(`/${WHATSAPP_NUMBER}`);
  const message = whatsappUrl.searchParams.get("text") ?? "";
  expect(message).toContain("Nevera Mabe");
  expect(message).toContain("código NV-0001");
  expect(message).toContain(NEVERA_PATH);

  // La tarjeta no puede anidar enlaces: el botón es hermano del enlace principal.
  expect(
    await cta.evaluate((element) => Boolean(element.parentElement?.closest("a"))),
  ).toBe(false);

  await page.goto("/");
  const homeCards = page.locator(".product-card");
  expect(await homeCards.count()).toBeGreaterThan(0);
  for (const homeCard of await homeCards.all()) {
    await expect(
      homeCard.getByRole("link", { name: /WhatsApp/i }),
    ).toBeVisible();
  }
});

test("la barra de categorías queda fija durante el scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/productos");

  const bar = page.getByRole("navigation", { name: "Categorías del catálogo" });
  await expect(bar).toHaveCSS("position", "sticky");

  await page.evaluate(() =>
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: "instant",
    }),
  );
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0);

  await expect(bar).toBeInViewport();
  const box = await bar.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y).toBeLessThanOrEqual(1);
});

test("la búsqueda sticky aparece al pasar el buscador y busca", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/");

  const bar = page.getByRole("navigation", { name: "Categorías del catálogo" });
  const stickySearch = page.locator("[data-sticky-search]");
  await expect(stickySearch).toBeHidden();

  await page.evaluate(() =>
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: "instant",
    }),
  );
  await expect(stickySearch).toBeVisible();
  await expect(stickySearch).toHaveAttribute("data-visible", "true");

  const barBox = await bar.boundingBox();
  const searchBox = await stickySearch.boundingBox();
  expect(barBox).not.toBeNull();
  expect(searchBox).not.toBeNull();
  expect(searchBox!.y).toBeCloseTo(barBox!.height, 0);
  await expect(stickySearch.locator("form")).toHaveAttribute(
    "action",
    "/productos",
  );
  await expectNoHorizontalOverflow(page, "home con búsqueda sticky @375");

  const input = stickySearch.getByLabel("Buscar productos");
  await input.fill("nevera");
  await input.press("Enter");
  await expect(page).toHaveURL(/\/productos\?q=nevera/);
  await expect(page.locator("#catalog-q")).toHaveValue("nevera");
  await expect(page.locator("[data-catalog-item]:visible")).toHaveCount(1);

  await page.goto("/productos");
  await expect(stickySearch).toBeHidden();
  await page.evaluate(() =>
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: "instant",
    }),
  );
  await expect(stickySearch).toBeVisible();
  await expectAxeClean(page, "productos con búsqueda sticky");
});

test("la búsqueda sticky está disponible en fichas sin buscador principal", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto(NEVERA_PATH);

  const stickySearch = page.locator("[data-sticky-search]");
  await expect(stickySearch).toBeHidden();

  await page.evaluate(() =>
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: "instant",
    }),
  );
  await expect(stickySearch).toBeVisible();
  await expect(stickySearch.locator("form")).toHaveAttribute(
    "action",
    "/productos",
  );

  const input = stickySearch.getByLabel("Buscar productos");
  await input.fill("cafetera");
  await input.press("Enter");
  await expect(page).toHaveURL(/\/productos\?q=cafetera/);
  await expect(page.locator("#catalog-q")).toHaveValue("cafetera");
});

test("filtros en productos: búsqueda, precio, orden, URL y limpieza", async ({
  page,
}) => {
  await page.goto("/productos");
  const grid = page.locator("[data-catalog-grid]");
  const visibleItems = grid.locator("[data-catalog-item]:visible");
  const count = page.locator("[data-catalog-count]");
  const empty = page.locator("[data-catalog-empty]");

  await expect(visibleItems).toHaveCount(3);
  await expect(count).toHaveText("3 productos");

  await page.locator("#catalog-q").fill("nevera");
  await expect(visibleItems).toHaveCount(1);
  await expect(visibleItems.first()).toHaveAttribute(
    "data-catalog-id",
    "NV-0001",
  );
  await expect(count).toHaveText("1 producto");
  await expect(page).toHaveURL(/[?&]q=nevera/);

  await page.locator("#catalog-q").fill("");
  await page.locator("#catalog-min").fill("20");
  await page.locator("#catalog-max").fill("100");
  await expect(visibleItems).toHaveCount(2);
  await expect(count).toHaveText("2 productos");
  await expect(page).toHaveURL(/[?&]min=20/);
  await expect(page).toHaveURL(/[?&]max=100/);

  await page.locator("#catalog-min").fill("");
  await page.locator("#catalog-max").fill("");
  await page.locator("#catalog-order").selectOption("precio-desc");
  await expect(visibleItems.first()).toHaveAttribute(
    "data-catalog-id",
    "NV-0001",
  );
  await expect(page).toHaveURL(/[?&]orden=precio-desc/);

  await page.locator("#catalog-q").fill("no existe");
  await expect(visibleItems).toHaveCount(0);
  await expect(count).toHaveText("Sin resultados");
  await expect(empty).toBeVisible();
  await expect(
    empty.getByRole("heading", { name: "Sin resultados" }),
  ).toBeVisible();

  await page.locator(".catalog-filters [data-catalog-clear]").click();
  await expect(visibleItems).toHaveCount(3);
  await expect(count).toHaveText("3 productos");
  await expect(empty).toBeHidden();
  await expect(page).toHaveURL(/\/productos$/);
  await expect(page.locator("#catalog-q")).toBeFocused();
});

test("filtros en categoría: búsqueda, precio, orden y limpieza", async ({
  page,
}) => {
  await page.goto("/c/electrodomesticos");
  const grid = page.locator("[data-catalog-grid]");
  const visibleItems = grid.locator("[data-catalog-item]:visible");
  const count = page.locator("[data-catalog-count]");

  await expect(visibleItems).toHaveCount(2);
  await expect(count).toHaveText("2 productos");

  await page.locator("#catalog-q").fill("cafetera");
  await expect(visibleItems).toHaveCount(1);
  await expect(visibleItems.first()).toHaveAttribute(
    "data-catalog-id",
    "NV-0002",
  );
  await expect(page).toHaveURL(/[?&]q=cafetera/);

  await page.locator("#catalog-q").fill("");
  await page.locator("#catalog-min").fill("100");
  await expect(visibleItems).toHaveCount(1);
  await expect(visibleItems.first()).toHaveAttribute(
    "data-catalog-id",
    "NV-0001",
  );

  await page.locator("#catalog-min").fill("");
  await page.locator("#catalog-order").selectOption("precio-asc");
  await expect(visibleItems.first()).toHaveAttribute(
    "data-catalog-id",
    "NV-0002",
  );

  await page.locator("#catalog-order").selectOption("nombre");
  await expect(visibleItems.first()).toHaveAttribute(
    "data-catalog-id",
    "NV-0002",
  );
  await expect(page).toHaveURL(/[?&]orden=nombre/);

  await page.locator(".catalog-filters [data-catalog-clear]").click();
  await expect(visibleItems).toHaveCount(2);
  await expect(page).toHaveURL(/\/c\/electrodomesticos$/);
});

test("prefers-reduced-motion: sección y banner visibles sin animación", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  const section = page
    .locator(".home-editorial .home-rail-section")
    .filter({ hasText: "Más vendidos" });
  const banner = page.locator(".home-ad");

  await expect(section).toBeVisible();
  await expect(banner).toBeVisible();
  await expect(
    section.getByRole("heading", { level: 2, name: "Más vendidos" }),
  ).toBeVisible();
  await expect(
    banner.getByRole("link", { name: /Ir a la tienda/ }),
  ).toBeVisible();

  expect(
    await section.evaluate(
      (element) => getComputedStyle(element).animationName,
    ),
  ).toBe("none");
  expect(
    await banner.evaluate((element) => getComputedStyle(element).animationName),
  ).toBe("none");
});

test("categoría: productos y estado vacío", async ({ page }) => {
  await page.goto("/c/electrodomesticos");
  await expect(
    page.getByRole("heading", { level: 1, name: "Electrodomésticos" }),
  ).toBeVisible();
  await expect(page.locator(`a[href="${NEVERA_PATH}"]`)).toBeVisible();
  await expect(page.locator(`a[href="${CAFETERA_PATH}"]`)).toBeVisible();

  await page.goto("/c/otros");
  await expect(
    page.getByRole("heading", { level: 1, name: "Otros" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Esta categoría todavía está vacía" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Ver todos los productos" }),
  ).toBeVisible();
});

test("ficha: precio, código, descripción, galería y WhatsApp", async ({
  page,
}) => {
  await page.goto(NEVERA_PATH);
  await expect(
    page.getByRole("heading", { level: 1, name: "Nevera Mabe" }),
  ).toBeVisible();
  await expect(page.locator(".product-info__price")).toHaveText("$440.00 USD");
  await expect(page.locator(".product-info__code")).toHaveText(
    "Código NV-0001",
  );
  await expect(page.locator(".product-description")).toContainText(
    "Nevera de 9 pies cúbicos",
  );
  await expect(page.locator(".product-description")).toContainText(
    "<script>alert(1)</script>",
  );

  const mainImage = page.locator("#gallery-main");
  await expect(mainImage).toBeVisible();
  await expect(mainImage).toHaveAttribute("src", /^\/media\/nv-0001\/0-/);
  const naturalWidth = await mainImage.evaluate(
    (image: HTMLImageElement) => image.naturalWidth,
  );
  expect(naturalWidth).toBeGreaterThan(0);

  const cta = page.getByRole("link", { name: "Preguntar por WhatsApp" });
  const href = await cta.getAttribute("href");
  expect(href).not.toBeNull();
  const whatsappUrl = new URL(href!);
  expect(whatsappUrl.origin).toBe("https://wa.me");
  expect(whatsappUrl.pathname).toBe(`/${WHATSAPP_NUMBER}`);
  const message = whatsappUrl.searchParams.get("text") ?? "";
  expect(message).toContain("Nevera Mabe");
  expect(message).toContain("código NV-0001");
  expect(message).toContain("/p/nevera-mabe-nv-0001");
  for (const privateKey of [
    "supplier",
    "offer_id",
    "commission",
    "price_amount",
  ]) {
    expect(href).not.toContain(privateKey);
  }

  await page.goto(CAFETERA_PATH);
  await expect(
    page.getByRole("heading", { level: 1, name: "Cafetera" }),
  ).toBeVisible();
  await expect(page.locator(".product-info__price")).toHaveText("$35.50 USD");
  const placeholder = page.locator("#gallery-main");
  await expect(placeholder).toHaveAttribute("src", "/placeholder.svg");
  await expect(placeholder).toHaveAttribute("alt", /foto no disponible/);
});

test("búsqueda: título, código, acentos, sin resultados y filtro", async ({
  page,
}) => {
  await page.goto("/buscar");
  const items = page.locator("[data-search-results] > li");
  const status = page.locator("#search-status");
  const input = page.locator("#search-q");

  await expect(items).toHaveCount(3);

  await input.fill("nevera");
  await expect(status).toHaveText("1 producto");
  await expect(items.filter({ hasText: "Nevera Mabe" })).toBeVisible();
  await expect(items.filter({ hasText: "Cafetera" })).toBeHidden();

  await input.fill("nv-0001");
  await expect(status).toHaveText("1 producto");
  await expect(items.filter({ hasText: "Nevera Mabe" })).toBeVisible();

  await input.fill("cafe");
  await expect(status).toHaveText("1 producto");
  await expect(items.filter({ hasText: "Cafetera" })).toBeVisible();

  await input.fill("sabanas");
  await expect(status).toHaveText("1 producto");
  await expect(items.filter({ hasText: "Juego de sábanas" })).toBeVisible();

  await input.fill("producto que no existe");
  await expect(status).toHaveText("Sin resultados");
  await expect(
    page.getByRole("heading", { name: "Sin resultados" }),
  ).toBeVisible();

  await input.fill("");
  await page.getByLabel("Categoría", { exact: true }).selectOption("hogar");
  await expect(status).toHaveText("1 producto");
  await expect(items.filter({ hasText: "Juego de sábanas" })).toBeVisible();
  await expect(items.filter({ hasText: "Nevera Mabe" })).toBeHidden();
});

test("404: ruta inexistente", async ({ page }) => {
  const response = await page.goto("/ruta-inexistente");
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { level: 1, name: "No encontramos esa página." }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Volver al inicio" }),
  ).toBeVisible();
});

test("sin overflow horizontal en 360, 375, 768, 1024, 1280 y 1440", async ({
  page,
}) => {
  for (const width of [360, 375, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const { path, name } of PAGES) {
      await page.goto(path);
      await expect(page.locator("h1").first()).toBeVisible();
      await expectNoHorizontalOverflow(page, `${name} @ ${width}px`);
    }
  }
});

test("AXE sin violaciones en home, productos, categoría, ficha, búsqueda y 404", async ({
  page,
}) => {
  for (const { path, name } of PAGES) {
    await page.goto(path);
    await expect(page.locator("h1").first()).toBeVisible();
    await expectAxeClean(page, name);
  }
});

test("capturas de evidencia", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/");
  await capture(page, "marketplace-home-375.png");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await capture(page, "marketplace-home-1440.png");

  await page.goto(NEVERA_PATH);
  await capture(page, "marketplace-producto-1440.png");
});
