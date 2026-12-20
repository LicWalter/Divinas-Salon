"use client";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { Check, Pencil, UserRoundMinus, UserRoundPlus, X } from "lucide-react";
import { pesos } from "@/lib/dinero";
import { nombres } from "@/features/acceso/reglas";
import { gestionar } from "./actions";
import type { Integrante, Opcion, Asignacion, Cambio } from "./modelo";
import "./equipo.css";

function porcentaje(n: number) {
  return String(n / 100).replace(".", ",");
}
export function Revocar({ id }: { id: string }) {
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        className="outline"
        disabled={pendiente}
        onClick={() =>
          iniciar(async () =>
            setError(await gestionar({ tipo: "revocar", id })),
          )
        }
      >
        Revocar código
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

type Props = {
  m: Integrante;
  opciones: Opcion[];
  asignadas: Asignacion[];
  lleno: boolean;
  children: ReactNode;
};
export function Miembro({ m, opciones, asignadas, lleno, children }: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const [modo, setModo] = useState<"estado" | "editar" | null>(null);
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const [base, setBase] = useState("");
  const [busqueda, buscar] = useState("");
  const [seleccion, setSeleccion] = useState<string[]>([]);
  const profesional = m.role === "stylist";
  const porId = new Map(asignadas.map((a) => [a.service_id, a]));
  const ordenadas = [...opciones].sort(
    (a, b) => Number(porId.has(b.id)) - Number(porId.has(a.id)),
  );
  const activas = opciones.filter((s) => s.is_active && porId.has(s.id));
  const clave = { id: m.id, revision: m.revision };
  const accion = m.is_active ? "Desactivar" : "Reactivar";
  function abrir(v: "editar" | "estado") {
    setModo(v);
    setError(null);
    setAviso("");
    buscar("");
    setBase(porcentaje(m.commission_default_bps));
    setSeleccion(asignadas.map((a) => a.service_id));
    modal.current?.showModal();
    modal.current?.scrollTo(0, 0);
  }
  function ejecutar(cambio: Cambio) {
    setError(null);
    iniciar(async () => {
      const respuesta = await gestionar(cambio);
      if (respuesta) {
        setError(respuesta);
        return;
      }
      modal.current?.close();
      setAviso(
        cambio.tipo === "guardar"
          ? "Cambios guardados."
          : m.is_active
            ? "Cuenta desactivada."
            : "Cuenta reactivada.",
      );
    });
  }
  return (
    <article className="integrante">
      <div className="personaEquipo">
        <span className="avatarEquipo" aria-hidden>
          {m.display_name
            .split(/\s+/)
            .slice(0, 2)
            .map((n) => n[0])
            .join("")}
        </span>
        <div>
          <h4>{m.display_name}</h4>
          <small>
            {nombres[m.role]}
            {profesional && (
              <> · Comisión base {porcentaje(m.commission_default_bps)} %</>
            )}
          </small>
        </div>
      </div>
      <div className="botonesEquipo">
        {!m.is_active && <b>Inactiva</b>}
        {m.is_active && (
          <button className="outline" onClick={() => abrir("editar")}>
            <Pencil size={16} />
            Editar
          </button>
        )}
        <button
          className="botonEstado"
          disabled={pendiente || (!m.is_active && lleno)}
          onClick={() => abrir("estado")}
        >
          {m.is_active ? (
            <UserRoundMinus size={17} />
          ) : (
            <UserRoundPlus size={17} />
          )}
          {accion}
        </button>
      </div>
      {profesional && (
        <div className="resumenEquipo">
          {activas.length ? (
            <>
              <b>
                {activas.length}{" "}
                {activas.length === 1 ? "servicio" : "servicios"}
              </b>
              {activas.slice(0, 3).map((s) => (
                <span key={s.id}>{s.name}</span>
              ))}
              {activas.length > 3 && <span>+{activas.length - 3}</span>}
            </>
          ) : (
            <small>Sin servicios activos asignados</small>
          )}
        </div>
      )}
      {aviso && <small role="status">{aviso}</small>}
      {m.is_active && profesional && children}
      <dialog
        ref={modal}
        aria-label={
          modo === "editar" ? "Editar integrante" : accion + " cuenta"
        }
        onClose={() => setModo(null)}
        onCancel={(e) => {
          if (pendiente) e.preventDefault();
        }}
      >
        <button
          className="close"
          aria-label="Cerrar"
          disabled={pendiente}
          onClick={() => modal.current?.close()}
        >
          <X size={20} />
        </button>
        {modo === "estado" ? (
          <>
            <h3>{accion} cuenta</h3>
            <p>
              <b>{m.display_name}</b>{" "}
              {m.is_active
                ? "perderá el acceso al salón y dejará de aparecer en nuevas reservas. Se conservarán sus asignaciones y su historial."
                : "recuperará el acceso y sus asignaciones anteriores. Se ocupará un cupo del plan."}
            </p>
            {error && <p role="alert">{error}</p>}
            <div className="botonesEquipo">
              <button
                className="outline"
                disabled={pendiente}
                onClick={() => modal.current?.close()}
              >
                Cancelar
              </button>
              <button
                className="primary"
                disabled={pendiente}
                onClick={() =>
                  ejecutar({ ...clave, tipo: "estado", active: !m.is_active })
                }
              >
                {accion} cuenta
              </button>
            </div>
          </>
        ) : (
          modo === "editar" && (
            <>
              <h3>{profesional ? "Editar profesional" : "Editar recepción"}</h3>
              <form
                className="editorEquipo"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget);
                  const campo = (key: string) => String(form.get(key) ?? "");
                  ejecutar({
                    ...clave,
                    tipo: "guardar",
                    nombre: campo("nombre"),
                    base,
                    servicios: seleccion.map((id) => ({
                      id,
                      price: campo("precio-" + id),
                      commission: campo("comision-" + id),
                    })),
                  });
                }}
              >
                <div className="datosEquipo">
                  <label>
                    Nombre
                    <input
                      name="nombre"
                      defaultValue={m.display_name}
                      required
                      minLength={2}
                      maxLength={70}
                    />
                  </label>
                  {profesional && (
                    <label>
                      Comisión base (%)
                      <input
                        inputMode="decimal"
                        value={base}
                        required
                        onChange={(e) => setBase(e.target.value)}
                      />
                    </label>
                  )}
                </div>
                {profesional && (
                  <>
                    <h4>Servicios y tarifas · {seleccion.length}</h4>
                    {opciones.length ? (
                      <>
                        <p>
                          Selecciona los servicios que realiza. Deja los valores
                          vacíos para aplicar el precio de catálogo y la
                          comisión base. Usa 0 % para un servicio sin comisión.
                        </p>
                        <input
                          type="search"
                          placeholder="Buscar por servicio o categoría"
                          aria-label="Buscar servicio"
                          value={busqueda}
                          onChange={(e) => buscar(e.target.value)}
                        />
                        <div className="listaEquipo">
                          {ordenadas.map((s) => {
                            const a = porId.get(s.id);
                            const marcado = seleccion.includes(s.id);
                            const oculto = !(s.category + " " + s.name)
                              .toLowerCase()
                              .includes(busqueda.toLowerCase().trim());
                            return (
                              <div
                                key={s.id}
                                hidden={oculto}
                                className="opcionEquipo"
                              >
                                <label>
                                  <input
                                    type="checkbox"
                                    disabled={!s.is_active && !a}
                                    checked={marcado}
                                    onChange={(e) =>
                                      setSeleccion(
                                        e.target.checked
                                          ? [...seleccion, s.id]
                                          : seleccion.filter(
                                              (id) => id !== s.id,
                                            ),
                                      )
                                    }
                                  />
                                  <span>
                                    {s.name}
                                    <small>
                                      {s.category} · {pesos(s.price_cop)}
                                      {!s.is_active && " · Inactivo"}
                                      {!!s.deposit_cop &&
                                        " · Anticipo " + pesos(s.deposit_cop)}
                                    </small>
                                  </span>
                                </label>
                                {marcado && (
                                  <div className="datosEquipo">
                                    <label>
                                      Tarifa en COP
                                      <input
                                        name={"precio-" + s.id}
                                        inputMode="numeric"
                                        defaultValue={
                                          a?.price_override_cop ?? ""
                                        }
                                        placeholder={pesos(s.price_cop)}
                                      />
                                    </label>
                                    <label>
                                      Comisión (%)
                                      <input
                                        name={"comision-" + s.id}
                                        inputMode="decimal"
                                        defaultValue={
                                          a?.commission_bps == null
                                            ? ""
                                            : porcentaje(a.commission_bps)
                                        }
                                        placeholder={base + " %"}
                                      />
                                    </label>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                          <p className="sinOpciones">
                            No hay servicios con ese nombre.
                          </p>
                        </div>
                      </>
                    ) : (
                      <p>
                        Crea tu primer servicio en la pestaña Servicios para
                        poder asignarlo.
                      </p>
                    )}
                  </>
                )}
                <div className="guardarEquipo">
                  {error && <p role="alert">{error}</p>}
                  <div className="botonesEquipo">
                    <button
                      type="button"
                      className="outline"
                      disabled={pendiente}
                      onClick={() => modal.current?.close()}
                    >
                      Cancelar
                    </button>
                    <button className="primary" disabled={pendiente}>
                      <Check size={16} />
                      {pendiente ? "Guardando…" : "Guardar cambios"}
                    </button>
                  </div>
                </div>
              </form>
            </>
          )
        )}
      </dialog>
    </article>
  );
}
