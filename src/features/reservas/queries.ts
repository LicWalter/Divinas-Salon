import { sql } from "drizzle-orm";
import { withPublic } from "@/server/db";
import type { Catalogo } from "./index";

export async function leerCatalogo(slug: string) {
  const [row] = await withPublic((tx) =>
    tx.execute<{ result: Catalogo | null }>(
      sql`select salon.catalog(${slug}) as result`,
    ),
  );
  if (!row?.result) return null;
  const { team, services } = row.result;
  return { team, services };
}
