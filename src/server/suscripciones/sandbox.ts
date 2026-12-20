import { z } from "zod";
import { cobroSandbox, fuenteSandbox, sandbox } from "./wompi";

// Sin transporte por defecto. La aplicación local no instancia este cliente.
export function clienteSandbox(
  llaves: { privada: string; integridad: string },
  enviar: (request: Request) => Promise<Response>,
) {
  if (
    !/^prv_test_[\w-]+$/.test(llaves.privada) ||
    !/^test_integrity_[\w-]+$/.test(llaves.integridad)
  )
    throw Error("Se requieren llaves de pruebas");
  async function post(path: "transactions" | "payment_sources", body: unknown) {
    try {
      const response = await enviar(
        new Request(sandbox + "/" + path, {
          method: "POST",
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
          headers: {
            authorization: "Bearer " + llaves.privada,
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        }),
      );
      if (response.ok) return (await response.json())?.data;
    } catch {
      // Un fallo de red no demuestra que el proveedor haya descartado la solicitud.
    }
    return null;
  }
  return {
    async registrar(input: unknown) {
      const data = await post("payment_sources", fuenteSandbox(input));
      const source = z
        .object({
          type: z.literal("CARD"),
          status: z.literal("AVAILABLE"),
          id: z.int().positive(),
        })
        .safeParse(data);
      if (!source.success) throw Error("Fuente de prueba no disponible");
      return source.data.id;
    },
    async cobrar(input: unknown) {
      const payload = cobroSandbox(input, llaves.integridad);
      const data = await post("transactions", payload);
      const transaction = z
        .object({
          id: z.string().min(1).max(128),
          status: z.enum([
            "PENDING",
            "APPROVED",
            "DECLINED",
            "VOIDED",
            "ERROR",
          ]),
          reference: z.literal(payload.reference),
          currency: z.literal("COP"),
          amount_in_cents: z.literal(payload.amount_in_cents),
          payment_source_id: z.literal(payload.payment_source_id),
        })
        .safeParse(data);
      if (!transaction.success)
        throw Error("Es necesario conciliar la referencia antes de reintentar");
      const { id, status } = transaction.data;
      return { id, status };
    },
  };
}
