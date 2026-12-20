import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import postgres from "postgres";

const root = resolve(".local");
const bin = resolve("node_modules/@embedded-postgres/windows-x64/native/bin");
const data = root + "/postgres";
const run = (tool, args, check = true) => {
  const result = spawnSync(resolve(bin, tool + ".exe"), args, {
    windowsHide: true,
    stdio: args.includes("start") ? "ignore" : "pipe",
    encoding: "utf8",
    timeout: 45000,
  });
  if (check && result.status !== 0)
    throw Error(result.error?.message || result.stderr || result.stdout);
  return result.status;
};
if (process.argv[2] === "stop") {
  if (!existsSync(data + "/PG_VERSION")) process.exit(0);
  if (run("pg_ctl", ["-D", data, "status"], false) !== 3)
    run("pg_ctl", ["-D", data, "-m", "fast", "-w", "stop"]);
  process.exit();
}
mkdirSync(root, { recursive: true });
if (!existsSync(root + "/jobs.key"))
  writeFileSync(root + "/jobs.key", randomBytes(32).toString("hex"), {
    flag: "wx",
  });
const file = root + "/secrets.json";
if (!existsSync(file))
  writeFileSync(
    file,
    JSON.stringify({
      admin: randomBytes(24).toString("hex"),
      runtime: randomBytes(24).toString("hex"),
    }),
    { flag: "wx" },
  );
const { admin, runtime } = JSON.parse(readFileSync(file, "utf8"));
writeFileSync(root + "/runtime.json", JSON.stringify({ runtime }));
if (!existsSync(data + "/PG_VERSION")) {
  writeFileSync(root + "/pgpass", admin);
  run("initdb", [
    "-D",
    data,
    "--username=salonya_admin",
    "--encoding=UTF8",
    "--locale=C",
    "--auth=scram-sha-256",
    "--pwfile=" + root + "/pgpass",
  ]);
}
if (run("pg_ctl", ["-D", data, "status"], false) !== 0) {
  run("pg_ctl", [
    "-D",
    data,
    "-l",
    root + "/db.log",
    "-o",
    "-p 55437 -h 127.0.0.1",
    "-w",
    "start",
  ]);
}
const sql = postgres({
  host: "127.0.0.1",
  port: 55437,
  username: "salonya_admin",
  database: "postgres",
  password: admin,
  max: 1,
  onnotice: () => {},
});
try {
  await sql`create table if not exists public.local_migrations(name text primary key)`;
  await sql.begin(async (tx) => {
    for (const name of readdirSync("supabase/migrations")
      .filter((s) => s.endsWith(".sql"))
      .sort()) {
      if (
        (await tx`select 1 from public.local_migrations where name=${name}`)
          .length
      )
        continue;
      await tx.unsafe(readFileSync("supabase/migrations/" + name, "utf8"));
      await tx`insert into public.local_migrations values(${name})`;
      console.log("Aplicada", name);
    }
    if (
      (await tx`select 1 from pg_roles where rolname='salonya_runtime'`).length
    ) {
      if (!/^[0-9a-f]{48}$/.test(runtime)) throw Error("Clave local inválida");
      await tx.unsafe("alter role salonya_runtime password '" + runtime + "'");
      await tx.unsafe(readFileSync("supabase/seed.sql", "utf8"));
    }
  });
  console.log("PostgreSQL local listo en 127.0.0.1:55437");
} finally {
  await sql.end();
}
