import { expect, test } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import {
  fuenteSandbox,
  cobroSandbox,
  validarEvento,
  eventoSimulado,
} from "@/server/suscripciones/wompi";
const sha = (v: string) => createHash("sha256").update(v).digest("hex");
const orden = {
  reference: randomUUID(),
  transaction: "sim-" + randomUUID(),
  amount: 49900,
};
const secret = "prueba-local";
test("19 · payloads exclusivos de sandbox, aceptación, COP y firma de integridad", () => {
  const datos = {
    customer_email: "prueba@example.test",
    acceptance_token: "aceptacion",
    accept_personal_auth: "datos",
  };
  expect(fuenteSandbox({ ...datos, token: "tok_test_ficticio" })).toMatchObject(
    { type: "CARD", ...datos },
  );
  expect(() =>
    fuenteSandbox({ ...datos, token: "tok_prod_ficticio" }),
  ).toThrow();
  const cobro = cobroSandbox(
    {
      ...datos,
      reference: orden.reference,
      amount: orden.amount,
      payment_source_id: 123,
    },
    "test_integrity_ejemplo",
  );
  expect(cobro).toMatchObject({
    currency: "COP",
    amount_in_cents: 4990000,
    signature: sha(orden.reference + "4990000COPtest_integrity_ejemplo"),
    recurrent: true,
    payment_method: { installments: 1 },
    payment_source_id: 123,
  });
  expect(() =>
    cobroSandbox(
      {
        ...datos,
        reference: orden.reference,
        amount: 0.12,
        payment_source_id: 123,
      },
      "test_integrity_ejemplo",
    ),
  ).toThrow();
});
test("19 · checksum dinámico de Wompi, campos obligatorios y entorno", () => {
  const e = eventoSimulado(orden, "APPROVED", secret);
  expect(validarEvento(e, secret)).toEqual(e.data.transaction);
  expect(validarEvento(e, "distinto")).toBeNull();
  expect(validarEvento(e, secret, "00".repeat(32))).toBeNull();
  for (const bad of [
    { environment: "prod" },
    { event: "otro" },
    { timestamp: e.timestamp + 1 },
    { signature: { ...e.signature, properties: ["transaction.id"] } },
  ])
    expect(validarEvento({ ...e, ...bad }, secret)).toBeNull();
  for (const change of [
    { status: "DECLINED" },
    { currency: "USD" },
    { amount_in_cents: 1 },
  ])
    expect(
      validarEvento(
        { ...e, data: { transaction: { ...e.data.transaction, ...change } } },
        secret,
      ),
    ).toBeNull();
  e.signature.properties = [
    "transaction.amount_in_cents",
    "transaction.id",
    "transaction.status",
    "transaction.currency",
  ];
  e.signature.checksum = sha(
    "4990000" + orden.transaction + "APPROVEDCOP" + e.timestamp + secret,
  ).toUpperCase();
  expect(validarEvento(e, secret, e.signature.checksum)).toEqual(
    e.data.transaction,
  );
});

test("19 · cliente de pruebas sin red, respuesta mínima y sin reenvío por error", async () => {
  const { clienteSandbox } = await import("@/server/suscripciones/sandbox");
  const rutas: string[] = [];
  const aceptacion = {
    customer_email: "ejemplo@example.test",
    acceptance_token: "acepto",
    accept_personal_auth: "acepto",
  };
  const cliente = clienteSandbox(
    { privada: "prv_test_ejemplo", integridad: "test_integrity_ejemplo" },
    async (req) => {
      rutas.push(req.url);
      expect(req.redirect).toBe("error");
      expect(req.headers.get("authorization")).toBe("Bearer prv_test_ejemplo");
      if (req.url.endsWith("/payment_sources"))
        return Response.json({
          data: { id: 123, status: "AVAILABLE", type: "CARD", public_data: {} },
        });
      const body = await req.json();
      return Response.json({
        data: {
          ...body,
          id: "tx-ficticia",
          status: "PENDING",
          amount_in_cents: rutas.length > 2 ? 1 : 4990000,
        },
      });
    },
  );
  const id = await cliente.registrar({
    ...aceptacion,
    token: "tok_test_ficticio",
  });
  const solicitud = {
    ...aceptacion,
    reference: orden.reference,
    amount: 49900,
    payment_source_id: id,
  };
  expect(await cliente.cobrar(solicitud)).toEqual({
    id: "tx-ficticia",
    status: "PENDING",
  });
  await expect(
    cliente.cobrar({ ...solicitud, reference: randomUUID() }),
  ).rejects.toThrow("conciliar");
  expect(rutas).toEqual([
    "https://sandbox.wompi.co/v1/payment_sources",
    "https://sandbox.wompi.co/v1/transactions",
    "https://sandbox.wompi.co/v1/transactions",
  ]);
});
