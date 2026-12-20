"use client";
import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { fecha, dia, hora, avanzar } from "@/lib/fechas";
import { pesos } from "@/lib/dinero";
type Visita = {
  salon: string;
  services: string[];
  changes: number;
  time: string;
  total: number;
  slots: string[];
};
function pedir(slug: string, body: object, signal?: AbortSignal) {
  return fetch("/api/reservas", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, slug, token: location.hash.slice(1) }),
    signal,
  });
}
export function Gestionar({ slug, hoy }: { slug: string; hoy: string }) {
  const [day, cambiar] = useState(avanzar(hoy, 1)),
    [horaNueva, elegir] = useState(""),
    [cancelar, confirmar] = useState(false);
  const [visita, ver] = useState<Visita | null>(null),
    [aviso, informar] = useState(""),
    [busy, esperar] = useState(false),
    [revision, refrescar] = useState(0);
  const [estado, marcar] = useState<
    "consulta" | "lista" | "error" | "invalida" | "cancelada"
  >("consulta");
  useEffect(() => {
    const ctrl = new AbortController();
    function leer() {
      pedir(slug, { action: "detail", day }, ctrl.signal)
        .then(async (res) => {
          if (ctrl.signal.aborted) return;
          if (!res.ok) {
            marcar([400, 404].includes(res.status) ? "invalida" : "error");
            return;
          }
          const data = await res.json();
          if (!ctrl.signal.aborted) {
            ver(data);
            marcar("lista");
          }
        })
        .catch(() => {
          if (!ctrl.signal.aborted) marcar("error");
        });
    }
    function recargar() {
      location.reload();
    }
    window.addEventListener("hashchange", recargar);
    leer();
    return () => {
      ctrl.abort();
      window.removeEventListener("hashchange", recargar);
    };
  }, [day, slug, revision]);
  function consultar() {
    marcar("consulta");
    elegir("");
    refrescar((v) => v + 1);
  }
  async function guardar(time: string | null) {
    esperar(true);
    informar("");
    try {
      const res = await pedir(slug, {
        action: "manage",
        time: time ? new Date(time).toISOString() : null,
      });
      if (!res.ok) throw Error();
      if (time) {
        informar("Horario actualizado");
        consultar();
      } else {
        marcar("cancelada");
        ver(null);
      }
    } catch {
      informar(
        "No pudimos confirmar el cambio. Revisa la visita antes de intentar otra vez.",
      );
      consultar();
    } finally {
      esperar(false);
      confirmar(false);
    }
  }
  return (
    <main className="miCita sheet">
      <span className="eyebrow">SalonYa · Simulación local</span>
      <h1>Mi cita</h1>
      <p role="status">{aviso}</p>
      {estado === "consulta" && <p>Consultando tu visita…</p>}
      {estado === "error" && (
        <>
          <p role="alert">No pudimos consultar la agenda.</p>
          <button className="outline" onClick={consultar}>
            Reintentar
          </button>
        </>
      )}
      {estado === "invalida" && (
        <p>
          El enlace es inválido o ya venció. Si necesitas ayuda, consulta al
          salón.
        </p>
      )}
      {estado === "cancelada" && (
        <>
          <h2>Cita cancelada</h2>
          <p>Liberamos todos los horarios de la visita.</p>
        </>
      )}
      {estado === "lista" && visita && (
        <>
          <div className="linkCita">
            <h2>{visita.salon}</h2>
            <b className="flex gap-2 items-center">
              <CalendarDays size={17} />
              {dia(fecha(new Date(visita.time)))} · {hora(visita.time)} (Cali)
            </b>
            <p>
              {visita.services.join(" + ")} · {pesos(visita.total)}
            </p>
          </div>
          <fieldset disabled={busy}>
            {cancelar ? (
              <>
                <p>¿Cancelar todos los servicios y liberar el horario?</p>
                <button className="primary" onClick={() => guardar(null)}>
                  Sí, cancelar visita
                </button>
                <button className="outline" onClick={() => confirmar(false)}>
                  Conservar cita
                </button>
              </>
            ) : (
              <>
                {visita.changes === 0 ? (
                  <>
                    <h3>Cambiar horario</h3>
                    <p>
                      Puedes mover la visita una vez. Conservas tus
                      profesionales y tarifas.
                    </p>
                    <label>
                      Otra fecha en Cali
                      <input
                        type="date"
                        value={day}
                        min={hoy}
                        max={avanzar(hoy, 59)}
                        onChange={(e) => {
                          if (e.target.value && e.target.validity.valid) {
                            cambiar(e.target.value);
                            consultar();
                          }
                        }}
                      />
                    </label>
                    <div className="slots">
                      {visita.slots.length
                        ? visita.slots.map((t) => (
                            <button
                              key={t}
                              aria-pressed={horaNueva === t}
                              onClick={() => elegir(t)}
                            >
                              {hora(t)}
                            </button>
                          ))
                        : "No hay cupos. Elige otro día."}
                    </div>
                    <button
                      className="primary"
                      disabled={!horaNueva}
                      onClick={() => guardar(horaNueva)}
                    >
                      Mover visita{horaNueva ? " a las " + hora(horaNueva) : ""}
                    </button>
                  </>
                ) : (
                  <p>Ya usaste el cambio de horario de esta visita.</p>
                )}
                <button className="outline" onClick={() => confirmar(true)}>
                  Cancelar cita
                </button>
              </>
            )}
          </fieldset>
        </>
      )}
    </main>
  );
}
