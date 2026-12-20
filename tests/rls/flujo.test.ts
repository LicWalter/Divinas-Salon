import { simular, registrar } from "@/server/avisos/cola";
import { beforeAll, afterAll, test, expect } from "vitest";
import { randomUUID, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import { withWorker, withPublic, withTenant } from "@/server/db";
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
  manager = randomUUID(),
  slug = "visita-" + b;
const day = avanzar(fecha(), 4);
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
    await t`insert into salon.services(business_id,id,name,category,duration_min,price_cop,online_bookable) values(${b},'gel','Gel','Uñas',45,50000,true),(${b},'corte','Corte','Cabello',30,30000,true)`;
    await t`insert into salon.member_services(business_id,member_id,service_id) values(${b},${p},'corte'),(${b},${q},'gel')`;
    await t`insert into salon.working_hours(business_id,member_id,weekday,start_time,end_time) select ${b},${p},d,'09:00','17:00' from generate_series(0,6) d`;
    await t`insert into salon.working_hours(business_id,member_id,weekday,start_time,end_time) select ${b},${q},d,'09:30','17:00' from generate_series(0,6) d`;
  });
});
afterAll(async () => {
  await db.begin(async (t) => {
    await t`delete from salon.webhook_events where provider_event_id in (${b},${b + "yes"},${b + "no"})`;
    for (const table of [
      "audit_log",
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
      "subscriptions",
      "members",
    ])
      await t`delete from salon.${t(table)} where business_id=${b}`;
    await t`delete from salon.rate_limits where key_hash=${b}`;
    await t`delete from salon.businesses where id=${b}`;
  });
  await db.end();
});
test("8 · Orden, duración, fin exacto, cualquiera y bloqueo intermedio", async () => {
  const slots = (list = items) =>
    pub(sql`select * from salon.slot_options(${slug},${list},${day})`);
  const rows = await slots();
  expect(rows[0].assigned).toEqual([p, q]);
  expect(hora(String(rows[0].slot))).toBe("09:00");
  expect(hora(String(rows.at(-1)!.slot))).toBe("15:45");
  expect(hora(String((await slots(JSON.stringify([gel, cut])))[0].slot))).toBe(
    "09:30",
  );
  expect(await slots(JSON.stringify([cut, cut]))).toHaveLength(0);
  const pause = {
    kind: "absence",
    allDay: false,
    start: day + "T10:00",
    end: day + "T10:30",
  };
  expect(
    await panel(
      sql`select salon.save_leave(${b},${q},1,${JSON.stringify(pause)}) ok`,
    ),
  ).toEqual([{ ok: "ok" }]);
  expect(hora(String((await slots())[0].slot))).toBe("10:00");
});
test("9 · Solo propiedad puede publicar la página sin exponer datos de clientas", async () => {
  const page = () => pub(sql`select salon.public_page(${slug}) page`);
  const cambia = (activo: boolean, user: string = owner) =>
    panel(
      sql`select salon.configure_page(${b},${activo},'Calle de prueba, Cali','Estudio de belleza') ok`,
      user,
    );
  expect(await cambia(false, manager)).toEqual([{ ok: false }]);
  expect(await cambia(false)).toEqual([{ ok: true }]);
  expect(await page()).toEqual([{ page: null }]);
  expect(await cambia(true)).toEqual([{ ok: true }]);
  expect((await page())[0].page).toMatchObject({
    name: "Salón Uno",
    address: "Calle de prueba, Cali",
  });
  expect(JSON.stringify(await page())).not.toMatch(
    /phone|customer|token|commission/,
  );
});

const h = token();
const key = randomUUID(),
  hash = token();
const reservar = (
  u?: string,
  code = key,
  t = hash,
  notify = false,
  time = "11:00",
) => {
  const query = sql`select salon.book(${slug},${items},${at(time)},'Clienta de prueba','+573000000000',true,${code},${t},${b},${notify},'respaldo@example.test') id`;
  return u ? panel(query, u) : pub(query);
};
test("10 · Reintento y consentimiento separado", async () => {
  const [first] = await reservar();
  expect(first.id).toBeTruthy();
  expect((await reservar())[0].id).toBe(first.id);
  expect(await panel(sql`select purpose from salon.customer_consents`)).toEqual(
    [{ purpose: "booking" }],
  );
  expect(await panel(sql`select * from salon.reminders`)).toHaveLength(0);
});
test("11 · Recepción agenda con ficha privada, sin habilitar el rol profesional", async () => {
  await panel(
    sql`select salon.configure_page(${b},false,'Calle de prueba, Cali','Salón')`,
  );
  const other = randomUUID();
  expect((await reservar(undefined, other, h, false, "13:00"))[0].id).toBe(
    "00000000-0000-0000-0000-000000000000",
  );
  expect((await reservar(p, other, h, false, "13:00"))[0].id).toBe(
    "00000000-0000-0000-0000-000000000000",
  );
  expect((await reservar(manager, other, h, true, "13:00"))[0].id).not.toBe(
    "00000000-0000-0000-0000-000000000000",
  );
  expect(await panel(sql`select * from salon.reminders`)).toHaveLength(3);
  await panel(
    sql`select salon.configure_page(${b},true,'Calle de prueba, Cali','Salón')`,
  );
});
test("12 · Notas sensibles solo con consentimiento, revocación efectiva y preferencias separadas", async () => {
  const [{ id }] = await panel(sql`select id from salon.customers`);
  const save = (allow: boolean, u: string = owner) =>
    panel(
      sql`select salon.edit_profile(${b},${id},'Mañanas',${allow},'Tono 4','Nota ficticia') ok`,
      u,
    );
  expect(await save(true, manager)).toEqual([{ ok: false }]);
  expect(await save(true)).toEqual([{ ok: true }]);
  expect(
    await panel(sql`select * from salon.customer_profiles`, manager),
  ).toHaveLength(0);
  expect(
    await panel(sql`select allergy_notes from salon.customer_profiles`),
  ).toEqual([{ allergy_notes: "Nota ficticia" }]);
  expect(await save(false)).toEqual([{ ok: true }]);
  expect(await panel(sql`select * from salon.customer_profiles`)).toHaveLength(
    0,
  );
  expect(
    await panel(sql`select preferences from salon.customers`, manager),
  ).toEqual([{ preferences: "Mañanas" }]);
});

const take = () =>
  withWorker((tx) => tx.execute(sql`select * from salon.take_due(10,${b})`));
const finish = (lease: unknown, ok = true) =>
  withWorker((tx) =>
    tx.execute(sql`select salon.finish_job(${lease},${ok}) ok`),
  );
const move = (t: string, time: string | null) =>
  pub(sql`select salon.manage(${slug},${t},${time}) ok`);
test("13 · dos trabajadores, autorización y bloqueo", async () => {
  await expect(
    pub(sql`select * from salon.take_due(1,${b})`),
  ).rejects.toThrow();
  const jobs = (await Promise.all([take(), take()])).flat();
  expect(jobs).toHaveLength(1);
  await expect(
    withWorker((tx) =>
      tx.execute(
        sql`select salon.receive_answer(${jobs[0].delivery_id},'+573000000000','yes') ok`,
      ),
    ),
  ).resolves.toEqual([{ ok: false }]);
  expect(await finish(jobs[0].lease, false)).toEqual([{ ok: true }]);
  expect(await finish(jobs[0].lease)).toEqual([{ ok: false }]);
  expect(await take()).toHaveLength(0);
});
test("14 · reintentos, respaldo por correo y evento único", async () => {
  const event = () =>
    withWorker((tx) =>
      tx.execute(sql`select salon.record_event('meta',${b}) ok`),
    );
  expect(await event()).toEqual([{ ok: true }]);
  expect(await event()).toEqual([{ ok: false }]);
  for (let i = 2; i <= 3; i++) {
    await db`update salon.reminders set next_attempt_at=now() where business_id=${b} and status='failed'`;
    const [job] = await take();
    expect(job.channel).toBe("whatsapp");
    await finish(job.lease, false);
  }
  const [mail] = await take();
  expect(mail.channel).toBe("email");
  expect(await finish(mail.lease)).toEqual([{ ok: true }]);
});
test("15 · enlace, cambio íntegro y anulación de avisos en proceso", async () => {
  const detail = (t: string, s = slug) =>
    pub(sql`select salon.visit(${s},${t},${day}) data`);
  expect(await detail(h, "divinas-salon")).toEqual([{ data: null }]);
  expect(await move(h, at("11:00"))).toEqual([{ ok: false }]);
  expect((await detail(h))[0].data).toMatchObject({
    changes: 0,
    services: ["Corte", "Gel"],
    total: 80000,
  });
  expect(await move(h, at("14:00"))).toEqual([{ ok: true }]);
  expect(await move(h, at("15:00"))).toEqual([{ ok: false }]);
  expect(
    await panel(
      sql`select kind from salon.reminders where scheduled_for=${at("14:00")}::timestamptz-interval '24 hours'`,
    ),
  ).toEqual([{ kind: "h24" }]);
  const [job] = await take();
  expect(await move(h, null)).toEqual([{ ok: true }]);
  expect(await finish(job.lease)).toEqual([{ ok: false }]);
  expect(await detail(h)).toEqual([{ data: null }]);
  expect(await move(hash, at("12:00"))).toEqual([{ ok: true }]);
  expect(await take()).toHaveLength(0);
  const [a] = await panel(
    sql`select id from salon.appointments where status='confirmed'`,
  );
  const reset = (value: string | null, u: string = owner) =>
    panel(sql`select salon.reset_link(${b},${a.id},${value}) ok`, u);
  expect(await reset(null, p)).toEqual([{ ok: false }]);
  expect(await reset(null)).toEqual([{ ok: true }]);
  expect(await detail(hash)).toEqual([{ data: null }]);
  const fresh = token();
  expect(await reset(fresh, manager)).toEqual([{ ok: true }]);
  expect((await detail(fresh))[0].data).toBeTruthy();
  await db`update salon.appointments set token_expires_at=now() where business_id=${b}`;
  expect(await move(fresh, null)).toEqual([{ ok: false }]);
});
test("La simulación respeta destinatario, repetición, consentimiento y bloqueos vencidos", async () => {
  const code = token();
  expect(
    (await reservar(manager, randomUUID(), code, true, "14:30"))[0].id,
  ).not.toBe("00000000-0000-0000-0000-000000000000");
  const [old] = await take();
  await db`update salon.reminders set locked_until=now()-interval '1 second' where business_id=${b} and status='sending'`;
  expect(await simular(b)).toEqual({ simulados: 1, fallidos: 0, omitidos: 0 });
  expect(await finish(old.lease)).toEqual([{ ok: false }]);
  const event = {
    delivery: String(old.delivery_id),
    phone: "+573000000000",
    answer: "yes",
    id: b + "yes",
  };
  await registrar("meta", [{ ...event, id: b + "no", phone: "+573000000001" }]);
  const estado = () =>
    panel(
      sql`select attendance_reply from salon.appointments where token_hash=${code}`,
    );
  expect(await estado()).toEqual([{ attendance_reply: null }]);
  expect(await registrar("meta", [event])).toBe(1);
  expect(await registrar("meta", [{ ...event, answer: "change" }])).toBe(0);
  expect(await estado()).toEqual([{ attendance_reply: "yes" }]);
  expect(await move(code, at("15:00"))).toEqual([{ ok: true }]);
  expect(await estado()).toEqual([{ attendance_reply: null }]);
  const [claimed] = await take();
  const [c] = await panel(sql`select id from salon.customers`);
  await panel(sql`select salon.stop_reminders(${b},${c.id})`, manager);
  expect(await finish(claimed.lease)).toEqual([{ ok: false }]);
  expect(await take()).toEqual([]);
});
test("El límite local aplica por origen sin crear visitas parciales", async () => {
  const intento = () =>
    sql`select salon.book(${slug},${items},${at("03:00")},'Prueba','+573000000000',true,${randomUUID()},${token()},${b + "a"}) id`;
  try {
    await withPublic(async (tx) => {
      const limite = () => tx.execute(intento());
      for (let n = 0; n < 12; n++)
        expect((await limite())[0].id).toBe(
          "00000000-0000-0000-0000-000000000000",
        );
      expect((await limite())[0].id).toBeNull();
    });
  } finally {
    await db`delete from salon.rate_limits where key_hash=${b + "a"}`;
  }
});
