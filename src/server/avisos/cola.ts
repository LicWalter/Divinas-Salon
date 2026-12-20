import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { local, withWorker } from "@/server/db";
import {
  validar,
  preparar,
  type Aviso,
  type Fuente,
  type Evento,
} from "./canales";
export async function verificar(req: Request, fuente: Fuente) {
  if (
    !local() ||
    !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.get("host") ?? "") ||
    Number(req.headers.get("content-length")) > 131072
  )
    return null;
  const raw = await req.text();
  if (Buffer.byteLength(raw) > 131072) return null;
  const key = readFileSync(".local/jobs.key", "utf8");
  const secret =
    fuente === "cron"
      ? key
      : fuente === "meta"
        ? process.env.META_APP_SECRET || "meta-" + key
        : process.env.RESEND_WEBHOOK_SECRET ||
          "whsec_" + Buffer.from("resend-" + key).toString("base64");
  return validar(fuente, req.headers, raw, secret) ? JSON.parse(raw) : null;
}
export async function registrar(source: Fuente, events: Evento[]) {
  return withWorker(async (tx) => {
    let count = 0;
    for (const event of events) {
      const [r] = await tx.execute(
        sql`select salon.record_event(${source},${event.id}) ok`,
      );
      if (!r.ok) continue;
      if (event.delivery)
        await tx.execute(
          sql`select salon.receive_answer(${event.delivery},${event.phone},${event.answer})`,
        );
      count++;
    }
    return count;
  });
}
export async function simular(scope?: string, fallo = false) {
  const batch = await withWorker((tx) =>
    tx.execute<Aviso>(sql`select * from salon.take_due(25,${scope ?? null})`),
  );
  let simulados = 0,
    fallidos = 0;
  for (const aviso of batch) {
    let ok = false;
    try {
      const payload = preparar(aviso);
      ok = Boolean(payload.body) && !(fallo && aviso.channel === "whatsapp");
    } catch {
      ok = false;
    }
    const [r] = await withWorker((tx) =>
      tx.execute(sql`select salon.finish_job(${aviso.lease},${ok}) ok`),
    );
    if (r.ok) {
      if (ok) simulados++;
      else fallidos++;
    }
  }
  return { simulados, fallidos, omitidos: batch.length - simulados - fallidos };
}
