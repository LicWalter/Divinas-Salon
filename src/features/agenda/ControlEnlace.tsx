"use client";
import { useState } from "react";
import { Enlace } from "@/features/reservas/Enlace";
import { cambiarEnlace } from "./enlaces";
export function ControlEnlace({ slug, id }: { slug: string; id: string }) {
  const [token, setToken] = useState(""),
    [estado, setEstado] = useState(""),
    [busy, setBusy] = useState(false);
  async function cambiar(crear: boolean) {
    setBusy(true);
    setToken("");
    setEstado("");
    try {
      const t = await cambiarEnlace(id, crear);
      if (t === null) throw Error();
      setToken(t);
      setEstado(t ? "El enlace anterior caducó." : "Enlace revocado.");
    } catch {
      setEstado("No se pudo cambiar el enlace. Revisa la cita.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="mt-3">
      <summary>Enlace privado</summary>
      <p>Ambas opciones desactivan el enlace anterior.</p>
      <button disabled={busy} className="outline" onClick={() => cambiar(true)}>
        Generar otro enlace
      </button>
      <button
        disabled={busy}
        className="outline"
        onClick={() => cambiar(false)}
      >
        Revocar enlace
      </button>
      <p role="status">{estado}</p>
      {token && <Enlace slug={slug} token={token} />}
    </details>
  );
}
