"use server";

import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { z } from "zod";
import { acceso } from "@/server/auth/sesion";
import { withTenant } from "@/server/db";
import { datosServicio, idServicio, limiteFoto } from "./modelo";

const registro = z.strictObject({
  id: idServicio,
  revision: z.int().positive(),
});
const operacion = z.discriminatedUnion("tipo", [
  z.strictObject({ tipo: z.literal("crear") }),
  registro.extend({ tipo: z.literal("editar") }),
  registro.extend({ tipo: z.literal("estado"), activo: z.boolean() }),
]);

async function miniatura(file: File) {
  if (file.size > limiteFoto) throw Error();
  const data = Buffer.from(await file.arrayBuffer());
  const foto = sharp(data, { limitInputPixels: 16000000 });
  const meta = await foto.metadata();
  if (!["jpeg", "png", "webp"].includes(meta.format) || (meta.pages ?? 1) > 1)
    throw Error();
  const webp = await foto
    .rotate()
    .resize(288, 288)
    .webp({ quality: 78 })
    .toBuffer();
  if (webp.length > 67500) throw Error();
  return webp.toString("base64");
}

export async function guardarServicio(
  accion: z.infer<typeof operacion>,
  form?: FormData,
) {
  const { user, business_id: salon, slug } = await acceso(["owner"]);
  const op = operacion.safeParse(accion);
  if (!op.success) return "Revisa el servicio y vuelve a intentarlo.";
  const a = op.data;
  let cambio;
  if (a.tipo === "estado") {
    cambio = sql`update salon.services set is_active=${a.activo} where business_id=${salon} and id=${a.id} and revision=${a.revision}`;
  } else {
    if (!(form instanceof FormData)) return "Faltan los datos del servicio.";
    const entrada = datosServicio.safeParse({
      name: form.get("name"),
      category: form.get("category"),
      description: form.get("description"),
      price: form.get("price"),
      duration: form.get("duration"),
      deposit: form.get("deposit"),
      order: form.get("order"),
      consult: form.has("consult"),
    });
    if (!entrada.success) return entrada.error.issues[0].message;
    const d = entrada.data;
    const archivo = form.get("photo");
    let foto: string | null | undefined = form.has("removePhoto")
      ? null
      : undefined;
    if (archivo instanceof File && archivo.size) {
      try {
        foto = await miniatura(archivo);
      } catch {
        return "Elige una foto JPG, PNG o WebP de hasta 800 KB y 16 megapíxeles.";
      }
    }
    cambio =
      a.tipo === "crear"
        ? sql`insert into salon.services(business_id,id,name,category,description,price_cop,duration_min,deposit_cop,online_bookable,sort_order,photo_webp)
 values(${salon},${randomUUID()},${d.name},${d.category},${d.description},${d.price},${d.duration},${d.deposit},${!d.consult},${d.order},${foto ?? null})`
        : sql`update salon.services set name=${d.name},category=${d.category},description=${d.description},
 price_cop=${d.price},duration_min=${d.duration},deposit_cop=${d.deposit},online_bookable=${!d.consult},
 sort_order=${d.order}${foto === undefined ? sql`` : sql`,photo_webp=${foto}`}
 where business_id=${salon} and id=${a.id} and revision=${a.revision}`;
  }
  try {
    const rows = await withTenant(user, salon, async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${salon}::text,0))`,
      );
      return tx.execute(sql`${cambio} returning id`);
    });
    if (!rows.length)
      return "El servicio cambió en otra sesión. Recarga la página antes de editar.";
  } catch (error) {
    if (
      error instanceof Error &&
      (error.cause as { constraint_name?: string })?.constraint_name ===
        "assigned_price"
    )
      return "El anticipo supera la tarifa de una profesional. Revisa las tarifas en Equipo.";
    if (
      error instanceof Error &&
      (error.cause as { code?: string })?.code === "23505"
    )
      return "Ya existe un servicio con ese nombre en la categoría. Revisa también los inactivos.";
    return "No se pudo guardar. Revisa la conexión y vuelve a intentarlo.";
  }
  revalidatePath("/agenda");
  if (slug === "divinas-salon") {
    revalidatePath("/");
    revalidatePath("/divinas-salon");
  }
  return null;
}
