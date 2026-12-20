import Link from "next/link";
import { notFound } from "next/navigation";
import { reservados } from "@/features/acceso/reglas";
import { Ficha } from "@/features/reservas/Ficha";
import { leerCatalogo } from "@/features/reservas/queries";
import { fecha } from "@/lib/fechas";
import { sql } from "drizzle-orm";
import { withPublic, local } from "@/server/db";
export const dynamic = "force-dynamic";
export const metadata = { title: "Servicios y reservas · SalonYa" };
export default async function Salon({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!local() || reservados.has(slug) || !/^[a-z0-9-]{3,48}$/.test(slug))
    notFound();
  const page = await withPublic((tx) =>
    tx.execute<{
      page: {
        name: string;
        address: string;
        intro: string;
        hours: Record<string, string>;
      } | null;
    }>(sql`select salon.public_page(${slug}) page`),
  ).catch(() => null);
  if (!page)
    return (
      <main className="miCita sheet">
        <h1>Agenda desconectada</h1>
        <p role="status">
          No pudimos consultar el salón. Comprueba la conexión local.
        </p>
        <Link className="outline" href={"/" + slug}>
          Reintentar
        </Link>
      </main>
    );
  const [data] = page;
  if (!data.page) notFound();
  const catalogo = await leerCatalogo(slug);
  if (!catalogo) notFound();
  const numero = process.env.WHATSAPP_NUMBER ?? "";
  return (
    <Ficha
      {...catalogo}
      today={fecha()}
      sinConexion={false}
      numero={/^573\d{9}$/.test(numero) ? numero : ""}
      negocio={{ slug, ...data.page }}
    />
  );
}
