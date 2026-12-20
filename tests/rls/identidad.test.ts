import { test, expect, afterAll } from "vitest";
import { randomUUID, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import { withTenant, withPublic } from "@/server/db";
if (process.env.DATABASE_URL || process.env.VERCEL) throw Error("Solo local");
const admin = postgres({
  host: "127.0.0.1",
  port: 55437,
  database: "postgres",
  username: "salonya_admin",
  password: JSON.parse(readFileSync(".local/secrets.json", "utf8")).admin,
});
const a = randomUUID(),
  b = randomUUID(),
  staff = randomUUID(),
  manager = randomUUID();
const slug = "salon-" + randomUUID().slice(0, 12);
const alta = (user: string, s: string) =>
  withTenant(
    user,
    null,
    async (tx) =>
      (
        await tx.execute<{ id: string | null }>(
          sql`select salon.register_business('Mi salón',${s},'Walter') id`,
        )
      )[0].id,
  );
const member = (user: string) =>
  withTenant(user, null, (tx) =>
    tx.execute(sql`select * from salon.my_memberships()`),
  );
afterAll(async () => {
  await admin.begin(async (t) => {
    for (const {
      id,
    } of await t`select id from salon.businesses where slug in (${slug},${slug + "-b"},${slug + "-c"})`) {
      for (const table of [
        "services",
        "access_codes",
        "subscriptions",
        "members",
        "businesses",
      ]) {
        const field = table === "businesses" ? "id" : "business_id";
        await t`delete from salon.${t(table)} where ${t(field)}=${id}`;
      }
    }
  });
  await admin.end();
});
test("Alta atómica, slug reservado, duplicados, dos cuentas y aislamiento", async () => {
  expect(await member(a)).toHaveLength(0);
  expect(await alta(a, "agenda")).toBeNull();
  expect(await alta(a, "divinas-salon")).toBeNull();
  const [one, two] = await Promise.all([alta(a, slug), alta(a, slug + "-b")]);
  expect([one, two].filter(Boolean)).toHaveLength(1);
  const id = (one ?? two)!;
  expect(await member(a)).toMatchObject([{ business_id: id, role: "owner" }]);
  expect(await alta(b, one ? slug : slug + "-b")).toBeNull();
  expect(await member(b)).toHaveLength(0);
  const other = await alta(b, slug + "-c");
  expect(other).toBeTruthy();
  expect(
    await withTenant(b, id, (tx) =>
      tx.execute(sql`select id from salon.businesses`),
    ),
  ).toHaveLength(0);
  expect(
    await withTenant(a, id, (tx) =>
      tx.execute(sql`select plan_id from salon.subscriptions`),
    ),
  ).toMatchObject([{ plan_id: "free" }]);
});
test("Código de un solo uso, rol fijo, sin autoascenso, revocación efectiva", async () => {
  const [{ business_id }] = await member(a);
  const id = String(business_id);
  const code = () => randomBytes(32).toString("hex");
  const invite = (u: string, role: string, hash: string) =>
    withTenant(
      u,
      id,
      async (tx) =>
        (await tx.execute(sql`select salon.issue_code(${role},${hash}) ok`))[0]
          .ok,
    );
  const join = (u: string, hash: string) =>
    withTenant(
      u,
      null,
      async (tx) =>
        (
          await tx.execute(
            sql`select salon.join_business(${hash},'Miembro') ok`,
          )
        )[0].ok,
    );
  expect(await invite(a, "owner", code())).toBe(false);
  const first = code(),
    second = code();
  expect(await invite(a, "stylist", first)).toBe(true);
  expect(await join(staff, first)).toBe(true);
  expect(await join(manager, first)).toBe(false);
  expect(await invite(staff, "manager", code())).toBe(false);
  expect(await invite(a, "manager", second)).toBe(true);
  expect(await join(manager, second)).toBe(true);
  expect(await member(staff)).toMatchObject([
    { business_id: id, role: "stylist" },
  ]);
  expect(await member(manager)).toMatchObject([
    { business_id: id, role: "manager" },
  ]);
  expect(await invite(manager, "stylist", code())).toBe(false);
  const crear = (actor: string, biz: string) =>
    withTenant(actor, biz, (tx) =>
      tx.execute(
        sql`insert into salon.services(business_id,id,name,category,price_cop,duration_min,online_bookable) values(${biz},'gel','Gel','Uñas',40000,60,true) returning id`,
      ),
    );
  await expect(crear(manager, id)).rejects.toThrow();
  expect(await crear(a, id)).toHaveLength(1);
  const otro = String((await member(b))[0].business_id);
  expect(await crear(b, otro)).toHaveLength(1);
  expect(
    await withTenant(manager, id, (tx) =>
      tx.execute(sql`update salon.services set is_active=false returning id`),
    ),
  ).toHaveLength(0);
  const privado = String((await member(a))[0].slug);
  expect(privado).toMatch(/^salon-/);
  expect(
    await withPublic((tx) =>
      tx.execute(sql`select salon.catalog(${privado}) catalog`),
    ),
  ).toEqual([{ catalog: null }]);
  await expect(crear(a, id)).rejects.toThrow();
  expect(
    await withTenant(manager, id, (tx) =>
      tx.execute(sql`select * from salon.subscriptions`),
    ),
  ).toHaveLength(0);
  await admin`update salon.members set is_active=false where user_id=${staff} and business_id=${id}`;
  expect(await member(staff)).toHaveLength(0);
  expect(
    await withTenant(staff, id, (tx) =>
      tx.execute(sql`select id from salon.businesses`),
    ),
  ).toHaveLength(0);
});

test("Dos aceptaciones y una reactivación compiten por el último cupo del plan", async () => {
  const owner = randomUUID();
  const negocio = await alta(owner, slug + "-equipo");
  const id = negocio!;
  const generar = async () => {
    const hash = randomBytes(32).toString("hex");
    const [row] = await withTenant(owner, id, (tx) =>
      tx.execute(sql`select salon.invite_member('stylist',${hash}) ok`),
    );
    return row.ok ? hash : null;
  };
  const aceptar = (user: string, hash: string) =>
    withTenant(
      user,
      null,
      async (tx) =>
        (
          await tx.execute(sql`select salon.join_business(${hash},'Prueba') ok`)
        )[0].ok,
    );
  const cambiar = (m: string, active: boolean, revision: number) =>
    withTenant(
      owner,
      id,
      async (tx) =>
        (
          await tx.execute(
            sql`select salon.set_member_active(${id},${m},${active},${revision}) result`,
          )
        )[0].result,
    );
  try {
    const users = Array.from({ length: 5 }, () => randomUUID());
    const revocado = (await generar())!;
    const pendientes = (u: string) =>
      withTenant(u, id, (tx) =>
        tx.execute(sql`select * from salon.pending_invites(${id})`),
      );
    const [pendiente] = await pendientes(owner);
    expect(pendiente).not.toHaveProperty("code_hash");
    expect(await pendientes(users[0])).toHaveLength(0);
    const revocar = (u: string) =>
      withTenant(
        u,
        id,
        async (tx) =>
          (
            await tx.execute(
              sql`select salon.revoke_invite(${id},${pendiente.id}) ok`,
            )
          )[0].ok,
      );
    expect(await revocar(users[0])).toBe(false);
    expect(await revocar(owner)).toBe(true);
    expect(await aceptar(users[0], revocado)).toBe(false);
    for (const u of users.slice(0, 2))
      expect(await aceptar(u, (await generar())!)).toBe(true);
    const c1 = (await generar())!,
      c2 = (await generar())!;
    const results = await Promise.all([
      aceptar(users[2], c1),
      aceptar(users[3], c2),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await generar()).toBeNull();
    const target = String((await member(users[0]))[0].member_id);
    expect(await cambiar(target, false, 1)).toBe("ok");
    expect(await member(users[0])).toHaveLength(0);
    const c3 = (await generar())!;
    const race = await Promise.all([
      aceptar(users[4], c3),
      cambiar(target, true, 2),
    ]);
    expect([race[0], race[1] === "ok"].filter(Boolean)).toHaveLength(1);
    expect(
      await withTenant(owner, id, (tx) =>
        tx.execute(sql`select id from salon.members where is_active`),
      ),
    ).toHaveLength(4);
    expect(
      await cambiar(String((await member(owner))[0].member_id), false, 1),
    ).not.toBe("ok");
  } finally {
    await admin.begin(async (t) => {
      for (const table of ["access_codes", "subscriptions", "members"])
        await t`delete from salon.${t(table)} where business_id=${id}`;
      await t`delete from salon.businesses where id=${id}`;
    });
  }
});
