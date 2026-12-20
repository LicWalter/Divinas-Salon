import { Ficha } from "@/features/reservas/Ficha";
import { leerCatalogo } from "@/features/reservas/queries";
import catalogo from "@/config/catalogo.json";
import { fecha } from "@/lib/fechas";
export const dynamic = "force-dynamic";
export default async function Home() {
  const datos = await leerCatalogo("divinas-salon").catch(() => null);
  const numero = process.env.WHATSAPP_NUMBER ?? "";
  return (
    <Ficha
      sinConexion={!datos}
      services={datos?.services ?? catalogo}
      team={datos?.team ?? []}
      today={fecha()}
      numero={/^573\d{9}$/.test(numero) ? numero : ""}
    />
  );
}
