"use server";
import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { acceso } from "@/server/auth/sesion";
import { withTenant } from "@/server/db";
import { cambio, type Cambio } from "./modelo";
const errores: Record<string, string> = {
  stale:
    "El horario cambió o la cuenta está inactiva. Recarga la página antes de volver a editar.",
  appointments:
    "Hay una cita confirmada en ese horario. Reprograma la cita o elige otro intervalo.",
  overlap: "El intervalo se cruza con otro turno o ausencia.",
  invalid: "Revisa los intervalos. La ausencia debe terminar en el futuro.",
};
export async function guardarJornada(input: Cambio) {
  const { user, business_id: b, slug } = await acceso(["owner"]);
  const validado = cambio.safeParse(input);
  if (!validado.success)
    return "Revisa las fechas y las horas de inicio y fin.";
  const d = validado.data;
  const query =
    d.tipo === "semana"
      ? sql`select salon.set_hours(${b},${d.member},${d.revision},${JSON.stringify(d.days)},${JSON.stringify(d.shifts)}) result`
      : sql`select salon.save_leave(${b},${d.member},${d.revision},${JSON.stringify(d.tipo === "quitar" ? { id: d.id, remove: true } : d.data)}) result`;
  try {
    const [row] = await withTenant(user, b, (tx) =>
      tx.execute<{ result: string }>(query),
    );
    if (row.result !== "ok") return errores[row.result] ?? errores.invalid;
  } catch {
    return "No se pudo guardar. Revisa la conexión y vuelve a intentarlo.";
  }
  revalidatePath("/agenda");
  if (slug === "divinas-salon") {
    revalidatePath("/");
    revalidatePath("/divinas-salon");
  }
  return null;
}
