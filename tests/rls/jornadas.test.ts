import { beforeAll, afterAll, test, expect } from "vitest";
import { randomUUID, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import { withPublic, withTenant } from "@/server/db";
import { avanzar, fecha, hora } from "@/lib/fechas";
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
  slug = "turnos-" + b;
const sunday = avanzar(
  fecha(),
  14 - new Date(fecha() + "T12:00:00Z").getUTCDay(),
);
const at = (time: string, date = sunday) => date + "T" + time + ":00-05:00";
const items = (member: string) => JSON.stringify([{ id: "gel", member }]);
const available = (member = p, date = sunday) =>
  withPublic(async (tx) =>
    (
      await tx.execute<{ slot: string }>(
        sql`select * from salon.slot_options(${slug},${items(member)},${date})`,
      )
    ).map((r) => hora(r.slot)),
  );
const split = [
  {
    opens: "08:00",
    closes: "14:00",
    breaks: [{ kind: "lunch", opens: "12:00", closes: "13:00" }],
  },
  {
    opens: "16:00",
    closes: "22:00",
    breaks: [{ kind: "break", opens: "17:00", closes: "17:15" }],
  },
];
const set = (
  rev: number,
  shifts: unknown,
  actor = owner,
  member = p,
  days = [0],
) =>
  withTenant(
    actor,
    b,
    async (tx) =>
      (
        await tx.execute(
          sql`select salon.set_hours(${b},${member},${rev},${JSON.stringify(days)},${JSON.stringify(shifts)}) result`,
        )
      )[0].result,
  );
const leave = (rev: number, data: object, actor = owner, member = p) =>
  withTenant(
    actor,
    b,
    async (tx) =>
      (
        await tx.execute(
          sql`select salon.save_leave(${b},${member},${rev},${JSON.stringify(data)}) result`,
        )
      )[0].result,
  );
const book = (time: string, hash: string) =>
  withPublic(
    async (tx) =>
      (
        await tx.execute(
          sql`select salon.book(${slug},${items(p)},${at(time)},'Prueba','+573000000000',true,${randomUUID()},${hash},${b}) id`,
        )
      )[0].id,
  );
const token = () => randomBytes(32).toString("hex");
const blocked = "00000000-0000-0000-0000-000000000000";
beforeAll(async () => {
  await db.begin(async (t) => {
    await t`insert into salon.businesses(id,name,slug,catalog_published) values(${b},'Salón',${slug},true)`;
    await t`insert into salon.subscriptions(business_id,plan_id,status) values(${b},'free','active')`;
    await t`insert into salon.members(business_id,id,user_id,display_name,role) values(${b},${owner},${owner},'Dueña','owner'),(${b},${p},${p},'Ana','stylist'),(${b},${q},${q},'Luz','stylist')`;
    await t`insert into salon.services(business_id,id,name,category,duration_min,price_cop,online_bookable) values(${b},'gel','Gel','Uñas',30,50000,true)`;
    await t`insert into salon.member_services(business_id,member_id,service_id) values(${b},${p},'gel'),(${b},${q},'gel')`;
    await t`insert into salon.working_hours(business_id,member_id,weekday,start_time,end_time) values(${b},${q},0,'08:00','22:00')`;
  });
});
afterAll(async () => {
  await db.begin(async (t) => {
    for (const table of [
      "reminders",
      "appointment_items",
      "appointments",
      "customer_consents",
      "customers",
      "time_off",
      "working_hours",
      "member_services",
      "services",
      "subscriptions",
      "members",
    ])
      await t`delete from salon.${t(table)} where business_id=${b}`;
    await t`delete from salon.rate_limits where key_hash=${b}`;
    await t`delete from salon.businesses where id=${b}`;
  });
  await db.end();
});
test("Domingo con dos turnos, almuerzo, descanso y cambio de fecha UTC", async () => {
  expect(await set(1, split, p)).not.toBe("ok");
  expect(await set(1, split, owner, owner)).not.toBe("ok");
  expect(await set(1, split, owner, p, [0, 1])).toBe("ok");
  expect(await set(1, [])).toBe("stale");
  expect(await set(2, [split[0], split[0]])).not.toBe("ok");
  expect(
    await set(2, [
      {
        ...split[0],
        breaks: [{ kind: "break", opens: "07:00", closes: "08:15" }],
      },
    ]),
  ).not.toBe("ok");
  const slots = await available();
  for (const t of [
    "08:00",
    "11:30",
    "13:00",
    "13:30",
    "16:00",
    "17:15",
    "21:30",
  ])
    expect(slots).toContain(t);
  for (const t of [
    "11:45",
    "12:00",
    "13:45",
    "15:30",
    "16:45",
    "17:00",
    "21:45",
  ])
    expect(slots).not.toContain(t);
  expect(await available(q)).toContain("12:00");
  expect(await available(p, avanzar(sunday, 1))).toEqual(slots);
  expect(await book("11:45", token())).toBe(blocked);
});
test("Vacaciones inclusivas, edición, ausencia por horas y aislamiento", async () => {
  const vacation = {
    kind: "vacation",
    allDay: true,
    start: sunday,
    end: avanzar(sunday, 1),
  };
  expect(await leave(2, vacation, p)).not.toBe("ok");
  expect(await leave(2, vacation)).toBe("ok");
  expect(await available()).toEqual([]);
  expect(await available(p, avanzar(sunday, 1))).toEqual([]);
  expect(await available(q)).toContain("12:00");
  const list = (actor: string) =>
    withTenant(actor, b, (tx) =>
      tx.execute(
        sql`select id,lower(during) starts,upper(during) ends from salon.time_off`,
      ),
    );
  expect(await list(q)).toHaveLength(0);
  const [row] = await list(p);
  expect(new Date(String(row.ends)).toISOString()).toBe(
    avanzar(sunday, 2) + "T05:00:00.000Z",
  );
  const absence = {
    id: row.id,
    kind: "absence",
    allDay: false,
    start: sunday + "T19:00",
    end: sunday + "T20:00",
  };
  expect(await leave(3, absence)).toBe("ok");
  expect(await available()).not.toContain("18:45");
  expect(await available()).toContain("20:00");
  expect(await leave(4, vacation)).toBe("overlap");
  expect(await leave(4, { id: row.id, remove: true }, owner, q)).not.toBe("ok");
  expect(await leave(4, { id: row.id, remove: true })).toBe("ok");
  expect(await available()).toContain("19:00");
});
test("Una cita impide cerrar o recortar la jornada y moverla a un descanso", async () => {
  const hash = token();
  expect(await book("20:00", hash)).not.toBe(blocked);
  expect(await set(5, [], owner, p, [0, 1])).toBe("appointments");
  expect(await available(p, avanzar(sunday, 1))).toContain("20:00");
  expect(
    await leave(5, {
      kind: "vacation",
      start: sunday,
      end: sunday,
      allDay: true,
    }),
  ).toBe("appointments");
  const move = (time: string | null) =>
    withPublic(
      async (tx) =>
        (
          await tx.execute(sql`select salon.manage(${slug},${hash},${time}) ok`)
        )[0].ok,
    );
  expect(await move(at("11:45"))).toBe(false);
  expect(await move(at("17:00"))).toBe(false);
  expect(await move(null)).toBe(true);
  expect(await set(5, [])).toBe("ok");
  expect(await available()).toEqual([]);
});

test("Aceptar una reserva y bloquear la misma hora no puede dejar una cita dentro de la ausencia", async () => {
  const target = at("10:00");
  const other = "10000000-0000-4000-8000-000000000002";
  const data = {
    kind: "absence",
    allDay: false,
    start: sunday + "T10:00",
    end: sunday + "T10:30",
  };
  expect(
    await withTenant(other, other, (tx) =>
      tx.execute(
        sql`select salon.save_leave(${b},${q},1,${JSON.stringify(data)}) result`,
      ),
    ),
  ).toEqual([{ result: "invalid" }]);
  const [ausencia, cita] = await Promise.all([
    leave(1, data, owner, q),
    withPublic(
      async (tx) =>
        (
          await tx.execute(
            sql`select salon.book(${slug},${items(q)},${target},'Prueba','+573000000000',true,${randomUUID()},${token()},${b}) id`,
          )
        )[0].id,
    ),
  ]);
  expect(!!cita && cita !== blocked).toBe(ausencia === "appointments");
  expect(["appointments", "ok"]).toContain(ausencia);
  expect(await available(q)).not.toContain("10:00");
  expect(await available(q)).toContain("10:30");
});
