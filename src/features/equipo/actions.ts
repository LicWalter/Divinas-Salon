"use server";
import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { acceso } from "@/server/auth/sesion";
import { withTenant } from "@/server/db";
import { operacion, type Cambio } from "./modelo";
const errores: Record<string, string> = {
  limit: "No hay cupos disponibles en el plan.",
  account: "La cuenta ya tiene acceso activo a un salón.",
  appointments:
    "Tiene citas confirmadas pendientes. Resuélvelas en Agenda antes de desactivar su cuenta.",
  stale:
    "El equipo cambió. Recarga la página para ver la versión más reciente.",
  invalid:
    "Revisa los servicios y sus tarifas. El anticipo no puede superar la tarifa individual.",
};
export async function gestionar(cambio: Cambio) {
  const { user, business_id: b, slug } = await acceso(["owner"]);
  const datos = operacion.safeParse(cambio);
  if (!datos.success)
    return "Revisa el nombre, las tarifas en pesos enteros y los porcentajes de 0 a 100 con hasta dos decimales.";
  const d = datos.data;
  const consulta =
    d.tipo === "revocar"
      ? sql`select case when salon.revoke_invite(${b},${d.id}) then 'ok' else 'stale' end result`
      : d.tipo === "estado"
        ? sql`select salon.set_member_active(${b},${d.id},${d.active},${d.revision}) result`
        : sql`select salon.save_member(${b},${d.id},${d.revision},${d.nombre},${d.base},${JSON.stringify(d.servicios)}::jsonb) result`;
  try {
    const [row] = await withTenant(user, b, (tx) =>
      tx.execute<{ result: string }>(consulta),
    );
    if (row.result !== "ok") return errores[row.result] ?? errores.invalid;
  } catch {
    return "No se pudo guardar el cambio. Revisa tu conexión y vuelve a intentar.";
  }
  revalidatePath("/agenda");
  if (slug === "divinas-salon") {
    revalidatePath("/");
    revalidatePath("/divinas-salon");
  }
  return null;
}
