import { z } from "zod";
import { sql } from "drizzle-orm";
import { acceso } from "@/server/auth/sesion";
import { withTenant } from "@/server/db";
import { fecha, avanzar } from "@/lib/fechas";
import { pesos } from "@/lib/dinero";
type Reporte = {
  sales: number;
  commission: number;
  attended: number;
  missed: number;
  previous: number;
  previous_missed: number;
  clients: number;
  repeat: number;
  team: {
    member_id: string;
    name: string;
    amount: number;
    commission: number;
  }[];
};
const pct = (n: number) =>
  n.toLocaleString("es-CO", { style: "percent", maximumFractionDigits: 1 });
export async function Reportes({
  desde,
  hasta,
}: {
  desde?: string;
  hasta?: string;
}) {
  const { user, business_id: b } = await acceso(["owner"]);
  const hoy = fecha();
  const start = z.iso.date().safeParse(desde ?? hoy.slice(0, 8) + "01").data;
  const end = z.iso.date().safeParse(hasta ?? hoy).data;
  const days =
    start && end ? (Date.parse(end) - Date.parse(start)) / 86400000 + 1 : 0;
  const valid =
    start && end && days >= 1 && days <= 366 && start >= "1900-01-01";
  const r = valid
    ? await withTenant(
        user,
        b,
        async (tx) =>
          (
            await tx.execute<{ r: Reporte }>(
              sql`select salon.report_period(${b},${start},${end}) r`,
            )
          )[0].r,
      ).catch(() => null)
    : null;
  const rate =
    r && r.attended + r.missed ? r.missed / (r.attended + r.missed) : null;
  const base = r?.previous ? r.previous_missed / r.previous : null;
  return (
    <section>
      <h3>Reportes del salón</h3>
      <form className="my-5">
        <input type="hidden" name="tab" value="Reportes" />
        <label>
          Desde
          <input required name="desde" type="date" defaultValue={start} />
        </label>
        <label>
          Hasta
          <input required name="hasta" type="date" defaultValue={end} />
        </label>
        <button className="primary">Consultar</button>
      </form>
      {!r ? (
        <p role="alert">
          {valid
            ? "No se pudo consultar el reporte."
            : "Elige entre 1 y 366 días consecutivos desde 1900."}
        </p>
      ) : (
        <>
          <div className="balance">
            <div>
              <span className="eyebrow">Ventas · COP</span>
              <h3>{pesos(r.sales)}</h3>
            </div>
            <div>
              Comisiones<h3>{pesos(r.commission)}</h3>
            </div>
          </div>
          <div className="medios">
            {[
              ["Atendidas", r.attended],
              ["No asistieron", r.missed],
              ["Inasistencia", rate === null ? "Sin datos" : pct(rate)],
              ["Clientas recurrentes", r.repeat + " de " + r.clients],
            ].map(([k, v]) => (
              <div key={k}>
                {k}
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <p>
            Se cuentan clientas con dos o más visitas atendidas en el periodo.
            La inasistencia excluye citas canceladas y sin resultado.
          </p>
          <article>
            <div>
              <h4>Meta de reducción del 30 %</h4>
              <p>
                Periodo anterior del {avanzar(start!, -days)} al{" "}
                {avanzar(start!, -1)} ·{" "}
                {base === null ? "Sin datos" : pct(base)}
              </p>
              <b>
                {base && rate !== null
                  ? (rate <= base * 0.7 ? "Meta alcanzada" : "Meta pendiente") +
                    " · " +
                    pct((base - rate) / base) +
                    " de reducción"
                  : "Sin base suficiente para comparar"}
              </b>
            </div>
          </article>
          <h3>Por profesional</h3>
          <p>
            Ventas por fecha de caja en Cali. El detalle incluye servicios y
            conserva la comisión original.
          </p>
          {!r.team.length && <p>Sin servicios cobrados en este periodo.</p>}
          {r.team.map((t) => (
            <article key={t.member_id}>
              <h4>{t.name}</h4>
              <span>Servicios · {pesos(t.amount)}</span>
              <b>Comisión · {pesos(t.commission)}</b>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
