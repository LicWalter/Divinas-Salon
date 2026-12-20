import { SinRed } from "@/features/agenda/SinRed";
import { createHash } from "node:crypto";
import { Reportes } from "@/features/agenda/Reportes";
import { Planes } from "@/features/planes/Planes";
import { Caja } from "@/features/caja/Caja";
import { Cobro } from "@/features/caja/Controles";
import { z } from "zod";
import { BuscarCitas } from "@/features/agenda/BuscarCitas";
import { Directorio } from "@/features/agenda/Clientas";
import { Perfil } from "@/features/agenda/Perfil";
import { Manual } from "@/features/agenda/Manual";
import { Publicacion } from "@/features/servicios/Publicacion";
import { Jornadas } from "@/features/jornadas/Jornadas";
import { Miembro, Revocar } from "@/features/equipo/Integrantes";
import { Servicios } from "@/features/servicios/Servicios";
import Link from "next/link";
import { acceso } from "@/server/auth/sesion";
import { salir } from "@/features/acceso/actions";
import { ControlEnlace } from "@/features/agenda/ControlEnlace";
import { secciones, nombres } from "@/features/acceso/reglas";
import { Invitar } from "@/features/acceso/Campos";
import { redirect } from "next/navigation";
import { actualizar } from "@/features/agenda/actions";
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
export default async function Agenda({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    desde?: string;
    hasta?: string;

    day?: string;
    profesional?: string;
    cliente?: string;
    perfil?: string;
    error?: string;
    ficha?: string;
  }>;
}) {
  const actor = await acceso();
  const tabs = secciones[actor.role];
  const piloto = actor.slug === "divinas-salon";
  const {
    tab = "Agenda",
    desde,
    hasta,
    day = "",
    error,
    ficha,
    profesional,
    cliente,
    perfil,
  } = await searchParams;
  if (!tabs.includes(tab)) redirect("/agenda");
  const diaLocal = z.iso.date().safeParse(day).data ?? fecha();
  const datos = await panel(
    actor,
    tab,
    diaLocal,
    z.uuid().safeParse(cliente).data,
  ).catch(() => null);
  if (!datos)
    return (
      <main className="wrap panel">
        <h2>Agenda desconectada</h2>
        <p>Inicia la base de datos local de SalonYa.</p>
        <Link href="/">Volver al salón</Link>
      </main>
    );
  const { citas, productos, servicios, equipo } = datos;
  const activos = equipo.filter((m) => m.is_active).length;
  const limite = datos.plan?.max_members;
  const lleno = !datos.plan?.enabled || (limite != null && activos >= limite);
  const clienta = datos.clientas.find((c) => c.id === cliente);
  const visibles = citas.filter((c) =>
    tab === "Clientas"
      ? c.customer_id === clienta?.id
      : c.status !== "cancelled" &&
        (!profesional || c.profesionales.includes(profesional)) &&
        fecha(new Date(c.starts_at)) === diaLocal,
  );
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
          <form id="salir" action={salir}>
            <button className="outline">Cerrar sesión</button>
          </form>
        </div>
      </div>
      <p>
        {actor.display_name} · {nombres[actor.role]} ·{" "}
        {piloto ? "Demo de Cali" : "/" + actor.slug}
      </p>
      <SinRed
        owner={createHash("sha256")
          .update(actor.user + actor.business_id + actor.role)
          .digest("hex")}
        day={diaLocal}
        rows={
          tab === "Agenda" && diaLocal === fecha()
            ? (actor.role === "stylist" ? datos.agendaPersonal : citas)
                .filter((c) => c.status !== "cancelled")
                .map(
                  (c) =>
                    hora(c.starts_at) +
                    " – " +
                    hora(c.ends_at) +
                    " · " +
                    estados[c.status],
                )
            : null
        }
      />
      {error && (
        <p role="alert">
          {error === "plan"
            ? "No se pudo cambiar el plan. Revisa el cupo y la disponibilidad de la prueba."
            : error === "ficha"
              ? "Indica una dirección y una ciudad para mostrar la ficha."
              : "La cita o las existencias cambiaron. Revisa la agenda."}
        </p>
      )}
      <div className="tabs">
        {tabs.map((t) => (
          <Link
            key={t}
            href={"/agenda?tab=" + t}
            aria-current={tab === t ? "page" : undefined}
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
              <form>
                <label>
                  Fecha en Cali
                  <input name="day" type="date" defaultValue={diaLocal} />
                </label>
                <button className="primary">Ver día</button>
              </form>
              <Jornadas
                nombre={actor.display_name}
                horarios={datos.horarios}
                ausencias={datos.bloqueos}
              />
              {!datos.agendaPersonal.length && (
                <article>No hay servicios asignados para este día.</article>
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
          {tab === "Clientas" ? (
            clienta ? (
              <>
                <Link className="textLink" href="/agenda?tab=Clientas">
                  Volver a clientas
                </Link>
                <Perfil cliente={clienta} resultado={perfil} />
                <h3>Visitas</h3>
              </>
            ) : (
              <>
                {perfil === "anonimo" && (
                  <p role="status">Ficha anonimizada.</p>
                )}
                <Directorio lista={datos.clientas} />
              </>
            )
          ) : (
            <>
              {datos.catalogo && (
                <div className="my-4">
                  <Manual
                    dia={diaLocal}
                    catalogo={datos.catalogo}
                    slug={actor.slug}
                    today={fecha()}
                  />
                </div>
              )}
              <form className="agendaSearch">
                <input type="hidden" name="tab" value={tab} />

                <label>
                  Fecha en Cali
                  <input name="day" type="date" defaultValue={diaLocal} />
                </label>
                <label>
                  Profesional
                  <select name="profesional" defaultValue={profesional}>
                    <option value="">Todas</option>
                    {datos.catalogo?.team.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="primary">Filtrar</button>
                {(day || profesional) && (
                  <Link href={"/agenda?tab=" + tab} className="outline">
                    Limpiar filtros
                  </Link>
                )}
              </form>
            </>
          )}
          {tab === "Agenda" && !visibles.length && (
            <article>
              {day || profesional
                ? "No hay citas con estos filtros."
                : "Aún no hay citas para mostrar."}{" "}
              {piloto && (
                <Link href="/#servicios" className="textLink">
                  Crear una reserva de prueba
                </Link>
              )}
            </article>
          )}
          <BuscarCitas
            activo={tab === "Agenda"}
            claves={visibles.map((c) => c.full_name + " " + c.detail)}
          >
            {visibles.map((c) => (
              <article key={c.id}>
                <div>
                  <span className="eyebrow">
                    {dia(fecha(new Date(c.starts_at)))} · {hora(c.starts_at)} –{" "}
                    {hora(c.ends_at)}
                  </span>
                  <h4>
                    {c.full_name} · {pesos(c.total)}
                  </h4>
                  <p>{c.detail}</p>
                  <b>{c.paid ? "Pagada" : estados[c.status]}</b>
                  {c.status === "confirmed" && c.attendance_reply && (
                    <p>
                      {c.attendance_reply === "yes"
                        ? "Asistencia confirmada"
                        : "Solicita cambio de horario"}
                    </p>
                  )}
                  {c.status === "confirmed" && c.future && (
                    <ControlEnlace id={c.id} slug={actor.slug} />
                  )}
                </div>
                {tab === "Agenda" && !c.paid && c.status === "confirmed" && (
                  <form action={actualizar}>
                    <input type="hidden" name="id" value={c.id} />
                    <button className="primary" name="action" value="completed">
                      Marcar atendida
                    </button>
                    <button className="outline" name="action" value="no_show">
                      No asistió
                    </button>
                    <button className="outline" name="action" value="cancelled">
                      Cancelar
                    </button>
                  </form>
                )}
                {tab === "Agenda" && !c.paid && c.status === "completed" && (
                  <Cobro id={c.id} base={c.total} productos={productos} />
                )}
              </article>
            ))}
          </BuscarCitas>
        </>
      ) : tab === "Reportes" ? (
        <Reportes desde={desde} hasta={hasta} />
      ) : tab === "Planes" ? (
        datos.plan ? (
          <Planes
            plan={datos.plan}
            niveles={datos.niveles}
            day={diaLocal}
            intentos={datos.intentos}
          />
        ) : (
          <p>El salón no tiene un plan configurado.</p>
        )
      ) : tab === "Servicios" ? (
        <>
          <Publicacion resultado={error ?? ficha} />
          <Servicios filas={servicios} piloto={piloto} />
        </>
      ) : tab === "Equipo" ? (
        <section className="equipoPanel">
          <div className="tituloEquipo">
            <h3>Mi equipo</h3>
            <div className="cupoEquipo">
              <b>
                Plan{" "}
                {datos.plan?.plan_id === "free"
                  ? "gratuito"
                  : datos.plan?.plan_id}
              </b>
              <span>
                {activos} de {limite ?? "∞"} cuentas activas
              </span>
            </div>
          </div>
          <p>
            Todos los roles ocupan un cupo, incluida tu cuenta. Los códigos
            pendientes no reservan lugar.
          </p>
          {!piloto && (
            <>
              <Invitar
                lleno={lleno}
                pendientes={datos.pendientes.map((p) => p.id)}
              />
              {datos.pendientes.map((c) => (
                <article key={c.id}>
                  <span>
                    {nombres[c.role]} · Vence el{" "}
                    {dia(fecha(new Date(c.expires_at)))} a las{" "}
                    {hora(c.expires_at)}
                  </span>
                  <Revocar id={c.id} />
                </article>
              ))}
            </>
          )}
          {equipo
            .filter((m) => m.role === "owner" && m.is_active)
            .map((m) => (
              <div className="propietaria" key={m.id}>
                {m.display_name} · Propiedad
              </div>
            ))}
          {equipo
            .filter((m) => m.role !== "owner")
            .map((m) => (
              <Miembro
                key={m.id}
                m={m}
                opciones={datos.opciones}
                asignadas={datos.asignaciones.filter(
                  (a) => a.member_id === m.id,
                )}
                lleno={lleno}
              >
                <Jornadas
                  nombre={m.display_name}
                  editor={{ member: m.id, revision: m.schedule_revision }}
                  horarios={datos.horarios.filter((h) => h.member_id === m.id)}
                  ausencias={datos.bloqueos.filter((x) => x.member_id === m.id)}
                />
              </Miembro>
            ))}
          {equipo.length === 1 && (
            <article>
              Aún no hay integrantes. Genera un código para invitar a tu equipo.
            </article>
          )}
        </section>
      ) : (
        <>
          <Refresh />
          {datos.caja && (
            <Caja
              {...datos.caja}
              day={diaLocal}
              owner={actor.role === "owner"}
              productos={productos}
              recibos={datos.recibos}
            />
          )}
        </>
      )}
    </main>
  );
}
