"use server";
import { acceso } from "@/server/auth/sesion";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { withTenant } from "@/server/db";
export async function actualizar(data: FormData) {
  const { user, business_id } = await acceso(["owner", "manager"]);
  const id = z.uuid().parse(data.get("id"));
  const action = z
    .enum([
      "cash",
      "card",
      "transfer",
      "nequi",
      "cancelled",
      "no_show",
      "completed",
    ])
    .parse(data.get("action"));
  const product = z
    .uuid()
    .nullable()
    .parse(data.get("product") || null);
  const [result] = await withTenant(user, business_id, (tx) =>
    tx.execute(
      sql`select salon.close_visit(${business_id},${id},${action},${product}) ok`,
    ),
  );
  if (!result.ok) redirect("/agenda?error=estado");
  revalidatePath("/agenda");
}
export async function jornada(data: FormData) {
  const { user, business_id } = await acceso(["owner"]);
  const id = z.uuid().parse(data.get("id"));
  const act = data.get("kind");
  const result = await withTenant(user, business_id, async (tx) => {
    if (act === "remove")
      return tx.execute(
        sql`delete from salon.time_off where id=${id} returning true as ok`,
      );
    if (act === "hours") {
      const day = z.coerce.number().int().min(0).max(6).parse(data.get("day"));
      const hour = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
      return tx.execute(
        sql`select salon.schedule(${business_id},${id},${day},${hour.parse(data.get("start"))},${hour.parse(data.get("end"))}) ok`,
      );
    }
    const date = z.iso.datetime({ local: true }).refine((v) => v.length === 16);
    return tx.execute(
      sql`select salon.block_time(${business_id},${id},${date.parse(data.get("start")) + "-05:00"},${date.parse(data.get("end")) + "-05:00"}) ok`,
    );
  });
  revalidatePath("/agenda");
  redirect("/agenda?tab=Equipo&" + (result[0]?.ok ? "saved=1" : "error=hora"));
}
