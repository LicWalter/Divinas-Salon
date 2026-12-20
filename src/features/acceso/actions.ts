"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { readFileSync } from "node:fs";
import { randomBytes, createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { auth, acceso, identidad, membresia } from "@/server/auth/sesion";
import { localAuth, googleActivo, callback } from "@/server/auth/config";
import { withTenant } from "@/server/db";
import { cuenta, negocio, codigo, persona } from "./reglas";
const digest = (code: string) =>
  createHash("sha256").update(code).digest("hex");
export async function autenticar(data: FormData) {
  const registro = data.get("mode") === "signup";
  const base = registro ? "/registro" : "/login";
  const input = cuenta.safeParse({
    email: String(data.get("email")).trim().toLowerCase(),
    password: data.get("password"),
  });
  if (!input.success) redirect(base + "?error=datos");
  const api = await auth(true);
  const result = registro
    ? await api.signUp({
        ...input.data,
        options: { emailRedirectTo: callback() },
      })
    : await api.signInWithPassword(input.data);
  if (result.error)
    redirect(
      base +
        "?error=" +
        (result.error.status === 429
          ? "limite"
          : result.error.status === 0
            ? "conexion"
            : "cuenta"),
    );
  if (!result.data.session) redirect("/login?confirmar=1");
  redirect("/agenda");
}
export async function ingresarDemo() {
  if (!localAuth()) redirect("/login");
  const api = await auth(true);
  let ok = false;
  try {
    const { email, password } = JSON.parse(
      readFileSync(".local/demo-auth.json", "utf8"),
    );
    const { error } = await api.signInWithPassword({ email, password });
    ok = !error;
  } catch {}
  if (!ok) redirect("/login?error=conexion");
  redirect("/agenda");
}
export async function salir() {
  const api = await auth(true);
  const { error } = await api.signOut({ scope: "local" });
  if (error) redirect("/login?error=conexion");
  (await cookies()).delete("salonya_view");
  redirect("/login?salida=1");
}
export async function google() {
  if (!googleActivo()) redirect("/login");
  const api = await auth(true);
  const { data, error } = await api.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callback() },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}
export async function registrar(data: FormData) {
  const user = await identidad();
  if (await membresia(user)) redirect("/agenda");
  if (data.has("code")) {
    const person = persona.safeParse(data.get("person")),
      code = codigo.safeParse(data.get("code"));
    if (!person.success || !code.success)
      redirect("/onboarding?modo=unirme&error=codigo");
    const [r] = await withTenant(user, null, (tx) =>
      tx.execute(
        sql`select salon.join_business(${digest(code.data)},${person.data}) ok`,
      ),
    );
    if (!r.ok) redirect("/onboarding?modo=unirme&error=codigo");
  } else {
    const input = negocio.safeParse(Object.fromEntries(data));
    if (!input.success) redirect("/onboarding?error=datos");
    const { person, title, slug } = input.data;
    const [r] = await withTenant(user, null, (tx) =>
      tx.execute(
        sql`select salon.register_business(${title},${slug},${person}) id`,
      ),
    );
    if (!r.id) redirect("/onboarding?error=slug");
  }
  redirect("/agenda");
}
export async function invitar(
  _: { id: string; code: string } | null,
  data: FormData,
) {
  const { user, business_id, slug } = await acceso(["owner"]);
  const role = data.get("role");
  if ((role !== "stylist" && role !== "manager") || slug === "divinas-salon")
    return null;
  const code = randomBytes(16).toString("hex");
  const id = await withTenant(user, business_id, async (tx) => {
    const [r] = await tx.execute<{ id: string | null }>(
      sql`select salon.invite_member(${role},${digest(code)}) id`,
    );
    return r.id;
  }).catch(() => null);
  revalidatePath("/agenda");
  return id ? { id, code } : null;
}
