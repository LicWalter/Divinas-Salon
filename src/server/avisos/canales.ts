import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { hora, zona } from "@/lib/fechas";

export type Aviso = {
  lease: string;
  delivery_id: string;
  channel: "whatsapp" | "email";
  kind: "confirmation" | "h24" | "h2";
  recipient: string;
  salon_name: string;
  starts_at: string;
};
export type Fuente = "meta" | "resend" | "cron";
export function validar(
  source: Fuente,
  headers: Headers,
  raw: string,
  secret: string,
) {
  if (!secret) return false;
  const igual = (firma: string, original: string) => {
    const a = Buffer.from(firma),
      b = Buffer.from(original);
    return a.length === b.length && timingSafeEqual(a, b);
  };
  const firma = (text: string) =>
    createHmac("sha256", secret).update(text).digest("hex");
  if (source === "meta")
    return igual(
      headers.get("x-hub-signature-256") ?? "",
      "sha256=" + firma(raw),
    );
  const ts =
    headers.get(source === "cron" ? "x-timestamp" : "svix-timestamp") ?? "";
  if (
    !/^\d{10}$/.test(ts) ||
    Math.abs(Math.floor(Date.now() / 1000) - Number(ts)) > 300
  )
    return false;
  if (source === "cron")
    return igual(headers.get("x-signature") ?? "", firma(ts + "." + raw));
  const id = headers.get("svix-id");
  if (!id || !secret.startsWith("whsec_")) return false;
  const mac = createHmac("sha256", Buffer.from(secret.slice(6), "base64"))
    .update(id + "." + ts + "." + raw)
    .digest("base64");
  return (headers.get("svix-signature") ?? "")
    .split(" ")
    .some((value) => igual(value, "v1," + mac));
}
const id = z.string().min(1).max(200);
const lote = z.object({
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          value: z.object({
            messages: z
              .array(
                z.object({
                  id,
                  from: z.string().optional(),
                  button: z.object({ payload: z.string() }).optional(),
                }),
              )
              .optional(),
            statuses: z
              .array(z.object({ id, status: z.string().max(32) }))
              .optional(),
          }),
        }),
      ),
    }),
  ),
});
export type Evento = {
  id: string;
  delivery?: string;
  phone?: string;
  answer?: string;
};
export function extraerEventos(data: unknown) {
  const events: Evento[] = [];
  for (const entry of lote.parse(data).entry)
    for (const { value } of entry.changes) {
      for (const m of value.messages ?? []) {
        const [answer, delivery] = m.button?.payload.split(":") ?? [];
        if (
          (answer === "yes" || answer === "change") &&
          z.uuid().safeParse(delivery).success &&
          m.from?.match(/^573\d{9}$/)
        )
          events.push({ id: m.id, delivery, answer, phone: "+" + m.from });
        else events.push({ id: m.id });
      }
      for (const s of value.statuses ?? [])
        events.push({ id: s.id + ":" + s.status });
    }
  return events;
}
// Solo construye solicitudes. La simulación carece de transporte y de credenciales de envío.
export function preparar(a: Aviso) {
  const fecha = new Date(a.starts_at).toLocaleDateString("es-CO", {
    timeZone: zona,
    dateStyle: "long",
  });
  const cuando = fecha + " a las " + hora(a.starts_at) + " (Cali)";
  const titulo = {
    confirmation: "Cita confirmada",
    h24: "Tu cita de mañana",
    h2: "Tu cita en dos horas",
  }[a.kind];
  if (a.channel === "email")
    return {
      url: "https://api.resend.com/emails",
      headers: { "Idempotency-Key": a.delivery_id },
      body: {
        from: process.env.RESEND_FROM ?? "SalonYa <demo@example.test>",
        to: [a.recipient],
        subject: titulo,
        text:
          titulo +
          " en " +
          a.salon_name +
          " el " +
          cuando +
          ". Para hacer cambios usa el enlace privado de tu reserva.",
      },
    };
  const button = (index: string, key: string) => ({
    type: "button",
    sub_type: "quick_reply",
    index,
    parameters: [{ type: "payload", payload: key + ":" + a.delivery_id }],
  });
  return {
    url:
      "https://graph.facebook.com/" +
      (process.env.META_GRAPH_VERSION ?? "VERSION") +
      "/" +
      (process.env.META_PHONE_ID ?? "PHONE_ID") +
      "/messages",
    headers: {},
    body: {
      messaging_product: "whatsapp",
      to: a.recipient.slice(1),
      type: "template",
      template: {
        name: "salonya_" + a.kind,
        language: { code: "es_CO" },
        components: [
          {
            type: "body",
            parameters: [a.salon_name, cuando].map((text) => ({
              type: "text",
              text,
            })),
          },
          button("0", "yes"),
          button("1", "change"),
        ],
      },
    },
  };
}
