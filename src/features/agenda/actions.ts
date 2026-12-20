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
