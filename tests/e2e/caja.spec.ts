import { test, expect, type Page } from "@playwright/test";
import { randomUUID, createHash, createHmac } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import postgres from "postgres";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (
  process.env.DATABASE_URL ||
  process.env.VERCEL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL
)
  throw Error("Solo local");
const slug = "caja-" + randomUUID().slice(0, 8),
  email = slug + "@example.test";
const db = postgres({
  host: "127.0.0.1",
  port: 55437,
  database: "postgres",
  username: "salonya_admin",
  password: JSON.parse(readFileSync(".local/secrets.json", "utf8")).admin,
});
test.afterAll(async () => {
  try {
    await db.begin(async (t) => {
      const [b] =
        await t`select s.id from salon.businesses s join salon.members m on m.business_id=s.id join auth.users u on u.id=m.user_id where u.email=${email} and s.slug=${slug}`;
      if (b) {
        for (const table of [
          "cash_closures",
          "audit_log",
          "payments",
          "sale_lines",
          "sales",
          "products",
          "appointment_items",
          "appointments",
          "customers",
          "member_services",
          "services",
          "members",
          "subscription_charges",
          "subscriptions",
        ])
          await t`delete from salon.${t(table)} where business_id=${b.id}`;
        await t`delete from salon.businesses where id=${b.id}`;
      }
      await t`delete from auth.users where email=${email}`;
    });
  } finally {
    await db.end();
  }
});
async function capturar(page: Page, label: string) {
  for (const width of [360, 1440]) {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 960 });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    if (await page.locator("dialog[open]").count())
      expect(
        await page
          .locator("dialog[open]")
          .evaluate((d) => d.scrollWidth <= d.clientWidth),
      ).toBe(true);
    await page.screenshot({
      path: ".local/" + label + "-" + width + ".png",
      fullPage: label !== "venta",
    });
  }
}
test("Caja de un salón nuevo, pago mixto, cierre y límites de prueba", async ({
  page,
}) => {
  test.setTimeout(155000);
  await page.goto("/registro");
  await page.locator("[name=email]").fill(email);
  await page.locator("[name=password]").fill(randomUUID());
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await page.locator("[name=person]").fill("Gerencia de prueba");
  await page.locator("[name=title]").fill("Estudio de belleza");
  await page.locator("[name=slug]").fill(slug);
  await page.getByRole("button", { name: "Crear salón" }).click();
  await expect(page.getByText("Agenda del salón")).toBeVisible({
    timeout: 15000,
  });
  await db.begin(async (t) => {
    const [{ id: b }] =
      await t`select id from salon.businesses where slug=${slug}`;
    const [{ id: m }] =
      await t`insert into salon.members(business_id,user_id,display_name,role) values(${b},gen_random_uuid(),'Ana','stylist') returning id`;
    await t`insert into salon.services(business_id,id,name,category,duration_min,price_cop,online_bookable) values(${b},'corte','Corte','Cabello',30,40000,true)`;
    await t`insert into salon.member_services(business_id,member_id,service_id) values(${b},${m},'corte')`;
    const [{ id: c }] =
      await t`insert into salon.customers(business_id,full_name,phone_e164) values(${b},'Clienta de prueba','+573000000000') returning id`;
    const [{ id: a }] =
      await t`insert into salon.appointments(business_id,customer_id,starts_at,ends_at,idempotency_key,token_hash) values(${b},${c},now(),now()+interval '30 minutes',gen_random_uuid(),gen_random_uuid()::text) returning id`;
    await t`insert into salon.appointment_items(business_id,appointment_id,position,service_id,member_id,service_name,during,price_cop,commission_bps_snapshot) values(${b},${a},1,'corte',${m},'Corte',tstzrange(now(),now()+interval '30 minutes'),'40000',4000)`;
  });
  const tab = (name: string) =>
    page.getByRole("link", { name, exact: true }).click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await tab("Caja");
  await button("Nuevo producto");
  const modal = page.getByRole("dialog");
  await modal.getByLabel("Nombre del producto").fill("Mascarilla capilar");
  await modal.getByLabel("Precio unitario").fill("15000");
  await modal.getByLabel("Existencias").fill("5");
  await button("Guardar producto");
  await expect(
    page.getByText("Mascarilla capilar", { exact: true }),
  ).toBeVisible();
  await tab("Agenda");
  await button("Marcar atendida");
  await button("Registrar pago");
  await modal.getByLabel("Cantidad de Mascarilla capilar").fill("2");
  await modal.getByLabel("Medio de pago").selectOption("mixto");
  await modal.getByRole("spinbutton", { name: "Efectivo" }).fill("20000");
  await expect(modal.getByText("Faltan $50.000")).toBeVisible();
  await modal.getByRole("spinbutton", { name: "Nequi" }).fill("50000");
  await capturar(page, "venta");
  await button("Confirmar pago");
  await expect(page.getByText("Pagada", { exact: true })).toBeVisible();
  await tab("Caja");
  await expect(page.getByText(/3 unidades/)).toBeVisible();
  await expect(page.getByText("$16.000", { exact: true })).toHaveCount(2);
  await capturar(page, "caja");
  await button("Cerrar caja");
  await modal.getByLabel(/Efectivo/).fill("20000");
  await modal.getByLabel(/Nequi/).fill("50000");
  await modal.getByRole("checkbox").check();
  await button("Confirmar cierre");
  await expect(page.getByText(/Cerrada a las/)).toBeVisible();
  await page.goto("/agenda");
  await expect(page.getByText(/Horario de hoy disponible/)).toBeVisible();
  await page.context().setOffline(true);
  try {
    await page.reload();
    await expect(page.getByText(/Solo lectura/)).toBeVisible();
    await expect(page.getByText(/Clienta de prueba/)).toHaveCount(0);
  } finally {
    await page.context().setOffline(false);
  }
  await page.goto("/agenda");
  await tab("Reportes");
  await expect(page.getByText("Comisión · $16.000")).toBeVisible();
  await capturar(page, "reportes");
  await tab("Clientas");
  await page.getByRole("link", { name: "Ver ficha" }).click();
  await page.getByText("Privacidad de la ficha").click();
  await page.getByLabel(/Verifiqué la solicitud/).check();
  await button("Anonimizar ficha");
  await expect(page.getByText("Ficha anonimizada.")).toBeVisible();
  await tab("Reportes");
  await expect(page.getByText("Comisión · $16.000")).toBeVisible();
  await tab("Planes");
  await expect(page.getByText("1 de 100", { exact: true })).toBeVisible();
  await capturar(page, "planes");
  await button("Probar 14 días");
  await expect(page.getByText(/Plan Pro · Prueba/)).toBeVisible();
  await expect(page.getByText("1 de 500", { exact: true })).toBeVisible();
  const simular = async (name: string, status = "APPROVED") => {
    await button(name);
    if (status !== "APPROVED")
      await modal.getByLabel("Resultado simulado").selectOption(status);
    await button("Confirmar simulación");
    await expect(modal).toHaveCount(0);
  };
  await simular("Elegir Plus", "PENDING");
  await expect(page.getByText(/Plan Pro · Prueba/)).toBeVisible();
  await simular("Resolver pendiente");
  await expect(page.getByText("Plan Plus", { exact: true })).toBeVisible();
  // Repetir el evento por HTTP con la firma calculada independientemente del adaptador.
  const [intento] =
    await db`select c.* from salon.subscription_charges c join salon.businesses s on s.id=c.business_id where s.slug=${slug}`;
  const key = readFileSync(".local/jobs.key", "utf8");
  const transaction = {
    id: intento.transaction_id,
    amount_in_cents: 8990000,
    currency: "COP",
    status: "APPROVED",
    reference: intento.reference,
  };
  const timestamp = Math.floor(Date.now() / 1000);
  const checksum = createHash("sha256")
    .update(
      transaction.id + "APPROVED8990000" + timestamp + "wompi-local-" + key,
    )
    .digest("hex");
  const data = {
    event: "transaction.updated",
    environment: "test",
    data: { transaction },
    timestamp,
    signature: {
      properties: [
        "transaction.id",
        "transaction.status",
        "transaction.amount_in_cents",
      ],
      checksum,
    },
  };
  const webhook = "/api/webhooks/wompi";
  expect(
    (
      await page.request.post(webhook, {
        data,
        headers: { "X-Event-Checksum": "invalido" },
      })
    ).status(),
  ).toBe(401);
  expect(await (await page.request.post(webhook, { data })).json()).toEqual({
    result: "duplicate",
  });
  expect(
    (
      await page.request.post(webhook, {
        data: {
          ...data,
          data: { transaction: { ...transaction, reference: randomUUID() } },
        },
      })
    ).status(),
  ).toBe(422);
  const body = JSON.stringify({
    job: "subscriptions",
    id: randomUUID(),
    scope: intento.business_id,
    fallo: false,
  });
  const ts = String(Math.floor(Date.now() / 1000));
  const headers = {
    "x-timestamp": ts,
    "x-signature": createHmac("sha256", key)
      .update(ts + "." + body)
      .digest("hex"),
  };
  const job = () =>
    page.request.post("/api/internal/suscripciones", { headers, data: body });
  expect(await (await job()).json()).toEqual({
    aprobados: 0,
    rechazados: 0,
    vencidos: 0,
  });
  expect((await job()).status()).toBe(409);
  await simular("Simular renovación", "DECLINED");
  await expect(page.getByText(/Periodo de gracia hasta/)).toBeVisible();
  await capturar(page, "suscripcion");
  await simular("Simular fin de gracia");
  await expect(page.getByText(/Plan inactivo/)).toBeVisible();
  await simular("Reintentar pago");
  await simular("Cancelar renovación");
  await simular("Reactivar renovación");
  await simular("Cancelar renovación");
  await simular("Simular fin del periodo");
  await expect(page.getByText("Plan Gratis", { exact: true })).toBeVisible();
  await expect(page.getByText("Probar 14 días")).toHaveCount(0);
  await button("Cerrar sesión");
  await page.waitForURL(/login/);
  expect(
    await page.evaluate(() => sessionStorage.getItem("salonya-day")),
  ).toBeNull();
});
