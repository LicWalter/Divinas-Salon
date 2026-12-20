"use client";
import { useRef, useState, useTransition } from "react";
import { actualizar } from "./actions";
import { pesos } from "@/lib/dinero";

export function Confirmar({
  op,
  rev,
  label,
  amount,
  detail,
}: {
  op: string;
  rev: number;
  label: string;
  amount?: number;
  detail?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, start] = useTransition();
  const [error, set] = useState("");
  function ejecutar(form: FormData) {
    start(async () => {
      try {
        const result = await actualizar({
          op,
          rev,
          outcome: form.get("outcome") ?? "APPROVED",
        });
        if (
          ["ok", "APPROVED", "DECLINED", "PENDING", "VOIDED"].includes(result)
        ) {
          ref.current?.close();
          return;
        }
        set(
          result === "stale"
            ? "El estado cambió. Revisa la suscripción antes de continuar."
            : "No pudimos completar la simulación. Revisa el historial y los cupos.",
        );
      } catch {
        set("Revisa tu conexión y actualiza el historial antes de reintentar.");
      }
    });
  }
  return (
    <>
      <button
        type="button"
        className={
          op === "trial" || op === "retry" || op === "resolve"
            ? "primary"
            : "outline"
        }
        onClick={() => {
          if (op === "trial") ejecutar(new FormData());
          else {
            set("");
            ref.current?.showModal();
          }
        }}
        disabled={busy}
      >
        {busy ? "Procesando…" : label}
      </button>
      {op === "trial" ? (
        error && <p role="alert">{error}</p>
      ) : (
        <dialog
          ref={ref}
          aria-label={label}
          onCancel={(e) => {
            if (busy) e.preventDefault();
          }}
          className="cajaModal"
        >
          <div className="sheet">
            <span className="eyebrow">Simulación local</span>
            <h2>{label}</h2>
            {amount !== undefined && <h4>{pesos(amount)} COP · Mensual</h4>}
            <p>{detail} No se hará ningún cobro real.</p>
            <form action={ejecutar}>
              {amount !== undefined && (
                <label className="w-full">
                  Resultado simulado
                  <select
                    name="outcome"
                    defaultValue="APPROVED"
                    disabled={busy}
                  >
                    <option value="APPROVED">Aprobado</option>
                    <option value="DECLINED">Rechazado</option>
                    {op !== "resolve" && (
                      <option value="PENDING">Pendiente</option>
                    )}
                    <option value="VOIDED">Anulado</option>
                  </select>
                </label>
              )}
              {error && <p role="alert">{error}</p>}
              <button disabled={busy} className="primary">
                {busy ? "Procesando…" : "Confirmar simulación"}
              </button>
              <button
                disabled={busy}
                className="outline"
                type="button"
                onClick={() => ref.current?.close()}
              >
                Volver
              </button>
            </form>
          </div>
        </dialog>
      )}
    </>
  );
}
