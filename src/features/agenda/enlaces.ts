"use server";
import { randomUUID, createHash } from "node:crypto";
import { withTenant } from "@/server/db";
import { acceso } from "@/server/auth/sesion";
import { sql } from "drizzle-orm";
import { z } from "zod";
export async function cambiarEnlace(id: string, crear: boolean) {
  const a = await acceso(["owner", "manager"]);
  if (!z.uuid().safeParse(id).success || typeof crear !== "boolean")
    return null;
  const token = crear ? randomUUID() : "";
  const hash = crear ? createHash("sha256").update(token).digest("hex") : null;
  const [r] = await withTenant(a.user, a.business_id, (tx) =>
    tx.execute(sql`select salon.reset_link(${a.business_id},${id},${hash}) ok`),
  );
  return r.ok ? token : null;
}
