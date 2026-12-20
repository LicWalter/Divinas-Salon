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
const day = avanzar(fecha(), 9);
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
    await t`insert into salon.subscriptions(business_id,plan_id,status) values(${b},'free','active')`;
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

const estado = async () =>
  (await panel(sql`select * from salon.entitlements(${b},${day})`))[0];
const plan = async (code: string, u: string = owner) =>
  withTenant(u, b, async (tx) => {
    await tx.execute(sql`select set_config('app.simulation','on',true)`);
    return (
      await tx.execute(sql`select salon.simulate_plan(${b},${code}) ok`)
    )[0].ok;
  });
const rejected = "00000000-0000-0000-0000-000000000000";
test("18 · último cupo mensual, idempotencia, cambio de mes y cancelación", async () => {
  await db.begin(async (t) => {
    const [c] =
      await t`insert into salon.customers(business_id,full_name,phone_e164) values(${b},'Ensayo','+573000000000') returning id`;
    await t`insert into salon.appointments(business_id,customer_id,status,starts_at,ends_at,idempotency_key,token_hash) select ${b},${c.id},'completed',${at("09:00")}::timestamptz,${at("10:00")}::timestamptz,gen_random_uuid(),gen_random_uuid()::text from generate_series(1,99)`;
  });
  expect(await estado()).toMatchObject({
    plan_id: "free",
    max_members: 4,
    max_appointments_month: 100,
    used: 99,
  });
  const request = [
    { t: "10:00", id: randomUUID(), hash: token() },
    { t: "12:00", id: randomUUID(), hash: token() },
  ];
  const ids = await Promise.all(request.map((v) => book(v.t, v.id, v.hash)));
  expect(ids.filter((v) => v === rejected)).toHaveLength(1);
  const i = ids.findIndex((v) => v !== rejected),
    winner = request[i];
  expect(await book(winner.t, winner.id, winner.hash)).toBe(ids[i]);
  expect(await book("14:00")).toBe(rejected);
  expect(
    await panel(
      sql`select salon.book(${slug},${items},${at("14:00")},'Ensayo','+573000000000',true,${randomUUID()},${token()},${b}) id`,
      manager,
    ),
  ).toEqual([{ id: rejected }]);
  expect(
    await pub(sql`select * from salon.slot_options(${slug},${items},${day})`),
  ).toHaveLength(0);
  const next = avanzar(day.slice(0, 8) + "01", 32);
  expect(
    (await panel(sql`select used from salon.entitlements(${b},${next})`))[0]
      .used,
  ).toBe(0);
  const otro = token(),
    time = next + "T09:00:00-05:00";
  const [other] = await pub(
    sql`select salon.book(${slug},${items},${time},'Ensayo','+573000000000',true,${randomUUID()},${otro},${b}) id`,
  );
  expect(other.id).not.toBe(rejected);
  expect(
    await pub(sql`select salon.manage(${slug},${otro},${at("15:00")}) ok`),
  ).toEqual([{ ok: false }]);
  expect(await pub(sql`select salon.manage(${slug},${otro},null) ok`)).toEqual([
    { ok: true },
  ]);
  expect(
    await pub(
      sql`select salon.manage(${slug},${winner.hash},${at("14:00")}) ok`,
    ),
  ).toEqual([{ ok: true }]);
  expect(
    await pub(sql`select salon.manage(${slug},${winner.hash},null) ok`),
  ).toEqual([{ ok: true }]);
  expect((await estado()).used).toBe(99);
});
test("18 · solo propiedad, prueba única, vencimiento, gracia y Plus", async () => {
  expect(await plan("plus", manager)).toBe(false);
  expect(await panel(sql`select salon.simulate_plan(${b},'pro') ok`)).toEqual([
    { ok: false },
  ]);
  expect(await plan("trial")).toBe(true);
  expect(await estado()).toMatchObject({
    plan_id: "pro",
    max_members: 10,
    max_appointments_month: 500,
    status: "trialing",
  });
  await db`update salon.subscriptions set trial_ends_at=now()-interval '1 hour' where business_id=${b}`;
  expect(await estado()).toMatchObject({
    plan_id: "free",
    max_members: 4,
    used: 99,
  });
  expect(await plan("trial")).toBe(false);
  expect(await plan("plus")).toBe(false);
  await db`update salon.subscriptions set status='active',plan_id='plus' where business_id=${b}`;
  expect(await estado()).toMatchObject({
    plan_id: "plus",
    max_members: null,
    max_appointments_month: null,
  });
  await db`update salon.subscriptions set status='grace',grace_ends_at=now()-interval '1 minute' where business_id=${b}`;
  expect(await estado()).toMatchObject({ enabled: false });
  expect(await book("14:00")).toBe(rejected);
  expect(await plan("free")).toBe(false);
});
