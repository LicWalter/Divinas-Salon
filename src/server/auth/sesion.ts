import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { withTenant } from "@/server/db";
import { cliente, localAuth } from "./config";
import type { Rol } from "@/features/acceso/reglas";
export type Membresia = {
  user: string;
  business_id: string;
  name: string;
  slug: string;
  role: Rol;
  display_name: string;
  member_id: string;
};
export async function auth(writable = false) {
  if (
    localAuth() &&
    !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(
      (await headers()).get("host") ?? "",
    )
  )
    notFound();
  const jar = await cookies();
  return cliente({
    getAll: () => jar.getAll(),
    setAll: (values) => {
      if (writable)
        for (const { name, value, options } of values)
          jar.set(name, value, options);
    },
  }).auth;
}
export async function identidad() {
  const api = await auth();
  const {
    data: { user },
    error,
  } = await api.getUser();
  if (error || !user?.email_confirmed_at || user.is_anonymous)
    redirect("/login");
  return user.id;
}
export async function membresia(user: string): Promise<Membresia | null> {
  const [row] = await withTenant(user, null, (tx) =>
    tx.execute<Omit<Membresia, "user">>(
      sql`select * from salon.my_memberships() limit 1`,
    ),
  );
  return row ? { ...row, user } : null;
}
export async function acceso(roles?: Rol[]) {
  const actor = await membresia(await identidad());
  if (!actor) redirect("/onboarding");
  if (roles && !roles.includes(actor.role)) redirect("/agenda");
  return actor;
}
