import { test, expect, type Page } from "@playwright/test";
import { avanzar, fecha } from "../../src/lib/fechas";
const dia = avanzar(fecha(), 1);
const nombre = () => "Ensayo " + crypto.randomUUID().slice(0, 6);
async function panel(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Explorar demo de Divinas" }).click();
  await expect(page.getByText("Agenda del salón")).toBeVisible();
  await page.goto("/agenda?day=" + dia);
}
async function reservar(page: Page, n: string) {
  await page.locator(".slots button").first().click({ timeout: 12000 });
  await page.locator("dialog .primary").click();
  await page.locator("dialog").getByLabel("Nombre", { exact: true }).fill(n);
  await page.getByRole("checkbox", { name: /Acepto guardar/ }).check();
  await page
    .getByRole("checkbox", { name: /Autorizo la confirmación/ })
    .check();
  await page.getByText("Confirmar cita de prueba").click();
  await expect(page.getByText("Cita de prueba creada")).toBeVisible();
}
test("Dos sesiones, agenda en vivo y autogestión de la visita", async ({
  page,
  browser,
}) => {
  const n = nombre();
  await panel(page);
  const publica = await browser.newPage({
    locale: "es-CO",
    viewport: { width: 360, height: 800 },
  });
  await publica.goto("/divinas-salon");
  await publica.locator(".service").first().press("Enter");
  await publica.locator(".cart .primary").click();
  await reservar(publica, n);
  await expect(page.getByText(n, { exact: false })).toBeVisible({
    timeout: 14000,
  });
  const search = page.getByRole("searchbox");
  await search.fill("no existe");
  await expect(page.getByText("Sin coincidencias en este día.")).toBeVisible();
  await search.fill(n);
  await expect(page.getByText(n, { exact: false })).toBeVisible();
  await search.clear();
  await search.blur();
  await publica.getByText("Gestionar mi cita").click();
  await expect(publica.getByText("Cambiar horario")).toBeVisible();
  for (const width of [360, 1440]) {
    await publica.setViewportSize({ width, height: width === 360 ? 800 : 960 });
    expect(
      await publica.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await publica.screenshot({
      path: ".local/cita-" + width + ".png",
      fullPage: true,
    });
  }
  await publica.locator(".slots button").first().click();
  await publica.getByRole("button", { name: /Mover visita/ }).click();
  await expect(publica.getByText(/Ya usaste el cambio/)).toBeVisible();
  await publica.getByText("Cancelar cita").click();
  await publica.getByText("Sí, cancelar visita").click();
  await expect(publica.getByText("Cita cancelada")).toBeVisible();
  await expect(page.getByText(n, { exact: false })).toHaveCount(0, {
    timeout: 14000,
  });
  await publica.reload();
  await expect(publica.getByText(/enlace es inválido/)).toBeVisible();
  await publica.close();
});
test("Recepción, renovación del enlace y consentimiento en la ficha", async ({
  page,
}) => {
  const n = nombre();
  await panel(page);
  await page.getByText("Nueva cita", { exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox").first().check();
  await dialog.getByText("Ver horarios").click();
  await reservar(page, n);
  const old = await dialog.getByText("Gestionar mi cita").getAttribute("href");
  await dialog.getByText("Finalizar").click();
  const fila = page.locator("article").filter({ hasText: n });
  await fila.getByText("Enlace privado").click();
  await fila.getByText("Generar otro enlace").click();
  await expect(fila.getByText("Gestionar mi cita")).toBeVisible();
  const anterior = await page.context().newPage();
  await anterior.goto(old!);
  await expect(anterior.getByText(/enlace es inválido/)).toBeVisible();
  await anterior.close();
  const fresh = await fila.getByText("Gestionar mi cita").getAttribute("href");
  await page.goto(fresh!);
  await page.getByText("Cancelar cita").click();
  await page.getByText("Sí, cancelar visita").click();
  await expect(page.getByText("Cita cancelada")).toBeVisible();
  await page.goto("/agenda?tab=Clientas");
  await page.getByRole("searchbox").fill(n);
  await page.getByText("Ver ficha", { exact: true }).click();
  await page.getByLabel("Preferencias generales").fill("Mañanas");
  await page.locator("[name=permiso]").check();
  await page.getByLabel("Color y tratamientos").fill("Ejemplo ficticio");
  await page.getByText("Guardar ficha").click();
  await expect(page.getByText("Ficha actualizada.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Color y tratamientos")).toHaveValue(
    "Ejemplo ficticio",
  );
  await page.locator("[name=permiso]").uncheck();
  await page.getByText("Guardar ficha").click();
  await expect(page.getByText(/Sin autorización/)).toBeVisible();
  await page.getByText("Revocar recordatorios").click();
  await expect(page.getByText(/Sin recordatorios/)).toBeVisible();
  for (const width of [360, 1440]) {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 960 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.screenshot({ path: ".local/clientas-" + width + ".png" });
  }
});
