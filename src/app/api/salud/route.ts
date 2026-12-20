import { sql } from "drizzle-orm";
import { withPublic } from "@/server/db";
export async function GET() {
  const disponible = await withPublic(async (tx) => {
    await tx.execute(sql`select 1`);
    return true;
  }).catch(() => false);
  return Response.json(
    { estado: disponible ? "disponible" : "degradado" },
    {
      status: disponible ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
