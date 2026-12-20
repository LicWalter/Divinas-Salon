import { test, expect } from "@playwright/test";
import { existsSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
for (const width of [1440, 360])
  test("Ficha y servicios " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 960 });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator(".service")).toHaveCount(13);
    await page.screenshot({
      path: ".local/ficha-" + width + ".png",
      caret: "initial",
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.getByRole("button", { name: "Foto siguiente" }).click();
    await expect(page.locator(".stage img")).toHaveAttribute(
      "alt",
      "Tratamiento de pestañas",
    );
    await page.getByRole("searchbox").fill("unas");
    await expect(page.locator(".service")).toHaveCount(1);
    await page.getByRole("searchbox").fill("peinado");
    await page.locator(".service").click();
    await page.getByText("Consultar", { exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText("Peinado");
    await expect(page.locator("dialog input")).toHaveCount(0);
    if (process.env.WHATSAPP_NUMBER) {
      const link = new URL(
        (await page.locator("dialog a").getAttribute("href"))!,
      );
      expect(
        link.hostname === "wa.me" &&
          link.pathname === "/" + process.env.WHATSAPP_NUMBER,
      ).toBe(true);
      expect(link.searchParams.get("text")).toContain("Peinado");
    }
  });
test("Reserva y cancelación", async ({ page }) => {
  await page.goto("/divinas-salon");
  await page.locator(".service").first().click();
  await page.locator(".service").nth(1).click();
  await page.locator(".cart .primary").click();
  await expect(page.locator("dialog select")).toHaveCount(2);
  await page.locator("dialog select").first().selectOption({ label: "Laura" });
  await page.locator("dialog select").last().selectOption({ label: "Diana" });
  await page.locator(".slots button").first().click({ timeout: 10000 });
  await page.locator("dialog .primary").click();
  await expect(page.getByRole("dialog")).toContainText("Laura · $40.000");
  await expect(page.getByRole("dialog")).toContainText("Diana · $100.000");
  await page.getByRole("checkbox", { name: /Acepto guardar/ }).check();
  await page.getByText("Confirmar cita de prueba").click();
  await expect(page.getByText("Cita de prueba creada")).toBeVisible();
  await page.getByText("Cancelar cita", { exact: true }).click();
  await expect(page.getByText("Cita cancelada", { exact: true })).toBeVisible();
});
test("Panel, jornada y caja a 360 px", async ({ page }) => {
  await page.goto("/agenda");
  await page.getByRole("button", { name: "Explorar demo de Divinas" }).click();
  await expect(page.getByText("Agenda del salón")).toBeVisible();
  for (const tab of ["Clientas", "Servicios", "Equipo", "Caja"]) {
    await page.getByRole("link", { name: tab, exact: true }).click();
    await expect(page).toHaveURL(new RegExp("tab=" + tab));
    if (tab === "Servicios") {
      for (const width of [1440, 360]) {
        await page.setViewportSize({
          width,
          height: width === 360 ? 800 : 940,
        });
        await expect(page.locator(".filaServicio")).toHaveCount(13);
        await page.screenshot({
          path: ".local/servicios-" + width + ".png",
          caret: "initial",
        });
        await page.getByRole("button", { name: "Nuevo servicio" }).click();
        const editor = page.getByRole("dialog");
        await expect(editor).toBeVisible();
        expect(
          await editor.evaluate((d) => d.scrollWidth <= d.clientWidth),
        ).toBe(true);
        await page.screenshot({
          path: ".local/editor-" + width + ".png",
          caret: "initial",
        });
        await page.keyboard.press("Escape");
      }
    }
    if (tab === "Equipo") {
      for (const width of [1440, 360]) {
        await page.setViewportSize({
          width,
          height: width === 360 ? 800 : 940,
        });
        await expect(page.getByText("4 de 4 cuentas activas")).toBeVisible();
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
          path: ".local/equipo-" + width + ".png",
          caret: "initial",
        });
        await page
          .locator(".integrante")
          .first()
          .getByRole("button", { name: "Editar" })
          .click();
        const modal = page.getByRole("dialog");
        await expect(modal).toBeVisible();
        expect(
          await modal.evaluate((d) => d.scrollWidth <= d.clientWidth),
        ).toBe(true);
        await page.screenshot({
          path: ".local/tarifas-" + width + ".png",
          caret: "initial",
        });
        await page.keyboard.press("Escape");
        const horario = page.locator(".jornadas").first();
        await horario.locator("summary").click();
        await horario
          .locator("summary")
          .evaluate((el) =>
            el.scrollIntoView({ behavior: "instant", block: "start" }),
          );
        await page.screenshot({
          path: ".local/jornadas-" + width + ".png",
          caret: "initial",
        });
        await horario.getByRole("button", { name: "Editar Lunes" }).click();
        await modal
          .getByRole("button", { name: "Almuerzo", exact: true })
          .click();
        await modal.locator(".pausaTrabajo input").first().fill("12:00");
        await modal.locator(".pausaTrabajo input").last().fill("13:00");
        await expect(modal.getByText("Guardar jornada")).toBeVisible();
        expect(
          await modal.evaluate((d) => d.scrollWidth <= d.clientWidth),
        ).toBe(true);
        await page.screenshot({
          path: ".local/turnos-" + width + ".png",
          caret: "initial",
        });
        await page.keyboard.press("Escape");
        await horario.getByRole("button", { name: "Añadir ausencia" }).click();
        await expect(modal.getByLabel("Último día")).toBeVisible();
        await page.screenshot({
          path: ".local/vacaciones-" + width + ".png",
          caret: "initial",
        });
        await page.keyboard.press("Escape");
        await horario.locator("summary").click();
      }
    }
    if (tab === "Caja")
      await expect(page.getByText("Comisiones", { exact: true })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      tab,
    ).toBe(360);
  }
});

test("La API rechaza precios enviados por el navegador", async ({
  request,
}) => {
  const original = {
    name: "Prueba",
    phone: "3000000000",
    time: new Date().toISOString(),
    items: [{ id: "gel", member: null }],
    key: crypto.randomUUID(),
    token: crypto.randomUUID(),
    consent: true,
  };
  for (const data of [
    { ...original, price: 1 },
    { ...original, items: [{ ...original.items[0], price_cop: 1 }] },
  ]) {
    const response = await request.post("/api/reservas", {
      headers: { origin: "http://127.0.0.1:3017" },
      data,
    });
    expect(response.status()).toBe(400);
  }
});
