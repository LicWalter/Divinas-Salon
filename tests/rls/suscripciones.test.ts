import { beforeAll, afterAll, test, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import { withWorker, withTenant, withPublic } from "@/server/db";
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
        "subscription_charges",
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
type Orden = {
  result: string;
  reference: string;
  transaction: string;
  amount: number;
};
const consultar = (
  q: ReturnType<typeof sql>,
  id: string = a,
  user: string = id,
) => withTenant(user, id, (tx) => tx.execute(q));
const estado = async (id: string = a) =>
  (
    await consultar(
      sql`select s.*,r.plan_id effective,r.enabled from salon.subscriptions s, salon.entitlements(${id},current_date) r`,
      id,
    )
  )[0];
const iniciar = async (
  op: string,
  rev: number,
  id: string = a,
  user: string = id,
) =>
  withTenant(user, id, async (tx) => {
    await tx.execute(sql`select set_config('app.simulation','on',true)`);
    return (
      await tx.execute<{ data: Orden }>(
        sql`select salon.subscription_action(${id},${op},${rev}) data`,
      )
    )[0].data;
  });
const evento = (o: Orden, status = "APPROVED") =>
  withWorker(
    async (tx) =>
      (
        await tx.execute(
          sql`select salon.apply_subscription_event(${o.reference},${o.transaction},${o.amount * 100},'COP',${status}) result`,
        )
      )[0].result,
  );
const tick = (id: string) =>
  withWorker((tx) =>
    tx.execute<{ data: Orden }>(
      sql`select salon.next_subscription(${id}) data`,
    ),
  );
test("19 · propietario, aislamiento, una sola orden y confirmación vinculada", async () => {
  expect((await iniciar("pro", 0, a, manager)).result).toBe("denied");
  expect((await iniciar("pro", 0, b, a)).result).toBe("denied");
  expect(
    await consultar(sql`select salon.simulate_plan(${a},'pro') ok`),
  ).toEqual([{ ok: false }]);
  const jobs = await Promise.all([iniciar("pro", 0), iniciar("plus", 0)]);
  expect(jobs.filter((j) => j.result === "pending")).toHaveLength(1);
  const job = jobs.find((j) => j.result === "pending")!;
  expect((await estado()).effective).toBe("free");
  expect(
    await consultar(sql`select * from salon.subscription_charges`, b),
  ).toHaveLength(0);
  expect(
    await consultar(sql`select * from salon.subscription_charges`, a, manager),
  ).toHaveLength(0);
  await expect(
    withPublic((tx) =>
      tx.execute(sql`select * from salon.subscription_charges`),
    ),
  ).rejects.toThrow();
  await expect(
    consultar(
      sql`select salon.apply_subscription_event(${job.reference},${job.transaction},${job.amount * 100},'COP','APPROVED')`,
    ),
  ).rejects.toThrow();
  expect(await evento({ ...job, amount: job.amount + 1 })).toBe("invalid");
  expect(await evento({ ...job, transaction: "otro" })).toBe("invalid");
  expect((await Promise.all([evento(job), evento(job)])).sort()).toEqual([
    "applied",
    "duplicate",
  ]);
  expect(await evento(job, "DECLINED")).toBe("ignored");
  expect((await estado()).effective).not.toBe("free");
  expect(await consultar(sql`select * from salon.sales`)).toHaveLength(0);
});
test("19 · fallo inicial, renovación automática concurrente, mora, recuperación y cancelación", async () => {
  const action = async (op: string) =>
    iniciar(op, Number((await estado(b)).billing_revision), b);
  const first = await action("pro");
  expect(first.amount).toBe(49900);
  expect((await iniciar("plus", 0, b)).result).toBe("stale");
  expect(await evento(first, "DECLINED")).toBe("applied");
  expect((await estado(b)).effective).toBe("free");
  expect(await evento(await action("pro"))).toBe("applied");
  expect((await estado(b)).effective).toBe("pro");
  expect(await evento(await action("plus"), "ERROR")).toBe("applied");
  expect((await estado(b)).effective).toBe("pro");
  await db`update salon.subscriptions set current_period_end=now()-interval '1 hour',billing_anchor=now()-interval '1 month 1 hour' where business_id=${b}`;
  const runs = (await Promise.all([tick(b), tick(b)]))
    .flat()
    .map((x) => x.data);
  expect(runs.filter((j) => j.result === "pending")).toHaveLength(1);
  const order = runs.find((j) => j.result === "pending")!;
  expect(await evento(order, "DECLINED")).toBe("applied");
  expect(await estado(b)).toMatchObject({ status: "grace", enabled: true });
  const grace = String((await estado(b)).grace_ends_at);
  const retry = Date.parse(String((await estado(b)).next_retry_at));
  expect(Date.parse(grace) - retry).toBe(48 * 3600000);
  expect((await tick(b))[0].data.result).toBe("idle");
  await db`update salon.subscriptions set next_retry_at=now()-interval '1 second' where business_id=${b}`;
  const automatico = (await tick(b))[0].data;
  expect(automatico.result).toBe("pending");
  expect(await evento(automatico, "DECLINED")).toBe("applied");
  await evento(await action("retry"), "ERROR");
  expect(String((await estado(b)).grace_ends_at)).toBe(grace);
  expect((await action("expire")).result).toBe("ok");
  expect(await estado(b)).toMatchObject({ status: "past_due", enabled: false });
  await evento(await action("retry"));
  expect(await estado(b)).toMatchObject({
    enabled: true,
    status: "active",
    grace_ends_at: null,
  });
  const period = String((await estado(b)).current_period_end);
  const renewal = await action("renew");
  await evento(renewal);
  const end = String((await estado(b)).current_period_end);
  expect(Date.parse(end)).toBeGreaterThan(Date.parse(period));
  expect(await evento(renewal)).toBe("duplicate");
  expect(String((await estado(b)).current_period_end)).toBe(end);
  expect((await action("cancel")).result).toBe("ok");
  expect((await estado(b)).effective).toBe("pro");
  expect((await action("renew")).result).toBe("invalid");
  expect((await action("resume")).result).toBe("ok");
  await action("cancel");
  await action("expire");
  expect((await estado(b)).effective).toBe("free");
  expect((await tick(b))[0].data.result).toBe("idle");
});
test("19 · una orden anulada no revive por una aprobación tardía", async () => {
  const order = await iniciar(
    "plus",
    Number((await estado(b)).billing_revision),
    b,
  );
  expect(await evento(order, "VOIDED")).toBe("applied");
  expect(await evento(order)).toBe("ignored");
  expect((await estado(b)).effective).toBe("free");
});
