import { sql } from "drizzle-orm";
import { z } from "zod";
import { createHash } from "node:crypto";
import { withPublic, local } from "@/server/db";
import { nuevaCita, seleccion } from "@/features/reservas";
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const error = (status: number) => Response.json({ error: true }, { status });
const consulta = z.strictObject({
  action: z.literal("slots"),
  day: z.iso.date(),
  items: seleccion,
});
const cambio = z.strictObject({
  action: z.literal("manage"),
  token: z.uuid(),
  time: z.iso.datetime().nullable(),
});
export async function POST(req: Request) {
  const host = req.headers.get("host") ?? "";
  if (
    !local() ||
    !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
    req.headers.get("origin") !== "http://" + host
  )
    return error(403);
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 4096
  )
    return error(400);
  const body = await req.json().catch(() => null);
  try {
    if (body?.action === "slots") {
      const data = consulta.safeParse(body);
      if (!data.success) return error(400);
      const { items, day } = data.data;
      const rows = await withPublic((tx) =>
        tx.execute<{ slot: string;assigned:string[] }>(
          sql`select slot,assigned from salon.slot_options('divinas-salon',${JSON.stringify(items)}::jsonb,${day}::date)`,
        ),
      );
      return Response.json({
        slots: rows.map((r) => ({time:new Date(r.slot).toISOString(),assigned:r.assigned})),
      });
    }
    if (body?.action === "manage") {
      const data = cambio.safeParse(body);
      if (!data.success) return error(400);
      const [r] = await withPublic((tx) =>
        tx.execute<{ ok: boolean }>(
          sql`select salon.manage('divinas-salon',${hash(data.data.token)},${data.data.time}) as ok`,
        ),
      );
      return r.ok ? Response.json({ ok: true }) : error(409);
    }
    const data = nuevaCita.safeParse(body);
    if (!data.success) return error(400);
    const { items, time, phone, name, consent, key, token } = data.data;
    const [r] = await withPublic((tx) =>
      tx.execute<{ id: string | null }>(
        sql`select salon.book('divinas-salon',${JSON.stringify(items)}::jsonb,${time},${name},${phone},${consent},${key},${hash(token)},${hash("divinas-salon:local")}) id`,
      ),
    );
    if (!r.id) return error(429);
    return r.id.startsWith("00000000-0000-0000-0000-")
      ? error(409)
      : Response.json({ ok: true });
  } catch {
    return error(409);
  }
}
