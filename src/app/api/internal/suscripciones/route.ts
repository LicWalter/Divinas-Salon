import { z } from "zod";
import { verificar, registrar } from "@/server/avisos/cola";
import { procesar } from "@/server/suscripciones/local";
export async function POST(req: Request) {
  try {
    const run = z
      .strictObject({
        job: z.literal("subscriptions"),
        id: z.uuid(),
        scope: z.uuid().optional(),
        fallo: z.boolean(),
      })
      .safeParse(await verificar(req, "cron"));
    if (!run.success) return new Response(null, { status: 401 });
    if (!(await registrar("cron", [{ id: "subscriptions-" + run.data.id }])))
      return new Response(null, { status: 409 });
    return Response.json(await procesar(run.data.scope, run.data.fallo));
  } catch {
    return new Response(null, { status: 503 });
  }
}
