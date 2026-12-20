import { entornoLocal, recibir } from "@/server/suscripciones/local";
export async function POST(req: Request) {
  if (!entornoLocal(req.headers.get("host")))
    return new Response(null, { status: 404 });
  if (Number(req.headers.get("content-length")) > 32768)
    return new Response(null, { status: 413 });
  try {
    const raw = await req.text();
    if (Buffer.byteLength(raw) > 32768)
      return new Response(null, { status: 413 });
    const result = await recibir(
      JSON.parse(raw),
      req.headers.get("x-event-checksum"),
    );
    if (result === "unauthorized") return new Response(null, { status: 401 });
    if (result === "invalid") return new Response(null, { status: 422 });
    return Response.json({ result });
  } catch (error) {
    return new Response(null, {
      status: error instanceof SyntaxError ? 400 : 503,
    });
  }
}
