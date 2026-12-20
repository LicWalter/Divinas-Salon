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
        await tx`delete from salon.working_hours where business_id=${biz.id}`;
        await tx`delete from salon.time_off where business_id=${biz.id}`;
        await tx`delete from salon.member_services where business_id=${biz.id}`;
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
  await expect(dialog.locator('[name="name"]')).toBeFocused();
  await fill("price", "95000");
  await expect(dialog.locator('[name="price"]')).toHaveValue("95000");
  await expect(dialog.locator('[name="name"]')).toHaveValue(
    "Ritual de hidratación",
  );
  await fill("deposit", "");
  await dialog.locator("[name=consult]").check();
  await dialog.locator("[name=removePhoto]").check();
  await dialog.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(row.locator("h4")).toHaveText("Ritual de hidratación");
  await expect(row.locator(".tarifaServicio b")).toHaveText("$95.000");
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
  await page.getByText(/Página del salón · Privada/).click();
  await page.locator("[name=location]").fill("Calle de prueba, Cali");
  await page.locator("[name=intro]").fill("Estudio de prueba");
  await page.locator("[name=published]").check();
  await page.getByRole("button", { name: "Guardar ficha" }).click();
  await expect(page.getByText("Ficha actualizada.")).toBeVisible();
  const ficha = await page.context().newPage();
  await ficha.goto("/" + slug);
  await expect(ficha.locator("h1")).toHaveText("Taller " + run);
  await expect(ficha.locator("body")).not.toContainText("Divinas");
  await ficha.getByRole("searchbox").fill("hidratacion");
  await expect(ficha.locator(".service")).toHaveCount(1);
  await ficha.locator(".service").press("Enter");
  await expect(ficha.locator(".cart")).toContainText("Consultar");
  await ficha.close();
  await logout(page);
  for (const role of ["stylist", "manager"]) {
    await enter(page, "owner", false);
    await page.getByRole("link", { name: "Equipo", exact: true }).click();
    if (role === "manager") {
      const profile = page.locator(".integrante").first();
      await expect(page.getByText("2 de 4 cuentas activas")).toBeVisible();
      await profile.getByRole("button", { name: "Editar" }).click();
      await dialog.getByLabel("Comisión base (%)").fill("37,50");
      await dialog.getByRole("checkbox").check();
      await dialog.getByLabel("Tarifa en COP").fill("100000");
      await dialog.getByLabel("Comisión (%)", { exact: true }).fill("42,25");
      await dialog.getByRole("button", { name: "Guardar cambios" }).click();
      await expect(profile).toContainText("37,5 %");
      await page.reload();
      await profile.getByRole("button", { name: "Editar" }).click();
      await expect(dialog.getByLabel("Tarifa en COP")).toHaveValue("100000");
      await expect(
        dialog.getByLabel("Comisión (%)", { exact: true }),
      ).toHaveValue("42,25");
      await page.keyboard.press("Escape");
      const horario = profile.locator(".jornadas");
      await horario.locator("summary").click();
      await horario.getByRole("button", { name: "Editar Lunes" }).click();
      const add = async () =>
        dialog.getByRole("button", { name: "Añadir turno" }).click();
      await add();
      await dialog.getByRole("button", { name: "Almuerzo" }).click();
      await add();
      for (const [i, value] of [
        "08:00",
        "15:00",
        "12:00",
        "13:00",
        "14:00",
        "19:00",
      ].entries())
        await dialog.locator("input[type=time]").nth(i).fill(value);
      await dialog.getByLabel("Martes").check();
      const guardar = dialog.getByRole("button", { name: "Guardar jornada" });
      await guardar.click();
      await expect(dialog.getByRole("alert")).toContainText("superponerse");
      await dialog.locator("input[type=time]").nth(4).fill("16:00");
      await guardar.click();
      await expect(dialog).toBeHidden();
      await expect(horario.getByText("Almuerzo · 12:00 – 13:00")).toHaveCount(
        2,
      );
      await horario.getByRole("button", { name: "Añadir ausencia" }).click();
      const dia = new Date(Date.now() + 86400000 * 9)
        .toISOString()
        .slice(0, 10);
      await dialog.getByLabel("Primer día").fill(dia);
      await dialog.getByLabel("Último día").fill(dia);
      await dialog.getByRole("button", { name: "Guardar ausencia" }).click();
      await expect(horario.locator(".filaAusencia")).toContainText(
        "Vacaciones",
      );
      await page.reload();
      await horario.locator("summary").click();
      await expect(horario.getByText("16:00 – 19:00")).toHaveCount(2);
      await horario.locator(".filaAusencia").getByText("Eliminar").click();
      await dialog.getByRole("button", { name: "Eliminar ausencia" }).click();
      await expect(horario.getByText(/Sin ausencias/)).toBeVisible();
      await horario.locator("summary").click();
      for (const accion of ["Desactivar", "Reactivar"]) {
        await profile
          .getByRole("button", { name: accion, exact: true })
          .click();
        await dialog.getByRole("button", { name: accion + " cuenta" }).click();
        await expect(dialog).toBeHidden();
        await expect(
          page.getByText(
            (accion === "Desactivar" ? "1" : "2") + " de 4 cuentas activas",
          ),
        ).toBeVisible();
      }
    }
    if (role === "stylist") {
      await page.getByRole("button", { name: "Generar código" }).click();
      await expect(page.locator("article code")).toBeVisible({
        timeout: 10000,
      });
      await page.getByRole("button", { name: "Revocar código" }).click();
      await expect(page.locator("article code")).toHaveCount(0);
    }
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
