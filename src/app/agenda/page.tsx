import {Miembro,Revocar} from "@/features/equipo/Integrantes";
import { Servicios } from "@/features/servicios/Servicios";
import Link from "next/link";
import { acceso } from "@/server/auth/sesion";
import { salir } from "@/features/acceso/actions";
import { secciones, nombres } from "@/features/acceso/reglas";
import { Invitar } from "@/features/acceso/Campos";
import { redirect } from "next/navigation";
import { actualizar, jornada } from "@/features/agenda/actions";
import { panel } from "@/features/agenda/queries";
import { Refresh } from "@/features/agenda/Refresh";
import { pesos, comision } from "@/lib/dinero";
import { dia, hora, fecha } from "@/lib/fechas";
export const metadata = { title: "Mi salón · SalonYa" };
const estados: Record<string, string> = {
  confirmed: "Confirmada",
  completed: "Atendida",
  cancelled: "Cancelada",
  no_show: "No asistió",
};
const medios: Record<string, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
  nequi: "Nequi",
};
export default async function Agenda({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    q?: string;
    day?: string;
    error?: string;
    saved?: string;
  }>;
}) {
  const actor = await acceso();
  const tabs = secciones[actor.role];
  const piloto = actor.slug === "divinas-salon";
  const { tab = "Agenda", q = "", day = "", error, saved } = await searchParams;
  if (!tabs.includes(tab)) redirect("/agenda");
  const datos = await panel(actor, tab).catch(() => null);
  if (!datos)
    return (
      <main className="wrap panel">
        <h2>Agenda desconectada</h2>
        <p>Inicia la base de datos local de SalonYa.</p>
        <Link href="/">Volver al salón</Link>
      </main>
    );
  const { citas, productos, servicios, lineas, equipo } = datos;
  const activos=equipo.filter(m=>m.is_active).length;
 const limite=datos.plan?.max_members;
 const lleno=!datos.plan?.enabled||(limite!=null&&activos>=limite);
 const visibles = citas.filter(
    (c) =>
      (tab === "Clientas" || c.status !== "cancelled") &&
      (!day || fecha(new Date(c.starts_at)) === day) &&
      (c.full_name + " " + c.detail).toLowerCase().includes(q.toLowerCase()),
  );
  const ingreso = lineas.reduce((sum, l) => sum + l.amount, 0);
  return (
    <main className="wrap panel">
      <div className="heading">
        <h2>{actor.name}</h2>
        <div className="flex gap-3 flex-wrap">
          {piloto && (
            <Link href="/" className="outline">
              Volver al salón
            </Link>
          )}
          <form action={salir}>
            <button className="outline">Cerrar sesión</button>
          </form>
        </div>
      </div>
      <p>
        {actor.display_name} · {nombres[actor.role]} ·{" "}
        {piloto ? "Demo de Cali" : "/" + actor.slug}
      </p>
      {error && (
        <p role="alert">
          {error === "hora"
            ? "Revisa el orden de las horas y las citas que ya ocupan ese intervalo."
            : "La cita o las existencias cambiaron. Revisa la agenda."}
        </p>
      )}
      {saved && <p role="status">Horario actualizado.</p>}
      <div className="tabs">
        {tabs.map((t) => (
          <Link
            key={t}
            href={"/agenda?tab=" + t}
            className={tab === t ? "primary" : "outline"}
          >
            {t}
          </Link>
        ))}
      </div>
      {actor.role === "stylist" ? (
        <>
          <Refresh />
          {tab === "Agenda" ? (
            <>
              <h3>Mi agenda</h3>
              {!datos.agendaPersonal.length && (
                <article>
                  Aún no tienes servicios asignados en la agenda.
                </article>
              )}
              {datos.agendaPersonal.map((t) => (
                <article key={t.starts_at}>
                  <h4>{t.service}</h4>
                  <p>
                    {dia(fecha(new Date(t.starts_at)))} · {hora(t.starts_at)} a{" "}
                    {hora(t.ends_at)}
                  </p>
                  <b>{estados[t.status]}</b>
                </article>
              ))}
            </>
          ) : (
            <>
              <h3>Mis comisiones</h3>
              <article>
                Acumulado de ventas registradas{" "}
                <b>
                  {pesos(
                    datos.misLineas.reduce(
                      (n, l) => n + comision(l.amount, l.bps),
                      0,
                    ),
                  )}
                </b>
              </article>
            </>
          )}
        </>
      ) : tab === "Agenda" || tab === "Clientas" ? (
        <>
          <Refresh />
          <h3>
            {tab === "Agenda" ? "Agenda del salón" : "Historial por clienta"}
          </h3>
          <form className="agendaSearch">
            <input type="hidden" name="tab" value={tab} />
            <label className="flex-1 min-w-44">
              Buscar
              <input
                type="search"
                name="q"
                aria-label="Filtrar citas"
                placeholder="Nombre, profesional o servicio"
                defaultValue={q}
              />
            </label>
            <label>
              Fecha en Cali
              <input name="day" type="date" defaultValue={day} />
            </label>
            <button className="primary">Filtrar</button>
            {(day || q) && (
              <Link href={"/agenda?tab=" + tab} className="outline">
                Limpiar filtros
              </Link>
            )}
          </form>
          {!visibles.length && (
            <article>
              {day || q
                ? "No hay citas con estos filtros."
                : "Aún no hay citas para mostrar."}{" "}
              {piloto && (
                <Link href="/#servicios" className="textLink">
                  Crear una reserva de prueba
                </Link>
              )}
            </article>
          )}
          {visibles.map((c) => (
            <article key={c.id}>
              <div>
                <span className="eyebrow">
                  {dia(fecha(new Date(c.starts_at)))} · {hora(c.starts_at)}
                </span>
                <h4>
                  {c.full_name} · {pesos(c.total)}
                </h4>
                <p>{c.detail}</p>
                <b>{c.paid ? "Pagada" : estados[c.status]}</b>
              </div>
              {tab === "Agenda" &&
                !c.paid &&
                ["confirmed", "completed"].includes(c.status) && (
                  <form action={actualizar}>
                    <input type="hidden" name="id" value={c.id} />
                    {c.status === "confirmed" ? (
                      <>
                        <button
                          className="primary"
                          name="action"
                          value="completed"
                        >
                          Marcar atendida
                        </button>
                        <button
                          className="outline"
                          name="action"
                          value="no_show"
                        >
                          No asistió
                        </button>
                        <button
                          className="outline"
                          name="action"
                          value="cancelled"
                        >
                          Cancelar
                        </button>
                      </>
                    ) : (
                      <>
                        <label>
                          Producto
                          <select name="product" defaultValue="">
                            <option value="">Sin producto</option>
                            {productos.map((p) => (
                              <option
                                key={p.id}
                                value={p.id}
                                disabled={!p.stock}
                              >
                                {p.name} · Total {pesos(c.total + p.price_cop)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Pago
                          <select name="action">
                            {Object.entries(medios).map(([key, name]) => (
                              <option key={key} value={key}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button className="primary">Registrar pago</button>
                      </>
                    )}
                  </form>
                )}
            </article>
          ))}
        </>
      ) : tab === "Servicios" ? (
        <Servicios filas={servicios} piloto={piloto} />
      ) : tab === "Equipo" ? (
 <section className="equipoPanel">
 <div className="tituloEquipo"><h3>Mi equipo</h3>
 <div className="cupoEquipo"><b>Plan {datos.plan?.plan_id==="free"?"gratuito":datos.plan?.plan_id}</b><span>{activos} de {limite??"∞"} cuentas activas</span></div></div>
 <p>Todos los roles ocupan un cupo, incluida tu cuenta. Los códigos pendientes no reservan lugar.</p>
 {!piloto&&<><Invitar lleno={lleno}/>
 {datos.pendientes.map(c=><article key={c.id}><span>{nombres[c.role]} · Vence el {dia(fecha(new Date(c.expires_at)))} a las {hora(c.expires_at)}</span><Revocar id={c.id}/></article>)}</>}
 {equipo.filter(m=>m.role==="owner").map(m=><div className="propietaria" key={m.id}>{m.display_name} · Propiedad</div>)}
 {equipo.filter(m=>m.role!=="owner").map(m=>
 <Miembro key={m.id} m={m} opciones={datos.opciones} asignadas={datos.asignaciones.filter(a=>a.member_id===m.id)} lleno={lleno}>
 <details className="w-full">
                  <summary className="cursor-pointer py-3">
                    Jornada y bloqueos de {m.display_name}
                  </summary>
                  {datos.horarios
                    .filter((h) => h.member_id === m.id)
                    .map((h) => (
                      <form action={jornada} key={h.weekday} className="my-3">
                        <input type="hidden" name="kind" value="hours" />
                        <input type="hidden" name="id" value={m.id} />
                        <input type="hidden" name="day" value={h.weekday} />
                        <b className="w-24">
                          {
                            [
                              "Domingo",
                              "Lunes",
                              "Martes",
                              "Miércoles",
                              "Jueves",
                              "Viernes",
                              "Sábado",
                            ][h.weekday]
                          }
                        </b>
                        <label>
                          Entrada
                          <input
                            name="start"
                            type="time"
                            required
                            defaultValue={h.opens}
                          />
                        </label>
                        <label>
                          Salida
                          <input
                            name="end"
                            type="time"
                            required
                            defaultValue={h.closes}
                          />
                        </label>
                        <button className="outline">Guardar jornada</button>
                      </form>
                    ))}
                  {Array.from({length:7},(_,i)=>i).some(i=>!datos.horarios.some(h=>h.member_id===m.id&&h.weekday===i))&&<form action={jornada} className="my-3">
 <input type="hidden" name="kind" value="hours"/><input type="hidden" name="id" value={m.id}/>
 <label>Día sin jornada<select name="day">{["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"].map((d,i)=>datos.horarios.some(h=>h.member_id===m.id&&h.weekday===i)?null:<option value={i} key={d}>{d}</option>)}</select></label>
 <label>Entrada<input type="time" required name="start"/></label><label>Salida<input type="time" required name="end"/></label><button className="outline">Guardar jornada</button></form>}
 <form action={jornada}>
                    <input type="hidden" name="id" value={m.id} />
                    <label>
                      Bloquear desde
                      <input type="datetime-local" name="start" required />
                    </label>
                    <label>
                      Hasta
                      <input type="datetime-local" name="end" required />
                    </label>
                    <button className="primary">Bloquear horas</button>
                  </form>
                  {datos.bloqueos
                    .filter((x) => x.member_id === m.id)
                    .map((x) => (
                      <form key={x.id} action={jornada}>
                        <input type="hidden" name="id" value={x.id} />
                        <input type="hidden" name="kind" value="remove" />
                        <p>
                          {fecha(new Date(x.starts))} {hora(x.starts)} –{" "}
                          {fecha(new Date(x.ends))} {hora(x.ends)}
                        </p>
                        <button className="outline">Quitar bloqueo</button>
                      </form>
                    ))}
                </details>
 </Miembro>)}
 {equipo.length===1&&<article>Aún no hay integrantes. Genera un código para invitar a tu equipo.</article>}
 </section>
 ) : (
 <>
 <Refresh />
          <h3>Caja de hoy · {pesos(ingreso)}</h3>
          <article>
            {Object.entries(medios).map(([key, name]) => (
              <div key={key}>
                {name}
                <h4>
                  {pesos(
                    lineas
                      .filter((l) => l.method === key)
                      .reduce((sum, l) => sum + l.amount, 0),
                  )}
                </h4>
              </div>
            ))}
          </article>
          <h3>Comisiones</h3>
          {equipo
            .filter((m) => m.role === "stylist")
            .map((m) => (
              <article key={m.id}>
                <h4>{m.display_name}</h4>
                <b>
                  {pesos(
                    lineas
                      .filter((l) => l.member_id === m.id)
                      .reduce((sum, l) => sum + comision(l.amount, l.bps), 0),
                  )}
                </b>
              </article>
            ))}
          <h3>Productos disponibles</h3>
          {productos.map((p) => (
            <article key={p.id}>
              {p.name} · {p.stock} unidades <b>{pesos(p.price_cop)}</b>
            </article>
          ))}
        </>
      )}
    </main>
  );
}
