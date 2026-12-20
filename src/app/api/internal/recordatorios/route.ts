import { z } from "zod";
import { verificar, registrar, simular } from "@/server/avisos/cola";
export async function POST(req: Request) {
  try {
    const run = z
      .strictObject({
        id: z.uuid(),
        scope: z.uuid().optional(),
        fallo: z.boolean().optional(),
      })
      .safeParse(await verificar(req, "cron"));
    if (!run.success) return new Response(null, { status: 401 });
    if (!(await registrar("cron", [{ id: run.data.id }])))
      return new Response(null, { status: 409 });
    return Response.json(await simular(run.data.scope, run.data.fallo));
  } catch {
    return new Response(null, { status: 503 });
  }
}
