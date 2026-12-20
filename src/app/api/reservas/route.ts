import { acceso } from "@/server/auth/sesion";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { createHash } from "node:crypto";
import { withPublic, withTenant, local } from "@/server/db";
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
    Number(req.headers.get("content-length")) > 8192
  )
    return error(400);
  const raw = await req.text();
  if (Buffer.byteLength(raw) > 8192) return error(400);
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return error(400);
  }
  const meta = z
    .object({
      slug: z
        .string()
        .min(3)
        .max(48)
        .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
        .default("divinas-salon"),
      manual: z.boolean().default(false),
    })
    .passthrough()
    .safeParse(input);
  if (!meta.success) return error(400);
  const { slug, manual, ...body } = meta.data;
  const actor = manual ? await acceso(["owner", "manager"]) : null;
  if (actor && actor.slug !== slug) return error(403);
  const accesoDB: typeof withPublic = actor
    ? (fn) => withTenant(actor.user, actor.business_id, fn)
    : withPublic;
  try {
    if (body?.action === "slots") {
      const data = consulta.safeParse(body);
      if (!data.success) return error(400);
      const { items, day } = data.data;
      const rows = await accesoDB((tx) =>
        tx.execute<{ slot: string; assigned: string[] }>(
          sql`select slot,assigned from salon.slot_options(${slug},${JSON.stringify(items)}::jsonb,${day}::date)`,
        ),
      );
      return Response.json({
        slots: rows.map((r) => ({
          time: new Date(r.slot).toISOString(),
          assigned: r.assigned,
        })),
      });
    }
    if (body?.action === "detail") {
      const data = z
        .strictObject({
          action: z.literal("detail"),
          token: z.uuid(),
          day: z.iso.date(),
        })
        .safeParse(body);
      if (!data.success) return error(400);
      const [result] = await withPublic((tx) =>
        tx.execute(
          sql`select salon.visit(${slug},${hash(data.data.token)},${data.data.day}) data`,
        ),
      );
      return result.data
        ? Response.json(result.data, {
            headers: { "Cache-Control": "private, no-store" },
          })
        : error(404);
    }
    if (body?.action === "manage") {
      const data = cambio.safeParse(body);
      if (!data.success) return error(400);
      const [r] = await withPublic((tx) =>
        tx.execute<{ ok: boolean }>(
          sql`select salon.manage(${slug},${hash(data.data.token)},${data.data.time}) as ok`,
        ),
      );
      return r.ok ? Response.json({ ok: true }) : error(409);
    }
    const data = nuevaCita.safeParse(body);
    if (!data.success) return error(400);
    const {
      items,
      time,
      phone,
      name,
      consent,
      key,
      token,
      reminders,
      email,
      challenge,
    } = data.data;
    const secret = process.env.TURNSTILE_SECRET_KEY;
    if (!manual && (secret || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY)) {
      if (!secret || !challenge) return error(403);
      const verify = await fetch(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        {
          method: "POST",
          body: new URLSearchParams({ secret, response: challenge }),
          signal: AbortSignal.timeout(5000),
        },
      );
      const result = await verify.json();
      if (
        !verify.ok ||
        !result.success ||
        result.action !== "booking" ||
        result.hostname !== host.split(":")[0]
      )
        return error(403);
    }
    const [r] = await accesoDB((tx) =>
      tx.execute<{ id: string | null }>(
        sql`select salon.book(${slug},${JSON.stringify(items)}::jsonb,${time},${name},${phone},${consent},${key},${hash(token)},${hash(slug + ":" + (actor?.user ?? "loopback"))},${reminders},${email ?? null}) id`,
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
