"use client";
import { useState } from "react";
import Link from "next/link";
type Cliente = {
  id: string;
  full_name: string;
  phone_e164: string;
  preferences: string | null;
  avisos: boolean;
};
export function Directorio({ lista }: { lista: Cliente[] }) {
  const [q, buscar] = useState("");
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const filtradas = lista.filter(
    (c) =>
      norm(c.full_name).includes(norm(q.trim())) ||
      (/^[-+()\d\s]+$/.test(q) && c.phone_e164.includes(q.replace(/\D/g, ""))),
  );
  return (
    <>
      <label>
        Buscar por nombre o celular
        <input
          type="search"
          value={q}
          onChange={(e) => buscar(e.target.value)}
          placeholder="Nombre o celular"
        />
      </label>
      {!filtradas.length && (
        <p>
          {lista.length
            ? "Sin coincidencias."
            : "Aún no hay clientas registradas."}
        </p>
      )}
      {filtradas.map((c) => (
        <article key={c.id}>
          <div>
            <h4>{c.full_name}</h4>
            <p>{c.phone_e164}</p>
          </div>
          <Link
            className="outline"
            href={"/agenda?tab=Clientas&cliente=" + c.id}
          >
            Ver ficha
          </Link>
        </article>
      ))}
    </>
  );
}
export function Notas({
  permitido,
  color,
  alergia,
}: {
  permitido: boolean;
  color: string;
  alergia: string;
}) {
  const [ok, cambiar] = useState(permitido);
  return (
    <div className="w-full">
      <label>
        <input
          name="permiso"
          type="checkbox"
          checked={ok}
          onChange={(e) => cambiar(e.target.checked)}
        />{" "}
        La clienta autorizó registrar notas sensibles para su atención.
      </label>
      {ok ? (
        <>
          <label>
            Color y tratamientos
            <input name="color" maxLength={1000} defaultValue={color} />
          </label>
          <label>
            Alergias y precauciones
            <input name="alergia" maxLength={1000} defaultValue={alergia} />
          </label>
        </>
      ) : permitido ? (
        <p role="alert">
          Al guardar se revoca la autorización y se eliminan las notas
          sensibles.
        </p>
      ) : (
        <p>Sin autorización. Solo se guardan preferencias generales.</p>
      )}
    </div>
  );
}
