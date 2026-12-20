import { acceso } from "@/server/auth/sesion";
import { withTenant, local } from "@/server/db";
import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import Link from "next/link";
async function configurar(form: FormData) {
  "use server";
  const { user, business_id: b, slug } = await acceso(["owner"]);
  const data = z
    .object({
      location: z.string().trim().max(160),
      intro: z.string().trim().max(200),
    })
    .safeParse(Object.fromEntries(form));
  if (!local() || !data.success) redirect("/agenda?tab=Servicios&error=ficha");
  const [r] = await withTenant(user, b, (tx) =>
    tx.execute(
      sql`select salon.configure_page(${b},${form.get("published") === "on"},${data.data.location},${data.data.intro}) ok`,
    ),
  );
  if (!r.ok) redirect("/agenda?tab=Servicios&error=ficha");
  revalidatePath("/" + slug);
  revalidatePath("/agenda");
  redirect("/agenda?tab=Servicios&ficha=lista");
}
export async function Publicacion({ resultado }: { resultado?: string }) {
  const { user, business_id, slug } = await acceso(["owner"]);
  if (!local() || slug === "divinas-salon") return null;
  const [b] = await withTenant(user, business_id, (tx) =>
    tx.execute<{
      catalog_published: boolean;
      address: string | null;
      introduction: string | null;
    }>(
      sql`select catalog_published,address,introduction from salon.businesses where id=${business_id}`,
    ),
  );
  return (
    <article>
      <details className="w-full" open={!!resultado}>
        <summary className="cursor-pointer font-semibold">
          Página del salón ·{" "}
          {b.catalog_published ? "Visible en este equipo" : "Privada"}
        </summary>
        <p>
          La galería usa las fotos de los servicios. Los horarios proceden de
          las jornadas. Usa solo datos de prueba.
        </p>
        {b.catalog_published && (
          <Link className="textLink" href={"/" + slug}>
            Ver /{slug}
          </Link>
        )}
        <form action={configurar}>
          <label className="flex-1 min-w-48">
            Dirección y ciudad
            <input
              name="location"
              maxLength={160}
              defaultValue={b.address ?? ""}
            />
          </label>
          <label className="flex-1 min-w-48">
            Presentación
            <input
              name="intro"
              maxLength={200}
              defaultValue={b.introduction ?? ""}
            />
          </label>
          <label>
            <input
              type="checkbox"
              name="published"
              defaultChecked={b.catalog_published}
            />{" "}
            Mostrar ficha local
          </label>
          <button className="outline">Guardar ficha</button>
        </form>
        {resultado === "lista" && <p role="status">Ficha actualizada.</p>}
      </details>
    </article>
  );
}
