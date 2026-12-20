import { notFound } from "next/navigation";
import { local } from "@/server/db";
import { fecha } from "@/lib/fechas";
import { Gestionar } from "@/features/reservas/Gestionar";
import { reservados } from "@/features/acceso/reglas";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Mi cita · SalonYa",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default async function Cita({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (
    !local() ||
    (slug !== "divinas-salon" && reservados.has(slug)) ||
    !/^[a-z0-9-]{3,48}$/.test(slug)
  )
    notFound();
  return <Gestionar slug={slug} hoy={fecha()} />;
}
