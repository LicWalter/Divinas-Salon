import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { local, withWorker } from "@/server/db";
import {
  validarEvento,
  eventoSimulado,
  type Orden,
  type Resultado,
} from "./wompi";

export type Accion =
  | ({ result: "pending" } & Orden)
  | { result: "ok" | "stale" | "invalid" | "denied" | "idle" };
export const entornoLocal = (host: string | null) =>
  local() && /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host ?? "");
function clave() {
  if (!local()) throw Error("Simulación desactivada");
  return "wompi-local-" + readFileSync(".local/jobs.key", "utf8");
}
export async function recibir(input: unknown, header?: string | null) {
  const t = validarEvento(input, clave(), header);
  if (!t || !t.id.startsWith("sim-")) return "unauthorized";
  const [r] = await withWorker((tx) =>
    tx.execute<{ result: string }>(
      sql`select salon.apply_subscription_event(${t.reference},${t.id},${t.amount_in_cents},${t.currency},${t.status}) result`,
    ),
  );
  return r.result;
}
export async function responder(o: Orden, status: Resultado) {
  return recibir(eventoSimulado(o, status, clave()));
}
export async function procesar(scope?: string, fallo = false) {
  if (!local()) throw Error("Simulación desactivada");
  const batch = await withWorker((tx) =>
    tx.execute<{ id: string }>(
      sql`select salon.due_subscriptions(${scope ?? null}) id`,
    ),
  );
  let aprobados = 0,
    rechazados = 0,
    vencidos = 0;
  for (const { id } of batch) {
    const [{ data }] = await withWorker((tx) =>
      tx.execute<{ data: Accion }>(
        sql`select salon.next_subscription(${id}) data`,
      ),
    );
    if (data.result === "ok") vencidos++;
    if (data.result === "pending") {
      const result = await responder(data, fallo ? "DECLINED" : "APPROVED");
      if (result === "applied") {
        if (fallo) rechazados++;
        else aprobados++;
      }
    }
  }
  return { aprobados, rechazados, vencidos };
}
