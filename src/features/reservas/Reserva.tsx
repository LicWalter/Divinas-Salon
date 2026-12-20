"use client";
import { useState, useEffect } from "react";
import { CheckCircle2, ArrowRight } from "lucide-react";
import Script from "next/script";
import { Enlace } from "./Enlace";
import Link from "next/link";
import { avanzar, dia, hora, fecha } from "@/lib/fechas";
import { pesos, tiempo } from "@/lib/dinero";
import { type Persona, type Servicio } from "./index";

async function send(payload: object, signal?: AbortSignal) {
  const res = await fetch("/api/reservas", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok)
    throw Error(
      res.status === 409
        ? "El horario o el servicio cambió. Actualiza la página y vuelve a elegir."
        : res.status === 429
          ? "Espera un minuto antes de volver a intentar."
          : "Revisa los datos e inténtalo de nuevo.",
    );
  return res.json();
}
type Props = {
  initialDay?: string;
  slug: string;
  manual?: boolean;
  onBooked: () => void;
  numero: string;
  selected: Servicio[];
  team: Persona[];
  today: string;

  done: () => void;
};
export function Reserva({
  onBooked,
  slug,
  manual = false,
  initialDay,
  numero,
  selected,
  team,
  today,

  done,
}: Props) {
  const [step, setStep] = useState(0),
    [choices, setChoices] = useState<Record<string, string>>({}),
    [day, setDay] = useState(initialDay ?? avanzar(today, 1)),
    [time, setTime] = useState("");
  const [times, setTimes] = useState<
      { time: string; assigned: string[] }[] | null
    >(null),
    [message, setMessage] = useState(""),
    [pending, setPending] = useState(false);
  const [reminders, optIn] = useState(false);
  const [keys] = useState(() => ({
    key: crypto.randomUUID(),
    token: crypto.randomUUID(),
  }));
  const [name, setName] = useState("Cliente de prueba"),
    [phone, setPhone] = useState(
      () =>
        "3000" +
        String(
          crypto.getRandomValues(new Uint32Array(1))[0] % 1000000,
        ).padStart(6, "0"),
    );
  const items = selected.map((s) => ({
    id: s.id,
    revision: s.revision,
    member: choices[s.id] || null,
  }));
  const option = times?.find((t) => t.time === time);
  const confirmados = items.map((item, index) => ({
    ...item,
    member: option?.assigned[index] ?? item.member,
  }));
  const profesionales = confirmados.map((i) =>
    team.find((m) => m.id === i.member),
  );
  const precios = selected.map(
    (s, i) => profesionales[i]?.rates[s.id] ?? s.price,
  );
  const total = precios.reduce((sum, value) => sum + value, 0);
  const variable = selected.some(
    (s, i) => !profesionales[i] && (s.maximum ?? s.price) > s.price,
  );
  const request = JSON.stringify(items);
  useEffect(() => {
    if (step !== 0) return;
    const controller = new AbortController();
    send(
      { slug, manual, action: "slots", day, items: JSON.parse(request) },
      controller.signal,
    )
      .then((data) => {
        if (!controller.signal.aborted) setTimes(data.slots);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setMessage(
            "No pudimos consultar la agenda. Revisa la conexión local.",
          );
          setTimes([]);
        }
      });
    return () => controller.abort();
  }, [day, request, step, slug, manual]);
  function reset() {
    setTimes(null);
    setTime("");
    setMessage("");
    setStep(0);
  }
  async function submit(body: object, next: number) {
    setPending(true);
    setMessage("");
    try {
      await send({ ...body, slug, manual });
      if (next === 2) onBooked();
      setStep(next);
      return true;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Inténtalo nuevamente.");
      return false;
    } finally {
      setPending(false);
    }
  }
  if (!team.length)
    return (
      <>
        <h2>Agenda no disponible</h2>
        <p>
          La base local está desconectada. Puedes consultar la ficha del salón
          en AgendaPro.
        </p>
        <a
          href="https://agendapro.com/site/co/divinas/369492"
          className="outline"
        >
          Ver ficha
        </a>
      </>
    );
  return (
    <>
      <span className="eyebrow">Simulación · Cali</span>
      <h2>
        {
          [
            "Organiza tu cita",
            "Revisa tu reserva",
            "Cita de prueba creada",
            "Cita cancelada",
            "Cambiar horario",
            "Horario actualizado",
          ][step]
        }
      </h2>
      {step === 0 ? (
        <>
          <p>
            Elige una profesional para cada servicio. Los horarios son de
            prueba.
          </p>
          {selected.map((s) => (
            <label key={s.id}>
              {s.name} · {tiempo(s.duration)}
              <select
                value={choices[s.id] ?? ""}
                onChange={(e) => {
                  reset();
                  setChoices({ ...choices, [s.id]: e.target.value });
                }}
              >
                <option value="">Cualquier profesional</option>
                {team
                  .filter((m) => m.services.includes(s.id))
                  .map((m) => (
                    <option value={m.id} key={m.id}>
                      {m.name}
                      {(s.maximum ?? s.price) > s.price
                        ? " · " + pesos(m.rates[s.id])
                        : ""}
                    </option>
                  ))}
              </select>
            </label>
          ))}
          <label>
            Fecha
            <input
              type="date"
              min={today}
              max={avanzar(today, 59)}
              value={day}
              onChange={(e) => {
                if (e.target.validity.valid && e.target.value) {
                  reset();
                  setDay(e.target.value);
                }
              }}
            />
          </label>
          <div className="slots">
            {times === null
              ? "Buscando horarios…"
              : times.length
                ? times.map(({ time: t }) => (
                    <button
                      key={t}
                      aria-pressed={t === time}
                      onClick={() => setTime(t)}
                    >
                      {hora(t)}
                    </button>
                  ))
                : "No hay horarios. Prueba con otro día."}
          </div>
          <button
            className="primary"
            disabled={!time}
            onClick={() => setStep(1)}
          >
            Continuar · {variable ? "desde " : ""}
            {pesos(total)} <ArrowRight size={17} />
          </button>
        </>
      ) : step === 1 ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            submit(
              {
                name,
                phone,
                items: confirmados,
                time,
                ...keys,
                consent: true,
                reminders,
                email: form.get("email") || undefined,
                challenge: form.get("cf-turnstile-response") || undefined,
              },
              2,
            );
          }}
        >
          <p>
            {dia(day)} · {hora(time)} · {pesos(total)}
          </p>
          {selected.map((s, i) => (
            <p key={s.id}>
              {s.name} · {profesionales[i]?.name} · {pesos(precios[i])}
            </p>
          ))}
          <strong>
            Usa datos ficticios. No se enviarán mensajes ni se harán cobros.
          </strong>
          <label>
            Nombre
            <input
              value={name}
              required
              minLength={2}
              maxLength={70}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Celular colombiano
            <input
              type="tel"
              pattern="3[0-9]{9}"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </label>
          <label className="consent">
            <input type="checkbox" required />
            Acepto guardar estos datos de prueba para agendar la cita.
          </label>
          <label className="consent">
            <input
              type="checkbox"
              checked={reminders}
              onChange={(e) => optIn(e.target.checked)}
            />
            Autorizo la confirmación y los recordatorios simulados.
          </label>
          {reminders && (
            <label>
              Correo de respaldo opcional
              <input
                type="email"
                name="email"
                placeholder="prueba@example.test"
                maxLength={254}
              />
            </label>
          )}
          {!manual && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && (
            <>
              <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" />
              <div
                className="cf-turnstile"
                data-action="booking"
                data-sitekey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
              />
            </>
          )}
          <button disabled={pending} className="primary">
            Confirmar cita de prueba
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={reset}
            className="outline"
          >
            Volver a horarios
          </button>
        </form>
      ) : step === 4 ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const value = new FormData(e.currentTarget).get("newTime");
            const newTime = new Date(value + ":00-05:00").toISOString();
            submit(
              { action: "manage", token: keys.token, time: newTime },
              5,
            ).then((ok) => {
              if (ok) setTime(newTime);
            });
          }}
        >
          <p>
            Elige otra hora de Cali para las mismas profesionales. Se permite un
            cambio.
          </p>
          <label>
            Nuevo horario
            <input name="newTime" type="datetime-local" required step="900" />
          </label>
          <button disabled={pending} className="primary">
            Guardar cambio
          </button>
          <button type="button" className="outline" onClick={() => setStep(2)}>
            Volver
          </button>
        </form>
      ) : (
        <>
          <CheckCircle2 size={34} />
          <p>
            {step === 3
              ? "El horario quedó libre."
              : new Date(time).toLocaleString("es-CO", {
                  timeZone: "America/Bogota",
                  dateStyle: "long",
                  timeStyle: "short",
                })}
          </p>
          <p>
            Esta simulación solo afecta la agenda local. No se han enviado datos
            al salón.
          </p>
          {step !== 3 && <Enlace slug={slug} token={keys.token} />}
          <Link
            className="primary"
            href={"/agenda?day=" + fecha(new Date(time))}
          >
            Ver en la agenda
          </Link>
          {numero && (
            <a
              className="outline"
              target="_blank"
              rel="noreferrer"
              href={
                "https://wa.me/" +
                numero +
                "?text=" +
                encodeURIComponent(
                  "[Prueba de SalonYa] " +
                    (step === 3
                      ? "Cancelación"
                      : step === 5
                        ? "Reprogramación"
                        : "Reserva") +
                    " de " +
                    selected.map((s) => s.name).join(", ") +
                    " · " +
                    dia(fecha(new Date(time))) +
                    " a las " +
                    hora(time) +
                    " (Cali). Esta es una simulación.",
                )
              }
            >
              Abrir WhatsApp de prueba
            </a>
          )}
          {step === 2 && (
            <button
              disabled={pending}
              className="outline"
              onClick={() => setStep(4)}
            >
              Reprogramar
            </button>
          )}
          {step !== 3 && (
            <button
              className="outline"
              disabled={pending}
              onClick={() =>
                submit({ action: "manage", token: keys.token, time: null }, 3)
              }
            >
              Cancelar cita
            </button>
          )}
          <button onClick={done} className="outline">
            Finalizar
          </button>
        </>
      )}
      {message && <p role="alert">{message}</p>}
    </>
  );
}
