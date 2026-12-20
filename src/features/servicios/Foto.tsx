import Image from "next/image";
import { Flower2 } from "lucide-react";
import originales from "@/config/catalogo.json";
export function Foto({
  id,
  foto,
  piloto,
}: {
  id: string;
  foto?: string | null;
  piloto: boolean;
}) {
  const src = foto
    ? "data:image/webp;base64," + foto
    : piloto && originales.some((s) => s.id === id)
      ? "/divinas/" + id + ".webp"
      : null;
  return src ? (
    <Image src={src} width={130} height={130} alt="" unoptimized={!!foto} />
  ) : (
    <span className="sinFoto" aria-hidden>
      <Flower2 size={32} strokeWidth={1.25} />
    </span>
  );
}
