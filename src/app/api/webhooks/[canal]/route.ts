import { verificar, registrar } from "@/server/avisos/cola";
import { extraerEventos } from "@/server/avisos/canales";
import { local } from "@/server/db";
import { z } from "zod";
type Context = { params: Promise<{ canal: string }> };
export async function POST(req: Request, { params }: Context) {
  const { canal } = await params;
  if (canal !== "whatsapp" && canal !== "resend")
    return new Response(null, { status: 404 });
  const source = canal === "whatsapp" ? "meta" : "resend";
  try {
    const data = await verificar(req, source);
    if (!data) return new Response(null, { status: 401 });
    const events =
      source === "meta"
        ? extraerEventos(data)
        : [
            {
              id: z.string().min(1).max(200).parse(req.headers.get("svix-id")),
            },
          ];
    return Response.json({ procesados: await registrar(source, events) });
  } catch (e) {
    return new Response(null, {
      status: e instanceof z.ZodError || e instanceof SyntaxError ? 400 : 503,
    });
  }
}
export async function GET(req: Request, { params }: Context) {
  const q = new URL(req.url).searchParams;
  if (
    !local() ||
    (await params).canal !== "whatsapp" ||
    !process.env.META_VERIFY_TOKEN ||
    q.get("hub.mode") !== "subscribe" ||
    q.get("hub.verify_token") !== process.env.META_VERIFY_TOKEN
  )
    return new Response(null, { status: 403 });
  return new Response(q.get("hub.challenge"), {
    headers: { "Content-Type": "text/plain" },
  });
}
