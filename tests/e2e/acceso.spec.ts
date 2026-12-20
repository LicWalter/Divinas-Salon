import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import postgres from "postgres";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (
  process.env.DATABASE_URL ||
  process.env.VERCEL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL
)
  throw Error("Pruebas de identidad exclusivamente locales");
const run = randomUUID().slice(0, 12);
const slug = "taller-" + run;
const secret = randomUUID();
const email = (key: string) => "e2e-" + run + "-" + key + "@example.test";
const emails = ["owner", "stylist", "manager"].map(email);
async function enter(page: Page, key: string, register = true) {
  await page.goto(register ? "/registro" : "/login");
  await page.locator("input[name=email]").fill(email(key));
  await page.locator("input[name=password]").fill(secret);
  await page
    .getByRole("button", {
      name: register ? "Crear cuenta" : "Entrar",
      exact: true,
    })
    .click();
  await expect(page).toHaveURL(
    new RegExp(register ? "/onboarding$" : "/agenda$"),
    { timeout: 12000 },
  );
}
async function logout(page: Page) {
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/login\?salida=1/);
  await page.goto("/agenda");
  await expect(page).toHaveURL(/\/login$/);
}
test.afterAll(async () => {
  const db = postgres({
    host: "127.0.0.1",
    port: 55437,
    username: "salonya_admin",
    database: "postgres",
    password: JSON.parse(readFileSync(".local/secrets.json", "utf8")).admin,
  });
  try {
    await db.begin(async (tx) => {
      const users =
        await tx`select id from auth.users where email in ${tx(emails)}`;
      if (!users.length) return;
      const ids = users.map((r) => r.id);
      const [biz] =
        await tx`select b.id from salon.businesses b join salon.members m on b.id=m.business_id where b.slug=${slug} and m.role='owner' and m.user_id in ${tx(ids)}`;
      if (biz) {
        await tx`delete from salon.services where business_id=${biz.id}`;
        await tx`delete from salon.access_codes where business_id=${biz.id}`;
        await tx`delete from salon.subscriptions where business_id=${biz.id}`;
        await tx`delete from salon.members where business_id=${biz.id} and user_id in ${tx(ids)}`;
        await tx`delete from salon.businesses where id=${biz.id}`;
      }
      await tx`delete from auth.users where id in ${tx(ids)}`;
    });
  } finally {
    await db.end();
  }
});
test("Registro, sesión, invitaciones y rutas por rol", async ({ page }) => {
  test.setTimeout(160000);
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
    await page.goto("/agenda");
    await expect(page).toHaveURL(/\/login$/);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: ".local/login-" + width + ".png",
      caret: "initial",
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
  await enter(page, "owner");
  await page.locator("input[name=person]").fill("Persona de prueba");
  await page.locator("input[name=title]").fill("Taller " + run);
  await expect(page.locator("input[name=slug]")).toHaveValue(slug);
  await page.getByRole("button", { name: "Crear salón" }).click();
  await expect(
    page.getByRole("heading", { name: "Taller " + run }),
  ).toBeVisible({ timeout: 12000 });
  await page.reload();
  await expect(page.getByText(/Persona de prueba · Propiedad/)).toBeVisible();
  await page.getByRole("link", { name: "Servicios", exact: true }).click();
  await expect(page.getByText("Crea tu primer servicio")).toBeVisible();
  await page.getByRole("button", { name: "Nuevo servicio" }).click();
  const dialog = page.getByRole("dialog");
  const fill = (field: string, value: string) =>
    dialog.locator('[name="' + field + '"]').fill(value);
  await fill("name", "Ritual de hidratación");
  await fill("category", "Bienestar");
  await fill("description", "Masaje y tratamiento capilar");
  await fill("price", "80000");
  await fill("duration", "75");
  await fill("deposit", "90000");
  await dialog.getByRole("button", { name: "Crear servicio" }).click();
  await expect(dialog.getByRole("alert")).toContainText("superar");
  await fill("deposit", "20000");
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "prueba.png",
    mimeType: "image/png",
    buffer: await page.locator(".tabs").screenshot(),
  });
  await dialog.getByRole("button", { name: "Crear servicio" }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  const row = page.locator(".filaServicio").first();
  await expect(row).toContainText("$80.000");
  await expect(row.locator("img")).toHaveAttribute("src", /^data:image\/webp/);
  await page.getByRole("button", { name: "Vista previa" }).click();
  await expect(dialog).toContainText("Masaje y tratamiento capilar");
  await expect(dialog).toContainText("$20.000");
  await page.keyboard.press("Escape");
  await row.getByRole("button", { name: /Editar/ }).click();
  await fill("price", "95000");
  await fill("deposit", "");
  await dialog.locator("[name=consult]").check();
  await dialog.locator("[name=removePhoto]").check();
  await dialog.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(row).toContainText("$95.000");
  await expect(row.locator("img")).toHaveCount(0);
  await row.getByRole("button", { name: /Desactivar/ }).click();
  await expect(row).toContainText("Inactivo");
  await page.getByRole("button", { name: "Vista previa" }).click();
  await expect(dialog).toContainText("No hay servicios activos");
  await page.keyboard.press("Escape");
  await row.getByRole("button", { name: /Reactivar/ }).click();
  await expect(row).toContainText("Consulta previa");
  await page.getByRole("searchbox").fill("otro");
  await expect(row).toHaveCount(0);
  await page.getByRole("searchbox").clear();
  await expect(row).toBeVisible();
  await logout(page);
  for (const role of ["stylist", "manager"]) {
    await enter(page, "owner", false);
    await page.getByRole("link", { name: "Equipo", exact: true }).click();
    await page.locator("select[name=role]").selectOption(role);
    await page.getByRole("button", { name: "Generar código" }).click();
    const code = await page
      .locator("article code")
      .innerText({ timeout: 6000 });
    await logout(page);
    await enter(page, role);
    await page.getByText("Tengo un código de equipo").click();
    await page.locator("input[name=person]").fill("Integrante " + role);
    await page.locator("input[name=code]").fill(code);
    await page.getByRole("button", { name: "Unirme al salón" }).click();
    await expect(page).toHaveURL(/\/agenda$/);
    await page.goto("/agenda?tab=Servicios");
    await expect(page).toHaveURL(/\/agenda$/);
    await page.goto("/agenda?tab=Equipo");
    await expect(page).toHaveURL(/\/agenda$/);
    await expect(page.getByRole("link", { name: "Equipo" })).toHaveCount(0);
    if (role === "stylist") {
      await expect(page.getByText("Mi agenda", { exact: true })).toBeVisible();
      await page.goto("/agenda?tab=Caja");
      await expect(page).toHaveURL(/\/agenda$/);
      await page.getByRole("link", { name: "Comisiones" }).click();
      await expect(page.getByText("Mis comisiones")).toBeVisible();
    } else {
      await page.getByRole("link", { name: "Caja" }).click();
      await expect(page.getByText(/Caja de hoy/)).toBeVisible();
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(360);
    await logout(page);
  }
});
