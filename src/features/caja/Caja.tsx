import { Banknote, Landmark, Smartphone, CreditCard } from "lucide-react";
import { hora, fecha } from "@/lib/fechas";
import { pesos } from "@/lib/dinero";
import { Cerrar, Editor } from "./Controles";
import {
  medios,
  metodos,
  type Producto,
  type Recibo,
  type Resumen,
} from "./modelo";
import "./caja.css";
const iconos = {
  cash: Banknote,
  card: CreditCard,
  transfer: Landmark,
  nequi: Smartphone,
};
export function Caja({
  day,
  owner,
  resumen,
  cerrada,
  productos,
  recibos,
}: {
  day: string;
  owner: boolean;
  resumen: Resumen;
  cerrada: string | null;
  productos: Producto[];
  recibos: Recibo[];
}) {
  const hoy = fecha();
  return (
    <section className="caja">
      <div className="encabezadoCaja">
        <h3>Caja {day === hoy ? "de hoy" : "del día"}</h3>
        <form>
          <input type="hidden" name="tab" value="Caja" />
          <label>
            Fecha en Cali
            <input
              type="date"
              name="day"
              max={hoy}
              defaultValue={day}
              required
            />
          </label>
          <button className="outline">Consultar</button>
        </form>
      </div>
      <div className="balance">
        <div>
          <span className="eyebrow">
            {cerrada ? "Cerrada a las " + hora(cerrada) : "Abierta"} ·{" "}
            {resumen.sales} {resumen.sales === 1 ? "venta" : "ventas"}
          </span>
          <h3>{pesos(resumen.total)}</h3>
          <p>
            Servicios {pesos(resumen.total - resumen.products)} · Productos{" "}
            {pesos(resumen.products)}
          </p>
        </div>
        {!cerrada && day <= hoy && (
          <Cerrar day={day} methods={resumen.methods} />
        )}
      </div>
      <div className="medios">
        {metodos.map((k) => {
          const Icon = iconos[k];
          return (
            <div key={k}>
              <Icon size={20} />
              {medios[k]}
              <strong>{pesos(resumen.methods[k])}</strong>
            </div>
          );
        })}
      </div>
      <div className="encabezadoCaja">
        <h3>Comisiones</h3>
        <b>{pesos(resumen.commission)}</b>
      </div>
      {!resumen.professionals.length && (
        <p>Aún no hay servicios cobrados para este día.</p>
      )}
      {resumen.professionals.map((m) => (
        <article key={m.member_id}>
          <div>
            <h4>{m.name}</h4>Servicios · {pesos(m.amount)}
          </div>
          <b>{pesos(m.commission)}</b>
        </article>
      ))}
      <details className="recibos">
        <summary>Ventas del día ({recibos.length})</summary>
        {!recibos.length && <p>Sin ventas registradas.</p>}
        {recibos.map((r) => (
          <article key={r.id}>
            <div>
              <h4>
                {hora(r.closed_at)} · {pesos(r.total_cop)}
              </h4>
              {r.lines.map((l, i) => (
                <p key={i}>
                  {l.quantity} × {l.label}
                  {l.professional && " · " + l.professional} · {pesos(l.amount)}
                </p>
              ))}
            </div>
            <div>
              {metodos.map((k) =>
                r.payments[k] ? (
                  <p key={k}>
                    {medios[k]} · {pesos(r.payments[k])}
                  </p>
                ) : null,
              )}
            </div>
          </article>
        ))}
      </details>
      <div className="encabezadoCaja">
        <h3>Inventario actual</h3>
        {owner && <Editor />}
      </div>
      {!productos.length && <p>Aún no hay productos disponibles.</p>}
      {productos.map((p) => (
        <article key={p.id}>
          <div>
            <h4>{p.name}</h4>
            {pesos(p.price_cop)} · {p.stock} unidades{" "}
            {!p.is_active ? "· Inactivo" : !p.stock ? "· Agotado" : ""}
          </div>
          {owner && <Editor key={p.revision} item={p} />}
        </article>
      ))}
    </section>
  );
}
