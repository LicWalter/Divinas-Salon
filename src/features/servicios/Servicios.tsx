"use client";
import { useLayoutEffect, useRef, useState, useTransition } from "react";
import {
  Clock3,
  Eye,
  EyeOff,
  Flower2,
  Pencil,
  Plus,
  Search,
  X,
} from "lucide-react";
import { pesos, tiempo } from "@/lib/dinero";
import { Foto } from "./Foto";
import { guardarServicio } from "./actions";
import { limiteFoto, porConsulta, type FilaServicio } from "./modelo";
import "./servicios.css";

type Modo = "crear" | "editar" | "vista";
const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

export function Servicios({
  filas,
  piloto,
}: {
  filas: FilaServicio[];
  piloto: boolean;
}) {
  const [archivo, setArchivo] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  const [modo, setModo] = useState<Modo | null>(null);
  const [actual, setActual] = useState<FilaServicio>();
  const [busqueda, buscar] = useState("");
  const [categoria, elegir] = useState("");
  const [estado, filtrar] = useState("");
  const [error, fallo] = useState("");
  const [mensaje, avisar] = useState("");
  const [procesando, iniciar] = useTransition();
  const categorias = [...new Set(filas.map((s) => s.category))];
  const activos = filas.filter((s) => s.is_active);
  const visibles = filas.filter(
    (s) =>
      (!estado || s.is_active === (estado === "activos")) &&
      (!categoria || s.category === categoria) &&
      normalizar(s.name + " " + s.category).includes(normalizar(busqueda)),
  );
  function limpiar() {
    buscar("");
    elegir("");
    filtrar("");
  }
  function abrir(tipo: Modo, fila?: FilaServicio) {
    fallo("");
    avisar("");
    setArchivo("");
    setActual(fila);
    setModo(tipo);
  }
  // Enfocar al montar el formulario, antes de que pueda empezar a escribirse en otro campo.
  useLayoutEffect(() => {
    const element = modal.current;
    if (!element || !modo) return;
    if (!element.open) element.showModal();
    element.scrollTo(0, 0);
    element
      .querySelector<HTMLInputElement>('input[name="name"]')
      ?.focus({ preventScroll: true });
  }, [modo, actual]);
  function enviar(op: Parameters<typeof guardarServicio>[0], form?: FormData) {
    fallo("");
    avisar("");
    const foto = form?.get("photo");
    if (foto instanceof File && foto.size > limiteFoto) {
      fallo("Elige una foto de hasta 800 KB.");
      return;
    }
    iniciar(async () => {
      const respuesta = await guardarServicio(op, form);
      if (respuesta) {
        fallo(respuesta);
        return;
      }
      if (op.tipo === "estado") {
        avisar(
          op.activo
            ? "Servicio reactivado."
            : "Servicio desactivado. Las citas anteriores se conservan.",
        );
      } else {
        limpiar();
        modal.current?.close();
        avisar(op.tipo === "crear" ? "Servicio creado." : "Cambios guardados.");
      }
    });
  }
  return (
    <section className="gestion" aria-label="Catálogo de servicios">
      <div className="encabezadoServicios">
        <div>
          <h3>Catálogo de servicios</h3>
          <p>
            {activos.length} {activos.length === 1 ? "activo" : "activos"} ·{" "}
            {filas.length - activos.length}{" "}
            {filas.length - activos.length === 1 ? "inactivo" : "inactivos"} ·{" "}
            {piloto ? "Demo local" : "Catálogo del salón"}
          </p>
        </div>
        <div className="accionesServicios">
          {!!filas.length && (
            <button
              className="outline"
              onClick={() => abrir("vista")}
              disabled={procesando}
            >
              <Eye size={17} />
              Vista previa
            </button>
          )}
          <button
            className="primary"
            onClick={() => abrir("crear")}
            disabled={procesando}
          >
            <Plus size={18} />
            Nuevo servicio
          </button>
        </div>
      </div>
      {!!filas.length && (
        <div className="filtrosServicios">
          <div>
            <Search size={18} />
            <input
              type="search"
              aria-label="Buscar servicio"
              placeholder="Buscar servicio..."
              value={busqueda}
              onChange={(e) => buscar(e.target.value)}
            />
          </div>
          <select
            aria-label="Filtrar por categoría"
            value={categoria}
            onChange={(e) => elegir(e.target.value)}
          >
            <option value="">Todas las categorías</option>
            {categorias.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            aria-label="Filtrar por estado"
            value={estado}
            onChange={(e) => filtrar(e.target.value)}
          >
            <option value="">Todos los estados</option>
            <option value="activos">Activos</option>
            <option value="inactivos">Inactivos</option>
          </select>
        </div>
      )}
      <div role="status">{mensaje}</div>
      {error && !modo && <p role="alert">{error}</p>}
      {!filas.length ? (
        <div className="vacioServicios">
          <Flower2 size={38} strokeWidth={1.3} />
          <h4>Crea tu primer servicio</h4>
          <p>
            Empieza con el nombre, el precio y el tiempo que necesitas para
            atenderlo.
          </p>
        </div>
      ) : !visibles.length ? (
        <div className="vacioServicios">
          Sin resultados.{" "}
          <button className="textLink" onClick={limpiar}>
            Limpiar filtros
          </button>
        </div>
      ) : (
        <ul className="listaServicios">
          {visibles.map((s) => (
            <li key={s.id} className="filaServicio">
              <Foto id={s.id} foto={s.photo_webp} piloto={piloto} />
              <div className="nombreServicio">
                <small>{s.category}</small>
                <h4>{s.name}</h4>
              </div>
              <div className="tarifaServicio">
                <b>{pesos(s.price_cop)}</b>
                <small>
                  <Clock3 size={14} />
                  {tiempo(s.duration_min)}
                </small>
              </div>
              <div className="estadoServicio">
                <span data-directo={s.is_active && !porConsulta(s)}>
                  {!s.is_active
                    ? "Inactivo"
                    : porConsulta(s)
                      ? "Consulta previa"
                      : "Reserva en línea"}
                </span>
                {!!s.deposit_cop && (
                  <small>Anticipo de {pesos(s.deposit_cop)}</small>
                )}
                {!s.assigned && s.online_bookable && s.is_active && (
                  <small>Sin profesional asignado</small>
                )}
              </div>
              <div className="accionesFila">
                <button
                  aria-label={"Editar " + s.name}
                  disabled={procesando}
                  onClick={() => abrir("editar", s)}
                >
                  <Pencil size={16} />
                  Editar
                </button>
                <button
                  aria-label={
                    (s.is_active ? "Desactivar " : "Reactivar ") + s.name
                  }
                  disabled={procesando}
                  onClick={() =>
                    enviar({
                      tipo: "estado",
                      id: s.id,
                      revision: s.revision,
                      activo: !s.is_active,
                    })
                  }
                >
                  {s.is_active ? <EyeOff size={16} /> : <Eye size={16} />}
                  {s.is_active ? "Desactivar" : "Reactivar"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <dialog
        ref={modal}
        aria-labelledby="tituloServicio"
        onCancel={(e) => {
          if (procesando) e.preventDefault();
        }}
        onClose={() => {
          if (modal.current?.open) return;
          setModo(null);
          fallo("");
        }}
      >
        <button
          className="close"
          aria-label="Cerrar"
          disabled={procesando}
          onClick={() => modal.current?.close()}
        >
          <X size={20} />
        </button>
        <h3 id="tituloServicio">
          {modo === "vista"
            ? "Vista previa"
            : actual
              ? "Editar servicio"
              : "Nuevo servicio"}
        </h3>
        {modo === "vista" ? (
          <>
            <p>
              Solo se muestran los servicios activos. Esta vista no publica el
              catálogo.
            </p>
            {!activos.length && <p>No hay servicios activos.</p>}
            {activos.map((s) => (
              <div className="vistaServicio" key={s.id}>
                <Foto id={s.id} foto={s.photo_webp} piloto={piloto} />
                <div>
                  <small>{s.category}</small>
                  <h4>{s.name}</h4>
                  {s.description && <p>{s.description}</p>}
                  <b>{pesos(s.price_cop)}</b> · {tiempo(s.duration_min)}
                  {!!s.deposit_cop && (
                    <small>Anticipo de {pesos(s.deposit_cop)}</small>
                  )}
                  <small>
                    {porConsulta(s) ? "Consulta previa" : "Reserva en línea"}
                  </small>
                </div>
              </div>
            ))}
          </>
        ) : (
          modo && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                enviar(
                  actual
                    ? {
                        tipo: "editar",
                        id: actual.id,
                        revision: actual.revision,
                      }
                    : { tipo: "crear" },
                  new FormData(e.currentTarget),
                );
              }}
            >
              <label className="ancho">
                Nombre del servicio
                <input
                  name="name"
                  required
                  minLength={2}
                  maxLength={80}
                  defaultValue={actual?.name}
                  placeholder="Ej. Hidratación profunda"
                />
              </label>
              <label>
                Categoría
                <input
                  name="category"
                  required
                  list="categorias"
                  minLength={2}
                  maxLength={48}
                  defaultValue={actual?.category}
                  placeholder="Ej. Cabello"
                />
              </label>
              <datalist id="categorias">
                {categorias.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              <label>
                Orden en la lista
                <input
                  type="number"
                  name="order"
                  min={1}
                  max={9999}
                  required
                  defaultValue={
                    actual?.sort_order ??
                    Math.min(9999, (filas.at(-1)?.sort_order ?? 0) + 1)
                  }
                />
              </label>
              <label className="ancho">
                Descripción opcional
                <textarea
                  name="description"
                  maxLength={240}
                  rows={2}
                  defaultValue={actual?.description}
                  placeholder="¿Qué incluye el servicio?"
                />
              </label>
              <label>
                Precio en COP
                <input
                  name="price"
                  type="number"
                  min={1}
                  max={10000000}
                  required
                  placeholder="50000"
                  defaultValue={actual?.price_cop}
                />
              </label>
              <label>
                Duración en minutos
                <input
                  name="duration"
                  type="number"
                  min={5}
                  max={720}
                  required
                  defaultValue={actual?.duration_min ?? 60}
                />
              </label>
              <label className="ancho">
                Anticipo opcional en COP
                <input
                  name="deposit"
                  type="number"
                  min={0}
                  max={10000000}
                  placeholder="Sin anticipo"
                  defaultValue={actual?.deposit_cop ?? ""}
                />
              </label>
              <div className="ancho reglaServicio">
                <label>
                  <input
                    type="checkbox"
                    name="consult"
                    defaultChecked={actual ? !actual.online_bookable : false}
                  />
                  Requiere consulta previa
                </label>
                <p>
                  Si hay anticipo o falta asignar profesional, la cita también
                  se coordina por consulta. No se cobra en línea.
                </p>
              </div>
              <label className="ancho fotoServicio">
                <span>
                  {actual?.photo_webp ? "Cambiar foto" : "Subir foto"}
                </span>
                <small>
                  {archivo || "Opcional · JPG, PNG o WebP hasta 800 KB"}
                </small>
                <input
                  type="file"
                  name="photo"
                  aria-label="Foto del servicio"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setArchivo(e.target.files?.[0]?.name ?? "")}
                />
              </label>
              {actual?.photo_webp && !archivo && (
                <label className="ancho">
                  <input type="checkbox" name="removePhoto" />
                  Quitar foto actual
                </label>
              )}
              {error && (
                <p role="alert" className="ancho">
                  {error}
                </p>
              )}
              <div className="accionesServicios ancho">
                <button
                  type="button"
                  className="outline"
                  disabled={procesando}
                  onClick={() => modal.current?.close()}
                >
                  Cancelar
                </button>
                <button className="primary" disabled={procesando}>
                  {procesando
                    ? "Guardando…"
                    : actual
                      ? "Guardar cambios"
                      : "Crear servicio"}
                </button>
              </div>
            </form>
          )
        )}
      </dialog>
    </section>
  );
}
