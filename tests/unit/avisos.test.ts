import { test, expect } from "vitest";
import { createHmac, randomUUID } from "node:crypto";
import {
  preparar,
  validar,
  extraerEventos,
  type Aviso,
} from "@/server/avisos/canales";
const job: Aviso = {
  delivery_id: randomUUID(),
  lease: randomUUID(),
  recipient: "+573000000000",
  kind: "h24",
  channel: "whatsapp",
  salon_name: "Salón de prueba",
  starts_at: "2027-03-11T15:00:00Z",
};
test("Firmas, cuerpo original y ventana del programador", () => {
  const key = randomUUID(),
    now = Math.floor(Date.now() / 1000),
    body = '{"demo":true}';
  const firma = (s: string) =>
    createHmac("sha256", key).update(s).digest("hex");
  const headers = new Headers({
    "x-timestamp": String(now),
    "x-signature": firma(now + "." + body),
  });
  expect(validar("cron", headers, body, key)).toBe(true);
  expect(validar("cron", headers, body + " ", key)).toBe(false);
  headers.set("x-timestamp", String(now - 301));
  headers.set("x-signature", firma(now - 301 + "." + body));
  expect(validar("cron", headers, body, key)).toBe(false);
  expect(
    validar(
      "meta",
      new Headers({ "x-hub-signature-256": "sha256=" + firma(body) }),
      body,
      key,
    ),
  ).toBe(true);
  const svix = new Headers({
    "svix-id": "evt",
    "svix-timestamp": String(now),
    "svix-signature":
      "v1," +
      createHmac("sha256", key)
        .update("evt." + now + "." + body)
        .digest("base64"),
  });
  expect(
    validar(
      "resend",
      svix,
      body,
      "whsec_" + Buffer.from(key).toString("base64"),
    ),
  ).toBe(true);
  expect(
    validar(
      "resend",
      svix,
      body + "x",
      "whsec_" + Buffer.from(key).toString("base64"),
    ),
  ).toBe(false);
});
test("Solicitud de plantilla y respaldo sin hacer llamadas de red", () => {
  const meta = preparar(job);
  expect(meta.body).toMatchObject({
    template: {
      name: "salonya_h24",
      components: [{ type: "body" }, { type: "button" }, { type: "button" }],
    },
  });
  expect(JSON.stringify(meta.body)).toContain("10:00");
  const email = preparar({
    ...job,
    recipient: "cita@example.test",
    channel: "email",
  });
  expect(email.headers).toMatchObject({ "Idempotency-Key": job.delivery_id });
  expect(email.body).toMatchObject({ to: ["cita@example.test"] });
});
test("Solo identificadores de mensajes, estados y respuestas de Meta", () => {
  expect(
    extraerEventos({
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    id: "wamid.1",
                    from: "573000000000",
                    button: { payload: "yes:" + job.delivery_id },
                  },
                ],
                statuses: [{ id: "wamid.2", status: "delivered" }],
              },
            },
          ],
        },
      ],
    }),
  ).toEqual([
    {
      id: "wamid.1",
      answer: "yes",
      delivery: job.delivery_id,
      phone: "+573000000000",
    },
    { id: "wamid.2:delivered" },
  ]);
});
