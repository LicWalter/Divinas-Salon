import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { randomUUID } from "node:crypto";
import postgres from "postgres";

// Ensayo de recuperación exclusivamente en tablas temporales de la instalación local.
if (process.env.DATABASE_URL || process.env.VERCEL) throw Error("Solo local");
const db = postgres({
  host: "127.0.0.1",
  port: 55437,
  database: "postgres",
  username: "salonya_admin",
  password: JSON.parse(readFileSync(".local/secrets.json", "utf8")).admin,
  max: 1,
});
const path = ".local/ensayo-" + randomUUID() + ".json";
let created = false;
try {
  await db.begin("isolation level repeatable read", async (t) => {
    const tables =
      await t`select tablename from pg_tables where schemaname='salon' order by tablename`;
    if (!tables.some((r) => r.tablename === "sales")) throw Error();
    const snapshot = {};
    for (const { tablename: name } of tables) {
      const [row] =
        await t`select coalesce(json_agg(x),'[]')::text payload from salon.${t(name)} x`;
      snapshot[name] = row.payload;
    }
    writeFileSync(path, JSON.stringify(snapshot), { flag: "wx", mode: 0o600 });
    created = true;
    const copy = JSON.parse(readFileSync(path, "utf8"));
    for (const { tablename: name } of tables) {
      const tmp = t("drill_" + name);
      await t`create temporary table ${tmp} on commit drop as select * from salon.${t(name)} with no data`;
      await t`insert into ${tmp} select * from json_populate_recordset(null::salon.${t(name)},${copy[name]}::text::json)`;
      const [row] =
        await t`with original as (select to_jsonb(x) from salon.${t(name)} x), restored as (select to_jsonb(x) from ${tmp} x)
select exists((table original except all table restored) union all (table restored except all table original)) mismatch`;
      if (row.mismatch) throw Error();
    }
    console.log(
      "Restauración temporal verificada en",
      tables.length,
      "tablas de salon",
    );
  });
} catch {
  console.error("Alerta local · falló la restauración de prueba");
  process.exitCode = 1;
} finally {
  if (created) unlinkSync(path);
  await db.end();
}
