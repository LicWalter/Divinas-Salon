"use server";
import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { acceso } from "@/server/auth/sesion";
import { withTenant } from "@/server/db";
import { cierre, producto, venta } from "./modelo";

export async function guardarProducto(raw: unknown) {
  const { user, business_id: b } = await acceso(["owner"]);
  const data = producto.safeParse(raw);
  if (!data.success) return "Revisa el nombre, el precio y las existencias.";
  const p = data.data;
  const [r] = await withTenant(user, b, (tx) =>
    tx.execute(
      sql`select salon.save_product(${b},${p.id},${p.name},${p.price},${p.stock},${p.active},${p.revision}) ok`,
    ),
  );
  if (!r.ok)
    return "El nombre ya existe o el inventario cambió. Actualiza y revisa el producto.";
  revalidatePath("/agenda");
  return "";
}
export async function registrarPago(raw: unknown) {
  const { user, business_id: b } = await acceso(["owner", "manager"]);
  const data = venta.safeParse(raw);
  if (!data.success) return "Revisa cantidades y medios de pago.";
  const { id, cart, paid } = data.data;
  const [r] = await withTenant(user, b, (tx) =>
    tx.execute(
      sql`select salon.checkout(${b},${id},${JSON.stringify(cart)},${JSON.stringify(paid)}) result`,
    ),
  );
  if (r.result === "ok") {
    revalidatePath("/agenda");
    return "";
  }
  if (r.result === "closed") return "La caja de hoy está cerrada.";
  if (r.result === "stock")
    return "Cambió el inventario. Actualiza la agenda antes de continuar.";
  if (r.result === "amount")
    return "El pago debe coincidir con el total de la venta.";
  return "Esta cita ya se cobró o aún no figura como atendida.";
}
export async function cerrarCaja(raw: unknown) {
  const { user, business_id: b } = await acceso(["owner", "manager"]);
  const data = cierre.safeParse(raw);
  if (!data.success) return "Revisa los importes del cierre.";
  const [r] = await withTenant(user, b, (tx) =>
    tx.execute(
      sql`select salon.close_day(${b},${data.data.day},${JSON.stringify(data.data.counts)}) ok`,
    ),
  );
  if (!r.ok)
    return "Los importes cambiaron o la caja ya está cerrada. Actualiza y revisa los movimientos.";
  revalidatePath("/agenda");
  return "";
}
