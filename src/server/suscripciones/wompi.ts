import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

// Contratos sin transporte. No se manejan datos de tarjeta ni llaves privadas.
export const sandbox = "https://sandbox.wompi.co/v1";
const aceptacion = z.object({
  customer_email: z.email(),
  acceptance_token: z.string().min(1),
  accept_personal_auth: z.string().min(1),
});
const sha = (value: string) => createHash("sha256").update(value).digest("hex");
export function fuenteSandbox(input: unknown) {
  const source = aceptacion
    .extend({ token: z.string().regex(/^tok_test_.+/) })
    .strict()
    .parse(input);
  return { ...source, type: "CARD" as const };
}
export function cobroSandbox(input: unknown, integrity: string) {
  const { amount, ...datos } = aceptacion
    .extend({
      amount: z.int().positive().max(2147483647),
      payment_source_id: z.int().positive(),
      reference: z.uuid(),
    })
    .strict()
    .parse(input);
  if (!/^test_integrity_.+/.test(integrity))
    throw Error("Se requiere integridad de pruebas");
  const amount_in_cents = amount * 100;
  return {
    ...datos,
    amount_in_cents,
    currency: "COP",
    recurrent: true,
    payment_method: { installments: 1 },
    signature: sha(datos.reference + amount_in_cents + "COP" + integrity),
  };
}

const resultado = z.enum([
  "APPROVED",
  "DECLINED",
  "ERROR",
  "PENDING",
  "VOIDED",
]);
export type Resultado = z.infer<typeof resultado>;
export type Orden = { reference: string; transaction: string; amount: number };
const obligatorias = [
  "transaction.id",
  "transaction.status",
  "transaction.amount_in_cents",
];
const trama = z.object({
  event: z.literal("transaction.updated"),
  environment: z.literal("test"),
  timestamp: z.int().positive(),
  data: z.object({
    transaction: z.object({
      id: z.string().min(1).max(128),
      status: resultado,
      amount_in_cents: z.int().positive(),
      currency: z.literal("COP"),
      reference: z.uuid(),
    }),
  }),
  signature: z.object({
    properties: z.array(z.string()).min(3).max(5),
    checksum: z.string().regex(/^[a-f0-9]{64}$/i),
  }),
});
function checksum(e: z.infer<typeof trama>, secret: string) {
  const t = e.data.transaction;
  const fields: Record<string, string | number> = {
    "transaction.id": t.id,
    "transaction.status": t.status,
    "transaction.amount_in_cents": t.amount_in_cents,
    "transaction.currency": t.currency,
    "transaction.reference": t.reference,
  };
  return sha(
    e.signature.properties.map((k) => fields[k]).join("") +
      e.timestamp +
      secret,
  );
}
export function validarEvento(
  input: unknown,
  secret: string,
  header?: string | null,
) {
  const evento = trama.safeParse(input);
  if (!evento.success || !secret) return null;
  const { properties, checksum: firma } = evento.data.signature;
  if (
    new Set(properties).size !== properties.length ||
    obligatorias.some((p) => !properties.includes(p)) ||
    properties.some(
      (p) =>
        ![
          ...obligatorias,
          "transaction.currency",
          "transaction.reference",
        ].includes(p),
    )
  )
    return null;
  const expected = Buffer.from(checksum(evento.data, secret), "hex");
  const match = (s: string) =>
    /^[a-f0-9]{64}$/i.test(s) &&
    timingSafeEqual(expected, Buffer.from(s, "hex"));
  return match(firma) && (header == null || match(header))
    ? evento.data.data.transaction
    : null;
}
export function eventoSimulado(o: Orden, status: Resultado, secret: string) {
  const e: z.infer<typeof trama> = {
    event: "transaction.updated",
    environment: "test",
    timestamp: Math.floor(Date.now() / 1000),
    data: {
      transaction: {
        id: o.transaction,
        status,
        amount_in_cents: o.amount * 100,
        currency: "COP",
        reference: o.reference,
      },
    },
    signature: { properties: [...obligatorias], checksum: "" },
  };
  e.signature.checksum = checksum(e, secret);
  return e;
}
