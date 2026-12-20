"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { avanzar } from "@/lib/fechas";
import { Plus, X } from "lucide-react";
import { Reserva } from "@/features/reservas/Reserva";
import type { Catalogo, Servicio } from "@/features/reservas";
import { pesos, tiempo } from "@/lib/dinero";
export function Manual({
  catalogo,
  slug,
  today,
  dia,
}: {
  dia: string;
  catalogo: Catalogo;
  slug: string;
  today: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [elegidos, elegir] = useState<Servicio[]>([]);
  const [agenda, ver] = useState(false);
  const router = useRouter();
  const disponibles = catalogo.services.filter((s) => !s.consult);
  return (
    <>
      <button className="primary" onClick={() => ref.current?.showModal()}>
        <Plus size={18} />
        Nueva cita
      </button>
      <dialog
        ref={ref}
        aria-label="Nueva cita"
        onClose={() => {
          ver(false);
          elegir([]);
          router.refresh();
        }}
      >
        <div className="sheet">
          <button
            aria-label="Cerrar"
            className="close"
            onClick={() => ref.current?.close()}
          >
            <X />
          </button>
          {agenda ? (
            <Reserva
              initialDay={
                dia >= today && dia <= avanzar(today, 59) ? dia : undefined
              }
              manual
              slug={slug}
              selected={elegidos}
              team={catalogo.team}
              numero=""
              today={today}
              onBooked={() => router.refresh()}
              done={() => ref.current?.close()}
            />
          ) : (
            <>
              <h2>Nueva cita</h2>
              <p>
                Selecciona los servicios en el orden de atención. Los de
                consulta previa se coordinan por separado.
              </p>
              {!disponibles.length && (
                <p>
                  No hay servicios con reserva directa y profesional asignada.
                </p>
              )}
              {disponibles.map((s) => (
                <label key={s.id} className="consent">
                  <input
                    type="checkbox"
                    checked={elegidos.includes(s)}
                    disabled={elegidos.length >= 10 && !elegidos.includes(s)}
                    onChange={(e) =>
                      elegir(
                        e.target.checked
                          ? [...elegidos, s]
                          : elegidos.filter((x) => x !== s),
                      )
                    }
                  />
                  {s.name} · {tiempo(s.duration)} ·{" "}
                  {s.maximum && s.maximum > s.price ? "desde " : ""}
                  {pesos(s.price)}
                </label>
              ))}
              <button
                disabled={!elegidos.length}
                className="primary mt-5"
                onClick={() => ver(true)}
              >
                Ver horarios
              </button>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
