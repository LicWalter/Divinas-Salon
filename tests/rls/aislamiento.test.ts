import { beforeAll, afterAll, test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { randomUUID, randomBytes } from "node:crypto";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import { piloto, withTenant, withPublic } from "@/server/db";
import { avanzar, fecha } from "@/lib/fechas";
const id = randomUUID(),
  slug = "prueba-" + id,
  user = randomUUID(),
  person = randomUUID(),
  staff = randomUUID();
const admin = postgres({
  host: "127.0.0.1",
  port: 55437,
  username: "salonya_admin",
  database: "postgres",
  password: JSON.parse(readFileSync(".local/secrets.json", "utf8")).admin,
  connect_timeout: 5,
});
const otherOrigin=randomUUID();
const when = avanzar(fecha(), 5) + "T09:00:00-05:00";
const items = JSON.stringify([
  { id: "corte", member: person },
  { id: "gel", member: person },
]);
const token = () => randomBytes(32).toString("hex");
const book = (hash: string, key: string, time = when, selection = items,origin=id) =>
  withPublic(
    async (tx) =>
      (
        await tx.execute<{ id: string }>(
          sql`select salon.book(${slug},${selection},${time},'Prueba','+573000000000',true,${key},${hash},${origin}) id`,
        )
      )[0].id,
  );
beforeAll(async () => {
  if (process.env.DATABASE_URL || process.env.VERCEL) throw Error("Solo local");
  await admin.begin(async (t) => {
    await t`insert into salon.businesses values (${id},'Prueba aislada',${slug},'America/Bogota',true)`;
    await t`insert into salon.members(business_id,user_id,id,display_name,role,commission_default_bps) values(${id},${user},${user},'Prueba','owner',0),(${id},${staff},${person},'Test','stylist',4000)`;
    await t`insert into salon.services(business_id,id,name,category,duration_min,price_cop,online_bookable) values(${id},'corte','Corte','Cabello',30,35000,true),(${id},'gel','Gel','Uñas',60,50000,true),(${id},'peinado','Peinado','Cabello',20,60000,false)`;
    await t`insert into salon.member_services select ${id},${person},id,null from salon.services where business_id=${id}`;
    await t`insert into salon.working_hours select ${id},${person},d,'09:00','20:00' from generate_series(0,6) d`;
  });
});
afterAll(async () => {
  await admin.begin(async (t) => {
    for (const table of [
      "audit_log",
      "payments",
      "sale_lines",
      "sales",
      "products",
      "reminders",
      "appointment_items",
      "appointments",
      "customer_consents",
      "customers",
      "time_off",
      "working_hours",
      "member_services",
      "members",
      "services",
    ]) {
      await t`delete from salon.${t(table)} where business_id=${id}`;
    }
    await t`delete from salon.rate_limits where key_hash in (${id},${otherOrigin})`;
    await t`delete from salon.businesses where id=${id} and slug=${slug}`;
  });
  await admin.end();
});
test("RLS forzada y rol sin acceso directo", async () => {
  expect(
    await admin`select relname from pg_class where relnamespace='salon'::regnamespace and relkind='r' and not(relrowsecurity and relforcerowsecurity)`,
  ).toHaveLength(0);
  expect(
    await admin`select rolname from pg_roles where rolname like 'salonya_%' and rolname<>'salonya_admin' and (rolsuper or rolbypassrls)`,
  ).toHaveLength(0);
  await expect(
    withPublic((tx) => tx.execute(sql`select * from salon.customers`)),
  ).rejects.toThrow();
  expect(
    await withTenant(user, id, (tx) =>
      tx.execute(sql`select id from salon.businesses`),
    ),
  ).toEqual([{ id }]);
  expect(
    await withTenant(user, piloto, (tx) =>
      tx.execute(sql`select id from salon.businesses`),
    ),
  ).toHaveLength(0);
  expect(
    await withTenant(piloto, piloto, (tx) =>
      tx.execute(
        sql`update salon.services set price_cop=1 where business_id=${id} returning id`,
      ),
    ),
  ).toHaveLength(0);
  expect(
    await withTenant(staff, id, (tx) =>
      tx.execute(sql`select * from salon.customers`),
    ),
  ).toHaveLength(0);
  expect(
    await withTenant(staff, id, (tx) =>
      tx.execute(sql`update salon.services set price_cop=1 returning id`),
    ),
  ).toHaveLength(0);
});
test("No se admite consulta manual ni último tramo ocupado", async () => {
  const bad = JSON.stringify([{ id: "peinado", member: person }]);
  expect(await book(token(), randomUUID(), when, bad)).toBe(
    "00000000-0000-0000-0000-000000000000",
  );
  const late = when.replace("09:00", "19:00");
  expect(await book(token(), randomUUID(), late)).toBe(
    "00000000-0000-0000-0000-000000000000",
  );
  expect(
    await admin`select id from salon.appointments where business_id=${id}`,
  ).toHaveLength(0);
});
test("Bloquear una hora impide ocupar el segundo tramo, sin dejar reservas parciales", async () => {
  const start = when.replace("09:00", "10:00");
  const end = when.replace("09:00", "11:00");
  const block = (actor: string) =>
    withTenant(
      actor,
      id,
      async (tx) =>
        (
          await tx.execute(
            sql`select salon.block_time(${id},${person},${start},${end}) ok`,
          )
        )[0].ok,
    );
  expect(await block(staff)).toBe(false);
  expect(await block(user)).toBe(true);
  expect(await book(token(), randomUUID())).toBe(
    "00000000-0000-0000-0000-000000000000",
  );
  expect(
    await admin`select id from salon.appointments where business_id=${id}`,
  ).toHaveLength(0);
  await withTenant(user, id, (tx) =>
    tx.execute(sql`delete from salon.time_off where business_id=${id}`),
  );
});
test("Dos conexiones, una cita, reintento, cambio y cancelación", async () => {
  const requests = [0, 1].map(() => ({ hash: token(), key: randomUUID() }));
  const ids = await Promise.all(requests.map((r) => book(r.hash, r.key)));
  const ok = ids.filter((v) => v !== "00000000-0000-0000-0000-000000000000");
  expect(ok).toHaveLength(1);
  const { hash, key } = requests[ids.indexOf(ok[0])];
  expect(await book(hash, key)).toBe(ok[0]);
  expect(
    await admin`select * from salon.appointment_items where business_id=${id}`,
  ).toHaveLength(2);
  expect(
    await admin`select * from salon.reminders where business_id=${id}`,
  ).toHaveLength(3);
  const dow = new Date(when).getUTCDay();
  expect(
    (
      await withTenant(user, id, (tx) =>
        tx.execute(
          sql`select salon.schedule(${id},${person},${dow},'11:00','18:00') ok`,
        ),
      )
    )[0].ok,
  ).toBe(false);
  expect(
    await withTenant(staff, id, (tx) =>
      tx.execute(sql`select * from salon.customers`),
    ),
  ).toHaveLength(0);
  const manage = (time: string | null) =>
    withPublic(
      async (tx) =>
        (
          await tx.execute(sql`select salon.manage(${slug},${hash},${time}) ok`)
        )[0].ok,
    );
  expect(await manage(when.replace("09:00", "11:00"))).toBe(true);
  expect(await manage(when)).toBe(false);
  expect(await manage(null)).toBe(true);
  expect(await manage(null)).toBe(false);
  expect(
    await admin`select * from salon.appointment_items where business_id=${id} and blocks_time`,
  ).toHaveLength(0);
  expect(
    await admin`select * from salon.reminders where business_id=${id}`,
  ).toHaveLength(0);
});
test("Cobro único y comisión congelada al reservar", async () => {
  const a = await book(token(), randomUUID());
  await withTenant(user, id, (tx) =>
    tx.execute(
      sql`update salon.members set commission_default_bps=3000 where id=${person}`,
    ),
  );
  const pay = (actor: string, action: string) =>
    withTenant(
      actor,
      id,
      async (tx) =>
        (
          await tx.execute(
            sql`select salon.close_visit(${id},${a},${action}) ok`,
          )
        )[0].ok,
    );
  expect(await pay(staff, "cash")).toBe(false);
  expect(await pay(user, "completed")).toBe(true);
  expect(await pay(user, "nequi")).toBe(true);
  expect(await pay(user, "cash")).toBe(false);
  expect(
    await admin`select amount_cop from salon.payments where business_id=${id}`,
  ).toEqual([{ amount_cop: 85000 }]);
  expect(
    await admin`select distinct commission_bps_snapshot from salon.sale_lines where business_id=${id}`,
  ).toEqual([{ commission_bps_snapshot: 4000 }]);
});
test("Última unidad y pago de producto en la misma transacción", async () => {
  const a = await book(token(), randomUUID(), when.replace("09:00", "10:30"));
  const product = randomUUID();
  await admin`insert into salon.products values (${id},${product},'Producto',10000,1)`;
  const close = (act: string) =>
    withTenant(
      user,
      id,
      async (tx) =>
        (
          await tx.execute(
            sql`select salon.close_visit(${id},${a},${act},${product}) ok`,
          )
        )[0].ok,
    );
  expect(await close("completed")).toBe(true);
  expect(await close("card")).toBe(true);
  expect(await close("cash")).toBe(false);
  expect(
    await admin`select stock from salon.products where business_id=${id}`,
  ).toEqual([{ stock: 0 }]);
  expect(
    await admin`select amount_cop from salon.payments where business_id=${id} and method='card'`,
  ).toEqual([{ amount_cop: 95000 }]);
});

test("Catálogo por salón, consulta, desactivación e historial", async () => {
  const hora = when.replace("09:00", "15:00");
  const invalida = "00000000-0000-0000-0000-000000000000";
  for (const extra of [{ price: 1 }, { price_cop: 1 }, { revision: 98 }]) {
    expect(
      await book(
        token(),
        randomUUID(),
        hora,
        JSON.stringify([{ id: "corte", member: person, ...extra }]),
      ),
    ).toBe(invalida);
  }
  expect(await book(token(), randomUUID(), hora)).not.toBe(invalida);
  const nuevo = randomUUID();
  const crear = (actor: string, tenant: string) =>
    withTenant(actor, tenant, (tx) =>
      tx.execute(
        sql`insert into salon.services(business_id,id,name,category,description,duration_min,price_cop,online_bookable,deposit_cop,sort_order) values(${id},${nuevo},'Ritual','Spa','Sesión individual',50,42000,true,12000,1) returning revision`,
      ),
    );
  await expect(crear(staff, id)).rejects.toThrow();
  await expect(crear(piloto, piloto)).rejects.toThrow();
  expect(await crear(user, id)).toEqual([{ revision: 1 }]);
  const catalog = () =>
    withPublic(
      async (tx) =>
        (
          await tx.execute<{
            services: { id: string; consult: boolean; deposit: number }[];
          }>(sql`select salon.catalog(${slug})->'services' services`)
        )[0].services,
    );
  expect((await catalog()).find((s) => s.id === nuevo)).toMatchObject({
    consult: true,
    deposit: 12000,
  });
  await expect(
    withTenant(user, id, (tx) =>
      tx.execute(
        sql`update salon.services set deposit_cop=50000 where id=${nuevo}`,
      ),
    ),
  ).rejects.toThrow();
  await expect(
    withTenant(user, id, (tx) =>
      tx.execute(sql`delete from salon.services where id=${nuevo}`),
    ),
  ).rejects.toThrow();
  const cambiar = () =>
    withTenant(user, id, (tx) =>
      tx.execute(
        sql`update salon.services set name='Otro corte', price_cop=99999,is_active=false where id='corte' and revision=1 returning revision`,
      ),
    );
  expect(await cambiar()).toEqual([{ revision: 2 }]);
  expect(await cambiar()).toHaveLength(0);
  expect((await catalog()).some((s) => s.id === "corte")).toBe(false);
  expect(
    await book(
      token(),
      randomUUID(),
      when.replace("09:00", "17:00"),
      JSON.stringify([{ id: "corte", member: person, revision: 2 }]),
    ),
  ).toBe("00000000-0000-0000-0000-000000000000");
  expect(
    await withTenant(user, id, (tx) =>
      tx.execute(
        sql`select distinct service_name,price_cop from salon.appointment_items where service_id='corte'`,
      ),
    ),
  ).toEqual([{ service_name: "Corte", price_cop: 35000 }]);
});

test("La tarifa por profesional y su comisión se congelan al reservar",async()=>{
 const editar=(actor:string,rev:number,items:unknown[])=>withTenant(actor,id,async tx=>(await tx.execute(sql`select salon.save_member(${id},${person},${rev},'Profesional',3500,${JSON.stringify(items)}::jsonb) result`))[0].result);
 const gel=[{id:"gel",price:72000,commission:4250}];
 expect(await editar(staff,1,gel)).not.toBe("ok");
 expect(await editar(piloto,1,gel)).not.toBe("ok");
 expect(await editar(user,1,[...gel,{id:"ajeno"}])).not.toBe("ok");
 expect(await editar(user,1,gel)).toBe("ok");
 expect(await editar(user,1,[])).not.toBe("ok");
 const [row]=await withPublic(tx=>tx.execute<{catalog:{services:{id:string;price:number;revision:number}[]}}>(sql`select salon.catalog(${slug}) catalog`));
 const svc=row.catalog.services.find(s=>s.id==="gel")!;
 expect(svc.price).toBe(72000);
 expect(JSON.stringify(row.catalog)).not.toContain("commission");
 const selection=JSON.stringify([{id:"gel",member:null,revision:svc.revision}]);
 const time=when.replace("09:00","18:00");
 const [slot]=await withPublic(tx=>tx.execute(sql`select * from salon.slot_options(${slug},${selection},${when.slice(0,10)}) where slot=${time}`));
 expect(slot.assigned).toEqual([person]);
 const visit=await book(token(),randomUUID(),time,selection,otherOrigin);
 expect(visit).not.toBe("00000000-0000-0000-0000-000000000000");
 expect((await withTenant(user,id,tx=>tx.execute(sql`select salon.set_member_active(${id},${person},false,2) result`)))[0].result).toBe("appointments");
 expect(await editar(user,2,[])).toBe("ok");
 expect(await book(token(),randomUUID(),when.replace("09:00","19:00"),selection,otherOrigin)).toBe("00000000-0000-0000-0000-000000000000");
 for(const action of ["completed","cash"])expect((await withTenant(user,id,tx=>tx.execute(sql`select salon.close_visit(${id},${visit},${action}) ok`)))[0].ok).toBe(true);
 expect(await withTenant(staff,id,tx=>tx.execute(sql`select unit_price_cop,commission_bps_snapshot from salon.sale_lines where unit_price_cop=72000`))).toEqual([{unit_price_cop:72000,commission_bps_snapshot:4250}]);
});
