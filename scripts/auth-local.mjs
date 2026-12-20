import { spawn, execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, openSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import postgres from "postgres";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (
  process.env.DATABASE_URL ||
  process.env.VERCEL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL
)
  throw Error("Auth local requiere la base de prueba de SalonYa");
const root = resolve(".local");
const exe = resolve(root, "supabase-auth.exe");
const url = "http://127.0.0.1:55438";
const app = "http://127.0.0.1:3017";
const random = () => randomBytes(32).toString("hex");
const settings = root + "/auth-secrets.json";
if (!existsSync(exe))
  execFileSync(
    "powershell.exe",
    ["-NoProfile", "-File", "scripts/build-auth.ps1"],
    { stdio: "inherit", windowsHide: true },
  );
if (!existsSync(settings))
  writeFileSync(settings, JSON.stringify({ auth: random(), jwt: random() }), {
    flag: "wx",
  });
const { auth, jwt } = JSON.parse(readFileSync(settings, "utf8"));
if (![auth, jwt].every((v) => /^[a-f0-9]{64}$/.test(v)))
  throw Error("Configuración local inválida");
const admin = postgres({
  host: "127.0.0.1",
  port: 55437,
  database: "postgres",
  username: "salonya_admin",
  password: JSON.parse(readFileSync(root + "/secrets.json", "utf8")).admin,
  max: 1,
  onnotice: () => {},
});
const health = async () =>
  fetch(url + "/health", { signal: AbortSignal.timeout(1500) })
    .then((r) => r.json())
    .then((r) => r.name === "GoTrue")
    .catch(() => false);
try {
  if (!(await health())) {
    await admin.begin(async (tx) => {
      // La migración de permisos de GoTrue espera el nombre de rol de Supabase.
      if (!(await tx`select 1 from pg_roles where rolname='postgres'`).length)
        await tx`create role postgres nologin noinherit nobypassrls`;
      if (
        !(await tx`select 1 from pg_roles where rolname='salonya_auth'`).length
      )
        await tx`create role salonya_auth login noinherit nobypassrls`;
      await tx.unsafe("alter role salonya_auth password '" + auth + "'");
      await tx`create schema if not exists auth authorization salonya_auth`;
      await tx`alter role salonya_auth set search_path to auth`;
    });
    const log = openSync(root + "/auth.log", "a");
    const child = spawn(exe, [], {
      cwd: root,
      detached: true,
      windowsHide: true,
      stdio: ["ignore", log, log],
      env: {
        SystemRoot: process.env.SystemRoot,
        TEMP: process.env.TEMP,
        TMP: process.env.TMP,
        GOTRUE_API_HOST: "127.0.0.1",
        PORT: "55438",
        API_EXTERNAL_URL: url,
        GOTRUE_SITE_URL: app,
        GOTRUE_URI_ALLOW_LIST: app + "/auth/callback",
        DB_NAMESPACE: "auth",
        GOTRUE_DB_DRIVER: "postgres",
        DATABASE_URL:
          "postgres://salonya_auth:" +
          auth +
          "@127.0.0.1:55437/postgres?sslmode=disable",
        GOTRUE_JWT_SECRET: jwt,
        GOTRUE_JWT_AUD: "authenticated",
        GOTRUE_JWT_DEFAULT_GROUP_NAME: "authenticated",
        GOTRUE_PASSWORD_MIN_LENGTH: "10",
        GOTRUE_EXTERNAL_EMAIL_ENABLED: "true",
        GOTRUE_MAILER_AUTOCONFIRM: "true",
        GOTRUE_LOG_LEVEL: "error",
        GOTRUE_SMTP_HOST: "127.0.0.1",
        GOTRUE_SMTP_PORT: "1",
      },
    });
    child.unref();
    writeFileSync(root + "/auth.pid", String(child.pid));
    for (let i = 0; i < 60 && child.exitCode === null && !(await health()); i++)
      await sleep(250);
    if (!(await health()))
      throw Error("Auth no inició. Consulta .local/auth.log");
  }
  const path = root + "/demo-auth.json";
  if (!existsSync(path))
    writeFileSync(
      path,
      JSON.stringify({
        email: "demo-" + randomUUID() + "@example.test",
        password: random(),
      }),
      { flag: "wx" },
    );
  const credentials = readFileSync(path, "utf8");
  const options = {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: credentials,
  };
  const account =
    await admin`select id from auth.users where email=${JSON.parse(credentials).email}`;
  const login = await fetch(
    url + (account.length ? "/token?grant_type=password" : "/signup"),
    options,
  );
  if (!login.ok) throw Error("No se pudo validar la identidad de demostración");
  const { user, access_token } = await login.json();
  await fetch(url + "/logout?scope=local", {
    method: "POST",
    headers: { Authorization: "Bearer " + access_token },
  });
  const found =
    await admin`select id from auth.users where id=${user.id} and email=${JSON.parse(credentials).email}`;
  if (!found.length)
    throw Error("La identidad de prueba no pertenece a esta instalación");
  await admin`insert into salon.members(business_id,user_id,role,display_name) select id,${user.id},'owner','Demo de Divinas' from salon.businesses where slug='divinas-salon' on conflict(business_id,user_id) do nothing`;
  console.log("Supabase Auth listo en " + url);
} finally {
  await admin.end();
}
