import { beforeAll, afterAll, test, expect } from "vitest";
import { randomUUID, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import { withPublic, withTenant } from "@/server/db";
import { avanzar, fecha } from "@/lib/fechas";
if (process.env.DATABASE_URL || process.env.VERCEL) throw Error("Solo local");
const db = postgres({
  host: "127.0.0.1",
  port: 55437,
  username: "salonya_admin",
  database: "postgres",
  password: JSON.parse(readFileSync(".local/secrets.json", "utf8")).admin,
});
const b = randomUUID(),
  owner = randomUUID(),
  p = randomUUID(),
  q = randomUUID(),
  manager = randomUUID(),
  slug = "visita-" + b;
const day = avanzar(fecha(), 5);
const at = (t: string) => day + "T" + t + ":00-05:00";
const cut = { id: "corte", member: null },
  gel = { id: "gel", member: null };
const items = JSON.stringify([cut, gel]);
const token = () => randomBytes(32).toString("hex");
const pub = async (query: ReturnType<typeof sql>) =>
  withPublic((tx) => tx.execute(query));
const panel = async (query: ReturnType<typeof sql>, u: string = owner) =>
  withTenant(u, b, (tx) => tx.execute(query));
beforeAll(async () => {
  await db.begin(async (t) => {
    await t`insert into salon.businesses(id,name,slug,catalog_published) values(${b},'Salón Uno',${slug},true)`;
    await t`insert into salon.subscriptions values(${b},'free','active')`;
    await t`insert into salon.members(business_id,id,user_id,display_name,role) values(${b},${owner},${owner},'Dueña','owner'),(${b},${p},${p},'Ana','stylist'),(${b},${q},${q},'Luz','stylist'),(${b},${manager},${manager},'Recepción','manager')`;
    await t`insert into salon.services(business_id,id,name,category,duration_min,price_cop,online_bookable) values(${b},'gel','Gel','Uñas',45,50001,true),(${b},'corte','Corte','Cabello',30,30000,true)`;
    await t`update salon.members set commission_default_bps=5000 where business_id=${b}`;
    await t`insert into salon.member_services(business_id,member_id,service_id) values(${b},${p},'corte'),(${b},${q},'gel')`;
    await t`insert into salon.working_hours(business_id,member_id,weekday,start_time,end_time) select ${b},${p},d,'09:00','17:00' from generate_series(0,6) d`;
    await t`insert into salon.working_hours(business_id,member_id,weekday,start_time,end_time) select ${b},${q},d,'09:30','17:00' from generate_series(0,6) d`;
  });
});
afterAll(async () => {
  await db.begin(async (t) => {
    for (const table of [
      "cash_closures",
      "audit_log",
      "payments",
      "sale_lines",
      "sales",
      "products",
      "subscriptions",
      "reminders",
      "appointment_items",
      "appointments",
      "customer_consents",
      "customer_profiles",
      "customers",
      "time_off",
      "working_hours",
      "member_services",
      "services",
      "members",
    ])
      await t`delete from salon.${t(table)} where business_id=${b}`;
    await t`delete from salon.rate_limits where key_hash=${b}`;
    await t`delete from salon.businesses where id=${b}`;
  });
  await db.end();
});

const book = async (
  time: string,
  code: string = randomUUID(),
  hash = token(),
) =>
  String(
    (
      await pub(
        sql`select salon.book(${slug},${items},${at(time)},'Ensayo','+573000000000',true,${code},${hash},${b}) id`,
      )
    )[0].id,
  );
const completar = (id: string) =>
  panel(sql`select salon.close_visit(${b},${id},'completed') ok`, manager);
const producto = (
  id: string | null,
  name: string,
  price: number,
  stock: number,
  rev: number,
  u: string = owner,
) =>
  panel(
    sql`select salon.save_product(${b},${id},${name},${price},${stock},true,${rev}) ok`,
    u,
  );
const venta = async (
  id: string,
  cart: object,
  pay: object,
  u: string = manager,
) =>
  (
    await panel(
      sql`select salon.checkout(${b},${id},${JSON.stringify(cart)},${JSON.stringify(pay)}) result`,
      u,
    )
  )[0].result;
test("16 · productos, pago mixto, concurrencia y existencias atómicas", async () => {
  expect(await producto(null, "Crema", 9000, 2, 0, manager)).toEqual([
    { ok: false },
  ]);
  expect(await producto(null, "Crema", 9000, 2, 0)).toEqual([{ ok: true }]);
  expect(await producto(null, "Gel", 5000, 3, 0)).toEqual([{ ok: true }]);
  const leer = () =>
    panel(sql`select id,stock,revision from salon.products order by name`);
  const [a, c] = await leer();
  const cart = [
    { id: a.id, qty: 2, revision: 1 },
    { id: c.id, qty: 1, revision: 1 },
  ];
  const pay = { cash: 100000, nequi: 3001 };
  const x = await book("09:00"),
    y = await book("11:00");
  expect(await venta(x, cart, pay)).toBe("invalid");
  await completar(x);
  await completar(y);
  expect(await venta(x, cart, pay, p)).toBe("denied");
  expect(await venta(x, cart, { cash: 103000 })).toBe("amount");
  expect(
    await venta(x, [...cart, { id: randomUUID(), qty: 1, revision: 1 }], pay),
  ).toBe("stock");
  expect(await venta(x, [cart[0], cart[0]], pay)).toBe("invalid");
  expect((await leer()).map((r) => r.stock)).toEqual([2, 3]);
  expect(
    (
      await Promise.all([
        venta(x, cart, pay),
        venta(x, cart, pay),
        venta(y, cart, pay),
      ])
    ).filter((v) => v === "ok"),
  ).toHaveLength(1);
  expect((await leer()).map((r) => r.stock)).toEqual([0, 2]);
  expect(await producto(String(a.id), "Nombre nuevo", 10000, 8, 1)).toEqual([
    { ok: false },
  ]);
  expect(await producto(String(a.id), "Nombre nuevo", 10000, 8, 2)).toEqual([
    { ok: true },
  ]);
  expect(
    await panel(sql`select amount_cop from salon.payments order by method`),
  ).toEqual([{ amount_cop: 100000 }, { amount_cop: 3001 }]);
  expect(
    await panel(
      sql`select label from salon.sale_lines where product_id=${a.id}`,
    ),
  ).toEqual([{ label: "Crema" }]);
  expect(await panel(sql`select * from salon.products`, p)).toHaveLength(0);
});
test("17 · cierre de Cali por medio, redondeo por línea, suma inmutable y permisos", async () => {
  const day = fecha();
  const ver = () => panel(sql`select salon.cash_summary(${b},${day}) data`);
  const close = (c: number, user: string = owner) =>
    panel(
      sql`select salon.close_day(${b},${day},${JSON.stringify({ cash: c, nequi: 3001, card: 0, transfer: 0 })}) ok`,
      user,
    );
  const [before] = await ver();
  expect(before.data).toMatchObject({
    total: 103001,
    sales: 1,
    commission: 40001,
    products: 23000,
    methods: { cash: 100000, nequi: 3001 },
  });
  expect(await close(90000)).toEqual([{ ok: false }]);
  expect(await close(100000, p)).toEqual([{ ok: false }]);
  const results = (
    await Promise.all([close(100000), close(100000, manager)])
  ).flat();
  expect(results.filter((r) => r.ok)).toHaveLength(1);
  const [{ id }] = await panel(
    sql`select id from salon.appointments a where not exists(select from salon.sales s where s.appointment_id=a.id)`,
  );
  expect(await venta(String(id), [], { card: 80001 })).toBe("closed");
  expect(
    await panel(sql`select salon.close_visit(${b},${id},'cash') ok`),
  ).toEqual([{ ok: false }]);
  const ajeno = "10000000-0000-4000-8000-000000000001";
  expect(
    await panel(sql`select salon.cash_summary(${ajeno},${day}) data`),
  ).toEqual([{ data: null }]);
  expect(
    await panel(
      sql`select salon.checkout(${ajeno},${id},'[]','{"cash":80001}') result`,
    ),
  ).toEqual([{ result: "denied" }]);
  expect(
    await panel(
      sql`select salon.save_member(${b},${q},1,'Renombrada',7500,'[{"id":"gel","price":69000,"commission":7000}]') result`,
    ),
  ).toEqual([{ result: "ok" }]);
  expect((await ver())[0].data).toEqual(before.data);
  expect(await panel(sql`select * from salon.cash_closures`, p)).toHaveLength(
    0,
  );
  expect(
    await panel(sql`select salon.cash_summary(${b},${day}) data`, p),
  ).toEqual([{ data: null }]);
});
