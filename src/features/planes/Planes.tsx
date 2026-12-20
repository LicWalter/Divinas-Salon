import { fecha, avanzar } from "@/lib/fechas";
import { headers } from "next/headers";
import { entornoLocal } from "@/server/suscripciones/local";
import { Confirmar } from "./Confirmar";
import { pesos } from "@/lib/dinero";
import Link from "next/link";

export type Nivel = {
  code: string;
  monthly_cop: number;
  max_members: number | null;
  max_appointments_month: number | null;
};
export type Derechos = Omit<Nivel, "code" | "monthly_cop"> & {
  billing_revision: number;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  next_retry_at: string | null;
  plan_id: string;
  enabled: boolean;
  accounts: number;
  used: number;
  status: string;
  trial_ends_at: string | null;
  grace_ends_at: string | null;
};
const nombre = (k: string) =>
  ({ free: "Gratis", pro: "Pro", plus: "Plus" })[k] ?? k;
const estado = {
  APPROVED: "Aprobado",
  DECLINED: "Rechazado",
  PENDING: "Pendiente",
  ERROR: "Error",
  VOIDED: "Anulado",
};
const tipo = {
  initial: "Alta",
  change: "Cambio",
  renew: "Renovación",
  retry: "Reintento",
};
export type Intento = {
  reference: string;
  created_at: string;
  status: keyof typeof estado;
  kind: keyof typeof tipo;
  plan_id: string;
  amount_cop: number;
};
const instante = (v: string) =>
  new Date(v).toLocaleString("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Bogota",
  });
function Uso({
  label,
  n,
  limit,
}: {
  label: string;
  n: number;
  limit: number | null;
}) {
  return (
    <div>
      <span>{label}</span>
      <h4>
        {n} {limit === null ? "· Sin límite" : "de " + limit}
      </h4>
      {limit !== null && (
        <>
          <progress value={Math.min(n, limit)} max={limit} aria-label={label} />
          {n >= limit && <p>Cupo agotado</p>}
        </>
      )}
    </div>
  );
}
export async function Planes({
  plan,
  niveles,
  day,
  intentos,
}: {
  plan: Derechos;
  niveles: Nivel[];
  day: string;
  intentos: Intento[];
}) {
  const simular = entornoLocal((await headers()).get("host"));
  const rev = plan.billing_revision;
  const pendiente = intentos.find((i) => i.status === "PENDING");
  const amount = niveles.find((n) => n.code === plan.plan_id)?.monthly_cop ?? 0;
  const ultimo = intentos[0];
  const mora = plan.status === "grace" || plan.status === "past_due";
  const hoy = fecha();
  const mes = (d: string) =>
    new Date(d + "T12:00:00-05:00").toLocaleDateString("es-CO", {
      month: "long",
      year: "numeric",
      timeZone: "America/Bogota",
    });
  const meses = [
    hoy,
    avanzar(hoy.slice(0, 8) + "01", 32),
    avanzar(avanzar(hoy.slice(0, 8) + "01", 32).slice(0, 8) + "01", 32),
  ];
  const prueba = plan.status === "trialing";
  return (
    <section className="planes">
      <h3>
        Plan {nombre(plan.plan_id)}
        {prueba ? " · Prueba" : ""}
      </h3>
      {ultimo &&
        ["initial", "change"].includes(ultimo.kind) &&
        ["ERROR", "DECLINED", "VOIDED"].includes(ultimo.status) && (
          <p role="status">
            Último intento de {nombre(ultimo.plan_id)} · {estado[ultimo.status]}
            . Se conservó el plan anterior.
          </p>
        )}
      {prueba && plan.trial_ends_at && (
        <p>
          La prueba termina el {instante(plan.trial_ends_at)}. Volverás al plan
          Gratis automáticamente, sin cobros.
        </p>
      )}
      {plan.status === "grace" && plan.grace_ends_at && (
        <p>Periodo de gracia hasta el {instante(plan.grace_ends_at)}.</p>
      )}
      {!plan.enabled && (
        <p role="alert">
          Plan inactivo. Las nuevas altas y reservas están suspendidas.
        </p>
      )}
      {pendiente ? (
        <div className="estadoPlan">
          <div>
            <b>Pago pendiente · {nombre(pendiente.plan_id)}</b>
            <p>
              Falta confirmar {pesos(pendiente.amount_cop)} COP. El intento
              conserva su referencia.
            </p>
          </div>
          {simular && (
            <Confirmar
              rev={rev}
              op="resolve"
              label="Resolver pendiente"
              amount={pendiente.amount_cop}
              detail="Simula la respuesta a la orden abierta."
            />
          )}
        </div>
      ) : (
        (mora || (!prueba && plan.plan_id !== "free")) && (
          <div className="estadoPlan">
            <div>
              <b>
                {mora
                  ? "Pago por regularizar"
                  : plan.cancel_at_period_end
                    ? "Renovación cancelada"
                    : "Renovación mensual"}
              </b>
              {mora ? (
                <p>
                  {plan.next_retry_at && plan.enabled
                    ? "Próximo reintento el " +
                      instante(plan.next_retry_at) +
                      " · "
                    : ""}
                  Puedes reintentar o volver a Gratis.
                </p>
              ) : (
                plan.current_period_end && (
                  <p>
                    {plan.cancel_at_period_end
                      ? "Volverás a Gratis el "
                      : "Próximo pago simulado de " + pesos(amount) + " el "}
                    {instante(plan.current_period_end)}.
                  </p>
                )
              )}
            </div>
            {simular && (
              <div className="flex flex-wrap gap-2">
                {mora ? (
                  <>
                    <Confirmar
                      rev={rev}
                      op="retry"
                      label="Reintentar pago"
                      amount={amount}
                      detail="Si se aprueba, el plan volverá a estar activo."
                    />
                    {plan.status === "grace" && (
                      <Confirmar
                        rev={rev}
                        op="expire"
                        label="Simular fin de gracia"
                        detail="Se suspenderán las nuevas reservas y altas del equipo."
                      />
                    )}
                  </>
                ) : plan.cancel_at_period_end ? (
                  <>
                    <Confirmar
                      rev={rev}
                      op="resume"
                      label="Reactivar renovación"
                      detail="Se restablecerá la renovación mensual al vencimiento."
                    />
                    <Confirmar
                      rev={rev}
                      op="expire"
                      label="Simular fin del periodo"
                      detail="Se aplicarán ahora los límites de Gratis."
                    />
                  </>
                ) : (
                  <>
                    <Confirmar
                      rev={rev}
                      op="renew"
                      label="Simular renovación"
                      amount={amount}
                      detail="Adelanta la próxima renovación. Si falla, tendrás tres días de gracia."
                    />
                    <Confirmar
                      rev={rev}
                      op="cancel"
                      label="Cancelar renovación"
                      detail="Conservarás el plan hasta el final del periodo. Después volverás a Gratis sin perder citas."
                    />
                  </>
                )}
              </div>
            )}
          </div>
        )
      )}
      <div className="tabs my-5">
        {meses.map((d) => (
          <Link
            href={"/agenda?tab=Planes&day=" + d}
            key={d}
            className={mes(d) === mes(day) ? "primary" : "outline"}
          >
            {mes(d)}
          </Link>
        ))}
      </div>
      <article>
        <Uso
          label="Cuentas activas"
          n={plan.accounts}
          limit={plan.max_members}
        />
        <Uso
          label={"Reservas de " + mes(day)}
          n={plan.used}
          limit={plan.max_appointments_month}
        />
      </article>
      <p>
        Propiedad y recepción cuentan como integrantes. Cada visita cuenta una
        vez en el mes de la cita en Cali. Al cancelar se libera el cupo.
      </p>
      <div className="encabezadoCaja">
        <h3>Planes mensuales</h3>
        <b>Simulación local · Sin cobros reales</b>
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        {niveles.map((n) => {
          const actual = n.code === plan.plan_id && plan.enabled;
          const exceso =
            n.max_members !== null && plan.accounts > n.max_members;
          return (
            <article
              data-actual={actual}
              key={n.code}
              className="flex-col !items-start"
            >
              <div>
                <h4>
                  {nombre(n.code)}{" "}
                  {actual && <b>· {prueba ? "En prueba" : "Actual"}</b>}
                </h4>
                <strong className="precioPlan">{pesos(n.monthly_cop)}</strong>{" "}
                COP / mes
                <p>
                  {n.max_members === null
                    ? "Cuentas ilimitadas"
                    : n.max_members + " cuentas"}
                </p>
                <p>
                  {n.max_appointments_month === null
                    ? "Reservas ilimitadas"
                    : n.max_appointments_month + " reservas al mes"}
                </p>
              </div>
              {simular && !pendiente && (
                <div className="flex gap-2 flex-wrap">
                  {n.code === "free"
                    ? (mora || prueba) && (
                        <Confirmar
                          rev={rev}
                          op="free"
                          label="Volver a Gratis"
                          detail="Termina el plan de inmediato y conserva el historial y las citas."
                        />
                      )
                    : !mora &&
                      (!actual || prueba) &&
                      (exceso ? (
                        <p>Reduce el equipo para elegir este plan.</p>
                      ) : (
                        <Confirmar
                          rev={rev}
                          op={n.code}
                          amount={n.monthly_cop}
                          label={"Elegir " + nombre(n.code)}
                          detail="La aprobación inicia un mes nuevo con renovación automática. Reemplaza el periodo actual sin prorrateo."
                        />
                      ))}
                  {n.code === "pro" &&
                    plan.plan_id === "free" &&
                    !plan.trial_ends_at &&
                    plan.enabled &&
                    !plan.cancel_at_period_end && (
                      <Confirmar rev={rev} op="trial" label="Probar 14 días" />
                    )}
                </div>
              )}
            </article>
          );
        })}
      </div>
      <h3>Historial de suscripción</h3>
      <p>
        Últimos 12 intentos en hora de Cali. Estos movimientos no afectan la
        caja.
      </p>
      {!intentos.length ? (
        <p>Aún no hay pagos simulados.</p>
      ) : (
        <ol className="historialPlan">
          {intentos.map((i) => (
            <li key={i.reference}>
              <div>
                <strong>
                  {tipo[i.kind]} · {nombre(i.plan_id)}
                </strong>
                <small>
                  {instante(i.created_at)} · Ref. {i.reference.slice(0, 8)}
                </small>
              </div>
              <div>
                <strong>{pesos(i.amount_cop)}</strong>
                <small data-estado={i.status}>{estado[i.status]}</small>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
