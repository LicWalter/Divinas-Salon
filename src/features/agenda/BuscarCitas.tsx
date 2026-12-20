"use client";
import { Children, useState, type ReactNode } from "react";
const normalizar = (s: string) =>
  s
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export function BuscarCitas({
  claves,
  activo,
  children,
}: {
  claves: string[];
  activo: boolean;
  children: ReactNode;
}) {
  const [texto, buscar] = useState("");
  if (!activo || !claves.length) return children;
  const visibles = Children.toArray(children).filter((_, i) =>
    normalizar(claves[i]).includes(normalizar(texto)),
  );
  return (
    <>
      <label>
        Buscar en las citas del día
        <input
          type="search"
          value={texto}
          onChange={(e) => buscar(e.target.value)}
          placeholder="Nombre, profesional o servicio"
        />
      </label>
      {visibles.length ? (
        visibles
      ) : (
        <p role="status">Sin coincidencias en este día.</p>
      )}
    </>
  );
}
