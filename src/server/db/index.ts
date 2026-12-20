import { readFileSync } from "node:fs";
import postgres from "postgres";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";

export const piloto = "10000000-0000-4000-8000-000000000001";
export const local = () => !process.env.DATABASE_URL && !process.env.VERCEL;
let listener: ReturnType<typeof postgres>;
let db: ReturnType<typeof drizzle>;
function conectar() {
  if (!db) {
    if (!local() && !process.env.DATABASE_URL)
      throw Error("Configura el servidor");
    const client = local()
      ? postgres({
          host: "127.0.0.1",
          port: 55437,
          username: "salonya_runtime",
          database: "postgres",
          password: JSON.parse(readFileSync(".local/runtime.json", "utf8"))
            .runtime,
          prepare: false,
          max: 4,
          connect_timeout: 4,
        })
      : postgres(process.env.DATABASE_URL!, {
          prepare: false,
          max: 3,
          ssl: "verify-full",
        });
    listener = client;
    db = drizzle(client);
  }
  return db;
}
type Tx = Parameters<
  Parameters<ReturnType<typeof conectar>["transaction"]>[0]
>[0];
export function withPublic<T>(call: (tx: Tx) => Promise<T>) {
  return conectar().transaction(async (tx) => {
    await tx.execute(sql`set local role salonya_public`);
    return call(tx);
  });
}
export function withTenant<T>(
  user: string,
  business: string | null,
  call: (tx: Tx) => Promise<T>,
) {
  return conectar().transaction(async (tx) => {
    await tx.execute(sql`set local role salonya_panel`);
    await tx.execute(
      sql`select set_config('request.jwt.claim.sub',${user},true),set_config('app.business_id',${business ?? ""},true)`,
    );
    return call(tx);
  });
}

export function escucharAgenda(fn: () => void) {
  conectar();
  return listener.listen("salonya_calendar", fn);
}

export function withWorker<T>(call: (tx: Tx) => Promise<T>) {
  return conectar().transaction(async (tx) => {
    await tx.execute(sql`set local role salonya_worker`);
    return call(tx);
  });
}
