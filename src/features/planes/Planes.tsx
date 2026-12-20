import { z } from "zod";
import { sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { local, withTenant } from "@/server/db";
import { acceso } from "@/server/auth/sesion";
import { fecha, avanzar } from "@/lib/fechas";
import Link from "next/link";

export type Nivel = {
  code: string;
  max_members: number | null;
  max_appointments_month: number | null;
};
export type Derechos = Omit<Nivel, "code"> & {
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
async function simular(form: FormData) {
  "use server";
  const { user, business_id: b } = await acceso(["owner"]);
  const target = z
    .enum(["free", "trial", "pro", "plus"])
    .safeParse(form.get("plan"));
  if (!local() || !target.success) redirect("/agenda?tab=Planes&error=plan");
  const [r] = await withTenant(user, b, async (tx) => {
    await tx.execute(sql`select set_config('app.simulation','on',true)`);
    return tx.execute(sql`select salon.simulate_plan(${b},${target.data}) ok`);
  });
  revalidatePath("/agenda");
  redirect("/agenda?tab=Planes" + (r.ok ? "&plan=ok" : "&error=plan"));
}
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
export function Planes({
  plan,
  niveles,
  day,
  ok,
}: {
  plan: Derechos;
  niveles: Nivel[];
  day: string;
  ok: boolean;
}) {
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
      {ok && <p role="status">Plan actualizado en la simulación.</p>}
      {prueba && plan.trial_ends_at && (
        <p>
          La prueba termina el {fecha(new Date(plan.trial_ends_at))}. Volverás
          al plan Gratis automáticamente, sin cobros.
        </p>
      )}
      {plan.status === "grace" && plan.grace_ends_at && (
        <p>Periodo de gracia hasta el {fecha(new Date(plan.grace_ends_at))}.</p>
      )}
      {!plan.enabled && (
        <p role="alert">
          Plan inactivo. Las nuevas altas y reservas están suspendidas.
        </p>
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
      <h3>Planes de prueba local</h3>
      <p>
        Los cambios modifican los límites de este salón. No se genera ningún
        cargo.
      </p>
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
                <h4>{nombre(n.code)}</h4>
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
              {exceso ? (
                <p>Reduce el equipo para elegir este plan.</p>
              ) : (
                <form action={simular}>
                  {!local() ? (
                    <b>{actual ? "Plan actual" : "Simulación solo en local"}</b>
                  ) : actual && !prueba ? (
                    <b>Plan actual</b>
                  ) : (
                    <button className="outline" name="plan" value={n.code}>
                      Simular {nombre(n.code)}
                    </button>
                  )}
                  {n.code === "pro" &&
                    plan.plan_id === "free" &&
                    !plan.trial_ends_at &&
                    plan.enabled &&
                    local() && (
                      <button className="primary" name="plan" value="trial">
                        Probar 14 días
                      </button>
                    )}
                </form>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
