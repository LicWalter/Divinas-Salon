import { beforeAll, afterAll, test, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import { withTenant } from "@/server/db";
if (process.env.DATABASE_URL || process.env.VERCEL) throw Error("Solo local");
const db = postgres({
  host: "127.0.0.1",
  port: 55437,
  username: "salonya_admin",
  database: "postgres",
  password: JSON.parse(readFileSync(".local/secrets.json", "utf8")).admin,
});
const a = randomUUID(),
  b = randomUUID(),
  manager = randomUUID();
beforeAll(async () => {
  await db.begin(async (t) => {
    for (const id of [a, b]) {
      await t`insert into salon.businesses(id,name,slug) values(${id},'Simulación',${"plan-" + id})`;
      await t`insert into salon.members(id,user_id,business_id,display_name,role) values(${id},${id},${id},'Prueba','owner')`;
      await t`insert into salon.subscriptions(business_id,plan_id,status) values(${id},'free','active')`;
    }
    await t`insert into salon.members(user_id,business_id,display_name,role) values(${manager},${a},'Recepción','manager')`;
  });
});
afterAll(async () => {
  try {
    await db.begin(async (t) => {
      for (const table of [
        "audit_log",
        "reminders",
        "appointment_items",
        "appointments",
        "customer_profiles",
        "customer_consents",
        "customers",
        "subscriptions",
        "members",
      ])
        await t`delete from salon.${t(table)} where business_id in (${a},${b})`;
      await t`delete from salon.businesses where id in (${a},${b})`;
    });
  } finally {
    await db.end();
  }
});
const consultar = (
  q: ReturnType<typeof sql>,
  id: string = a,
  user: string = id,
) => withTenant(user, id, (tx) => tx.execute(q));

test("20 y 22 · periodo de Cali, permisos, retiro y anonimización", async () => {
  await db`insert into salon.customers(business_id,id,full_name,phone_e164) values(${a},${a},'Prueba','+573000000000')`;
  for (const [i, status] of [
    "completed",
    "no_show",
    "cancelled",
    "completed",
    "no_show",
  ].entries()) {
    const start = new Date(
      Date.parse("2026-01-02T05:00Z") + (i === 4 ? -1 : i) * 3600000,
    );
    await db`insert into salon.appointments(business_id,customer_id,status,starts_at,ends_at,idempotency_key,token_hash) values(${a},${a},${status},${start},${new Date(+start + 1800000)},gen_random_uuid(),gen_random_uuid()::text)`;
  }
  const report = sql`select salon.report_period(${a},'2026-01-02','2026-01-02') r`;
  expect((await consultar(report, a, manager))[0].r).toBeNull();
  expect((await consultar(report, b))[0].r).toBeNull();
  const before = (await consultar(report))[0].r;
  expect(before).toMatchObject({
    attended: 2,
    missed: 1,
    repeat: 1,
    previous: 1,
    previous_missed: 1,
  });
  await consultar(
    sql`select salon.edit_profile(${a},${a},'test',true,'test','test')`,
  );
  const erase = sql`select salon.anonymize(${a},${a}) ok`;
  expect((await consultar(erase, a, manager))[0].ok).toBe(false);
  expect((await consultar(erase, b))[0].ok).toBe(false);
  await db`update salon.appointments set status='confirmed' where business_id=${a} and status='cancelled'`;
  expect((await consultar(erase))[0].ok).toBe(false);
  await db`update salon.appointments set status='cancelled' where business_id=${a} and status='confirmed'`;
  expect((await consultar(erase))[0].ok).toBe(true);
  expect(
    await consultar(sql`select * from salon.customer_profiles`),
  ).toHaveLength(0);
  expect(
    await consultar(
      sql`select * from salon.customer_consents where revoked_at is null`,
    ),
  ).toHaveLength(0);
  expect(
    (await consultar(sql`select phone_e164 from salon.customers`))[0]
      .phone_e164,
  ).toBeNull();
  expect((await consultar(report))[0].r).toEqual(before);
});
