"use server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { acceso } from "@/server/auth/sesion";
import { withTenant } from "@/server/db";
import {
  entornoLocal,
  responder,
  type Accion,
} from "@/server/suscripciones/local";

const solicitud = z.strictObject({
  op: z.enum([
    "pro",
    "plus",
    "free",
    "trial",
    "renew",
    "retry",
    "cancel",
    "resume",
    "expire",
    "resolve",
  ]),
  rev: z.int().nonnegative(),
  outcome: z.enum(["APPROVED", "DECLINED", "PENDING", "VOIDED"]),
});
export async function actualizar(input: unknown) {
  const { user, business_id: b } = await acceso(["owner"]);
  const req = solicitud.safeParse(input);
  if (!req.success || !entornoLocal((await headers()).get("host")))
    return "invalid";
  const { op, rev, outcome } = req.data;
  try {
    const [{ data }] = await withTenant(user, b, async (tx) => {
      await tx.execute(sql`select set_config('app.simulation','on',true)`);
      return tx.execute<{ data: Accion }>(
        sql`select salon.subscription_action(${b},${op},${rev}) data`,
      );
    });
    if (data.result === "pending" && outcome !== "PENDING") {
      const result = await responder(data, outcome);
      if (result !== "applied" && result !== "duplicate") return "stale";
    }
    return data.result === "pending" ? outcome : data.result;
  } catch {
    return "error";
  } finally {
    revalidatePath("/agenda");
  }
}
