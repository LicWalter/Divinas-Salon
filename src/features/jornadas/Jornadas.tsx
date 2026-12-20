"use client";
import { useRef, useState, useTransition } from "react";
import {
  CalendarDays,
  CalendarOff,
  Clock3,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  dias,
  orden,
  motivos,
  problema,
  type Turno,
  type Ausencia,
  type Horario,
  type Cambio,
} from "./modelo";
import { guardarJornada } from "./actions";
import "./jornadas.css";

type Props = {
  nombre: string;
  editor?: { member: string; revision: number };
  horarios: Horario[];
  ausencias: Ausencia[];
};
type Modo = "semana" | "ausencia" | "quitar";
const fechaLocal = (v: string) =>
  v.slice(0, 10).split("-").reverse().join("/") +
  (v.length > 10 ? " · " + v.slice(11) : "");
function periodo(a: Ausencia) {
  return (
    fechaLocal(a.start) +
    (a.start === a.end ? "" : " – " + fechaLocal(a.end)) +
    (a.allDay ? " · Día completo" : "")
  );
}
function Horas({
  valor,
  actualizar,
}: {
  valor: Pick<Turno, "opens" | "closes">;
  actualizar: (v: Partial<Pick<Turno, "opens" | "closes">>) => void;
}) {
  return (
    <div className="parHoras">
      <label>
        Desde
        <input
          type="time"
          required
          value={valor.opens}
          onChange={(e) => actualizar({ opens: e.target.value })}
        />
      </label>
      <label>
        Hasta
        <input
          type="time"
          required
          value={valor.closes}
          onChange={(e) => actualizar({ closes: e.target.value })}
        />
      </label>
    </div>
  );
}
export function Jornadas({ nombre, editor, horarios, ausencias }: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const [modo, modoActual] = useState<Modo | null>(null);
  const [dia, elegirDia] = useState(1);
  const [turnos, editar] = useState<Turno[]>([]);
  const [original, setOriginal] = useState<Ausencia>();
  const [tipo, cambiarTipo] = useState<Ausencia["kind"]>("vacation");
  const [completo, diaCompleto] = useState(true);
  const [error, fallo] = useState("");
  const [mensaje, avisar] = useState("");
  const [pendiente, iniciar] = useTransition();
  function abrir(m: Modo, d = 1, a?: Ausencia) {
    modoActual(m);
    elegirDia(d);
    fallo("");
    avisar("");
    editar(
      horarios
        .filter((h) => h.weekday === d)
        .map(({ opens, closes, breaks }) => ({ opens, closes, breaks })),
    );
    setOriginal(a);
    cambiarTipo(a?.kind ?? "vacation");
    diaCompleto(a?.allDay ?? true);
    modal.current?.showModal();
    modal.current?.scrollTo(0, 0);
  }
  function enviar(form: FormData) {
    if (!editor) return;
    let solicitud: Cambio;
    if (modo === "semana") {
      const aviso = problema(turnos);
      if (aviso) {
        fallo(aviso);
        return;
      }
      solicitud = {
        ...editor,
        tipo: "semana",
        days: [dia, ...form.getAll("copy").map(Number)],
        shifts: turnos,
      };
    } else if (modo === "quitar" && original) {
      solicitud = { ...editor, tipo: "quitar", id: original.id };
    } else {
      const start = String(form.get("start")),
        end = String(form.get("end"));
      if (completo ? start > end : start >= end) {
        fallo(
          completo
            ? "El último día no puede ser anterior al primero."
            : "El fin debe ser posterior al inicio.",
        );
        return;
      }
      solicitud = {
        ...editor,
        tipo: "ausencia",
        data: {
          kind: tipo,
          allDay: completo,
          start,
          end,
          ...(original ? { id: original.id } : {}),
        },
      };
    }
    fallo("");
    iniciar(async () => {
      const respuesta = await guardarJornada(solicitud);
      if (respuesta) {
        fallo(respuesta);
        return;
      }
      modal.current?.close();
      avisar(
        modo === "semana"
          ? "Jornada actualizada."
          : modo === "quitar"
            ? "Ausencia eliminada."
            : "Ausencia guardada.",
      );
    });
  }
  function ajustar(i: number, patch: Partial<Turno>) {
    editar(turnos.map((t, j) => (i === j ? { ...t, ...patch } : t)));
  }
  return (
    <details className="jornadas">
      <summary>
        <Clock3 size={17} />
        {editor ? "Jornada y bloqueos de " + nombre : "Mi horario y ausencias"}
      </summary>
      <div className="semanaTrabajo">
        <div className="tituloSemana">
          <b>
            <CalendarDays size={18} />
            Horario semanal
          </b>
          <small>Hora de Cali</small>
        </div>
        {orden.map((d) => {
          const franjas = horarios.filter((s) => s.weekday === d);
          return (
            <div className="diaTrabajo" key={d}>
              <strong>{dias[d]}</strong>
              <div>
                {franjas.length ? (
                  franjas.map((t) => (
                    <div key={t.opens} className="resumenTurno">
                      {t.opens} – {t.closes}
                      {t.breaks.map((p) => (
                        <small key={p.opens}>
                          {motivos[p.kind]} · {p.opens} – {p.closes}
                        </small>
                      ))}
                    </div>
                  ))
                ) : (
                  <small>Día libre</small>
                )}
              </div>
              {editor && (
                <button
                  aria-label={"Editar " + dias[d]}
                  onClick={() => abrir("semana", d)}
                >
                  Editar
                </button>
              )}
            </div>
          );
        })}
      </div>
      <div className="tituloSemana">
        <b>
          <CalendarOff size={18} />
          Ausencias
        </b>
        {editor && (
          <button className="outline" onClick={() => abrir("ausencia")}>
            <Plus size={16} />
            Añadir ausencia
          </button>
        )}
      </div>
      {!ausencias.length && <p>Sin ausencias actuales o próximas.</p>}
      {ausencias.map((a) => (
        <div key={a.id} className="filaAusencia">
          <div>
            <strong>{motivos[a.kind]}</strong>
            <small>{periodo(a)}</small>
          </div>
          {editor && (
            <div>
              <button onClick={() => abrir("ausencia", 1, a)}>Editar</button>
              <button onClick={() => abrir("quitar", 1, a)}>Eliminar</button>
            </div>
          )}
        </div>
      ))}
      <div role="status">{mensaje}</div>
      {editor && (
        <dialog
          ref={modal}
          className="modalHorario"
          onCancel={(e) => {
            if (pendiente) e.preventDefault();
          }}
          onClose={() => modoActual(null)}
          aria-label={
            modo === "semana" ? "Editar jornada" : "Gestionar ausencia"
          }
        >
          <button
            className="close"
            aria-label="Cerrar"
            disabled={pendiente}
            onClick={() => modal.current?.close()}
          >
            <X size={20} />
          </button>
          {modo && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                enviar(new FormData(e.currentTarget));
              }}
            >
              <h3>
                {modo === "semana"
                  ? dias[dia]
                  : modo === "quitar"
                    ? "Eliminar ausencia"
                    : original
                      ? "Editar ausencia"
                      : "Nueva ausencia"}
              </h3>
              <p>{nombre} · Hora de Cali</p>
              {modo === "semana" ? (
                <>
                  {!turnos.length && (
                    <p>
                      Este día quedará libre. Añade un turno para ofrecer
                      horarios.
                    </p>
                  )}
                  {turnos.map((t, i) => (
                    <fieldset className="turnoTrabajo" key={i}>
                      <legend>Turno {i + 1}</legend>
                      <button
                        type="button"
                        className="quitarTurno"
                        onClick={() => editar(turnos.filter((_, j) => j !== i))}
                        aria-label={"Quitar turno " + (i + 1)}
                      >
                        <Trash2 size={17} />
                      </button>
                      <Horas valor={t} actualizar={(v) => ajustar(i, v)} />
                      {t.breaks.map((p, k) => (
                        <fieldset key={k} className="pausaTrabajo">
                          <legend>{motivos[p.kind]}</legend>
                          <button
                            className="quitarTurno"
                            type="button"
                            aria-label={"Quitar " + motivos[p.kind]}
                            onClick={() =>
                              ajustar(i, {
                                breaks: t.breaks.filter((_, j) => k !== j),
                              })
                            }
                          >
                            <X size={17} />
                          </button>
                          <Horas
                            valor={p}
                            actualizar={(v) =>
                              ajustar(i, {
                                breaks: t.breaks.map((pausa, j) =>
                                  j === k ? { ...pausa, ...v } : pausa,
                                ),
                              })
                            }
                          />
                        </fieldset>
                      ))}
                      <div className="sumarPausa">
                        {(["lunch", "break"] as const).map((kind) => (
                          <button
                            type="button"
                            key={kind}
                            onClick={() =>
                              ajustar(i, {
                                breaks: [
                                  ...t.breaks,
                                  { kind, opens: "", closes: "" },
                                ],
                              })
                            }
                          >
                            <Plus size={15} />
                            {motivos[kind]}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  ))}
                  <button
                    className="outline"
                    type="button"
                    onClick={() =>
                      editar([...turnos, { opens: "", closes: "", breaks: [] }])
                    }
                  >
                    <Plus size={17} />
                    Añadir turno
                  </button>
                  <fieldset className="copiarDias">
                    <legend>Aplicar también a otros días</legend>
                    <small>
                      Se reemplazarán los turnos de los días que marques.
                    </small>
                    <div>
                      {orden
                        .filter((d) => d !== dia)
                        .map((d) => (
                          <label key={d}>
                            <input name="copy" type="checkbox" value={d} />
                            {dias[d]}
                          </label>
                        ))}
                    </div>
                  </fieldset>
                </>
              ) : modo === "quitar" && original ? (
                <p>
                  Se quitará el bloqueo de{" "}
                  {motivos[original.kind].toLowerCase()} del {periodo(original)}
                  . Volverán a regir los turnos semanales.
                </p>
              ) : (
                <>
                  <label>
                    Tipo de ausencia
                    <select
                      value={tipo}
                      onChange={(e) => {
                        const v = e.target.value as Ausencia["kind"];
                        cambiarTipo(v);
                        diaCompleto(v === "vacation");
                      }}
                    >
                      {Object.entries(motivos).map(([k, v]) => (
                        <option value={k} key={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  {tipo === "absence" && (
                    <label className="todoElDia">
                      <input
                        type="checkbox"
                        checked={completo}
                        onChange={(e) => diaCompleto(e.target.checked)}
                      />
                      Días completos
                    </label>
                  )}
                  <div
                    key={String(completo)}
                    className={
                      completo ? "parHoras fechasCompletas" : "horasAusencia"
                    }
                  >
                    <label>
                      {completo ? "Primer día" : "Inicio"}
                      <input
                        type={completo ? "date" : "datetime-local"}
                        name="start"
                        required
                        defaultValue={
                          original?.allDay === completo ? original.start : ""
                        }
                      />
                    </label>
                    <label>
                      {completo ? "Último día" : "Fin"}
                      <input
                        type={completo ? "date" : "datetime-local"}
                        name="end"
                        required
                        defaultValue={
                          original?.allDay === completo ? original.end : ""
                        }
                      />
                    </label>
                  </div>
                  <p>
                    {completo
                      ? "Incluye el último día completo. Para bloquear un solo día, elige la misma fecha en ambos campos."
                      : "Este bloqueo se aplica una sola vez. Las pausas semanales se configuran en cada turno."}
                  </p>
                </>
              )}
              <div className="pieHorario">
                {error && <p role="alert">{error}</p>}
                <div>
                  <button
                    className="outline"
                    type="button"
                    disabled={pendiente}
                    onClick={() => modal.current?.close()}
                  >
                    Cancelar
                  </button>
                  <button className="primary" disabled={pendiente}>
                    {pendiente
                      ? "Guardando…"
                      : modo === "semana"
                        ? "Guardar jornada"
                        : modo === "quitar"
                          ? "Eliminar ausencia"
                          : "Guardar ausencia"}
                  </button>
                </div>
              </div>
            </form>
          )}
        </dialog>
      )}
    </details>
  );
}
