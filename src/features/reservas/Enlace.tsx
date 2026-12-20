"use client";
import { useState } from "react";
export function Enlace({ slug, token }: { slug: string; token: string }) {
  const [estado, mostrar] = useState("");
  const ruta = "/" + slug + "/cita#" + token;
  return (
    <div className="linkCita">
      <p>
        Guarda este enlace privado. Quien lo tenga podrá mover o cancelar la
        visita hasta que empiece.
      </p>
      <a href={ruta} className="textLink" referrerPolicy="no-referrer">
        Gestionar mi cita
      </a>
      <button
        className="outline"
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(location.origin + ruta);
            mostrar("Enlace copiado.");
          } catch {
            mostrar("Mantén pulsado el enlace para copiarlo.");
          }
        }}
      >
        Copiar enlace
      </button>
      <span role="status">{estado}</span>
    </div>
  );
}
