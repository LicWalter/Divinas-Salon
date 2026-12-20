import type { Derechos, Nivel, Intento } from "@/features/planes/Planes";
import type { Producto, Recibo, Resumen } from "@/features/caja/modelo";
import type { Catalogo } from "@/features/reservas";
import type { Horario, Ausencia } from "@/features/jornadas/modelo";
import type { Integrante, Opcion, Asignacion } from "@/features/equipo/modelo";
import type { FilaServicio } from "@/features/servicios/modelo";
import { sql } from "drizzle-orm";
import type { Membresia } from "@/server/auth/sesion";
import { withTenant } from "@/server/db";
export const panel = (
  { user, business_id, role, member_id, slug }: Membresia,
  tab = "",
  day?: string,
  cliente?: string,
) =>
  withTenant(user, business_id, async (tx) => {
    const propia = role === "stylist";
    const agendaPersonal = propia
      ? await tx.execute<{
          service: string;
          starts_at: string;
          ends_at: string;
          status: string;
        }>(
          sql`select * from salon.my_schedule() where (starts_at at time zone 'America/Bogota')::date=${day ?? null}::date`,
        )
      : [];
    const citas =
      propia || !(tab === "Agenda" || (tab === "Clientas" && cliente))
        ? []
        : await tx.execute<{
            id: string;
            full_name: string;
            customer_id: string;
            profesionales: string[];
            ends_at: string;
            starts_at: string;
            status: string;
            detail: string;
            total: number;
            paid: boolean;
            future: boolean;
            attendance_reply: string | null;
          }>(sql`
select a.id,a.customer_id,array_agg(i.member_id::text order by i.position) profesionales,c.full_name,a.starts_at,a.ends_at,a.status,string_agg(i.service_name||' · '||m.display_name,' / ' order by i.position) as detail,sum(i.price_cop)::int as total, a.attendance_reply,a.starts_at>now() as future,s.id is not null as paid from salon.appointments a
join salon.appointment_items i on i.business_id=a.business_id and i.appointment_id=a.id
join salon.members m on m.id=i.member_id and m.business_id=a.business_id
join salon.customers c on c.id=a.customer_id and c.business_id=a.business_id
left join salon.sales s on s.business_id=a.business_id and s.appointment_id=a.id
where ${tab === "Agenda" ? sql`a.starts_at >= ${day ?? null}::date::timestamp at time zone 'America/Bogota' and a.starts_at < (${day ?? null}::date+1)::timestamp at time zone 'America/Bogota'` : sql`a.customer_id=${cliente ?? null}::uuid`}
group by a.business_id,a.id,c.full_name,s.id order by a.starts_at`);
    const catalogo =
      !propia && tab === "Agenda"
        ? (
            await tx.execute<{ catalog: Catalogo }>(
              sql`select salon.catalog(${slug}) catalog`,
            )
          )[0].catalog
        : null;
    const clientas =
      !propia && tab === "Clientas"
        ? await tx.execute<{
            id: string;
            full_name: string;
            phone_e164: string;
            preferences: string | null;
            avisos: boolean;
          }>(
            sql`select c.id,c.full_name,c.phone_e164,c.preferences,exists(select from salon.customer_consents x where x.business_id=c.business_id and x.customer_id=c.id and x.purpose='reminders' and revoked_at is null) avisos from salon.customers c where c.anonymized_at is null order by c.full_name`,
          )
        : [];
    const servicios =
      role !== "owner" || tab !== "Servicios"
        ? []
        : await tx.execute<FilaServicio>(sql`
select s.id,s.name,s.category,s.description,s.price_cop,s.duration_min,s.deposit_cop,
 s.is_active,s.online_bookable,s.sort_order,s.revision,s.photo_webp,
 exists (select from salon.member_services ms join salon.members m
 on m.business_id=ms.business_id and m.id=ms.member_id
 where ms.business_id=s.business_id and ms.service_id=s.id and ms.is_active and m.is_active and m.role='stylist') assigned
 from salon.services s order by s.sort_order,s.name,s.id`);
    const gestion = role === "owner" && tab === "Equipo";
    const equipo =
      gestion || tab === "Caja"
        ? await tx.execute<Integrante>(
            sql`select id,display_name,role,commission_default_bps,is_active,revision,schedule_revision from salon.members order by is_active desc,role desc,display_name`,
          )
        : [];
    const opciones = gestion
      ? await tx.execute<Opcion>(
          sql`select id,name,category,price_cop,deposit_cop,is_active from salon.services order by category,name`,
        )
      : [];
    const asignaciones = gestion
      ? await tx.execute<Asignacion>(
          sql`select member_id,service_id,price_override_cop,commission_bps from salon.member_services where is_active`,
        )
      : [];
    const plan =
      gestion || (tab === "Planes" && role === "owner")
        ? (
            await tx.execute<Derechos>(
              sql`select r.*,s.billing_revision::int,s.current_period_end,s.cancel_at_period_end,s.next_retry_at from salon.entitlements(${business_id},${day ?? null}) r join salon.subscriptions s on s.business_id=${business_id}`,
            )
          )[0]
        : null;
    const niveles =
      tab === "Planes" && role === "owner"
        ? await tx.execute<Nivel>(
            sql`select code,max_members,max_appointments_month,monthly_cop from salon.plans order by max_members nulls last`,
          )
        : [];
    const intentos =
      tab === "Planes" && role === "owner"
        ? await tx.execute<Intento>(
            sql`select reference,created_at,plan_id,amount_cop,status,kind from salon.subscription_charges where business_id=${business_id} order by created_at desc limit 12`,
          )
        : [];
    const pendientes = gestion
      ? await tx.execute<{
          id: string;
          role: "stylist" | "manager";
          expires_at: string;
        }>(sql`select * from salon.pending_invites(${business_id})`)
      : [];
    const productos =
      propia || !["Caja", "Agenda"].includes(tab)
        ? []
        : await tx.execute<Producto>(
            sql`select * from salon.products order by is_active desc,name,id`,
          );
    const misLineas = propia
      ? await tx.execute<{ amount: number; bps: number }>(
          sql`select quantity*unit_price_cop amount,commission_bps_snapshot bps from salon.sale_lines where member_id=${member_id}`,
        )
      : [];
    const caja =
      tab === "Caja" && !propia
        ? (
            await tx.execute<{ resumen: Resumen; cerrada: string | null }>(
              sql`select salon.cash_summary(${business_id},${day ?? null}) resumen,(select closed_at from salon.cash_closures where cash_date=${day ?? null}) cerrada`,
            )
          )[0]
        : null;
    const recibos = caja
      ? await tx.execute<Recibo>(sql`select s.id,s.closed_at,s.total_cop,
 (select jsonb_agg(jsonb_build_object('label',label,'quantity',quantity,'amount',quantity*unit_price_cop,'professional',professional_name) order by position)
 from salon.sale_lines l where l.business_id=s.business_id and l.sale_id=s.id) lines,
 (select jsonb_object_agg(method,amount_cop) from salon.payments where business_id=s.business_id and sale_id=s.id) payments
 from salon.sales s where s.cash_date=${day ?? null} order by s.closed_at desc`)
      : [];
    const verHorario = gestion || (propia && tab === "Agenda");
    const horarios = verHorario
      ? await tx.execute<Horario>(
          sql`select member_id,weekday,to_char(start_time,'HH24:MI') opens,to_char(end_time,'HH24:MI') closes,breaks from salon.working_hours order by weekday,start_time`,
        )
      : [];
    const bloqueos = verHorario
      ? await tx.execute<Ausencia>(sql`select id,member_id,kind,all_day "allDay",
 case when all_day then to_char(lower(during) at time zone 'America/Bogota','YYYY-MM-DD') else to_char(lower(during) at time zone 'America/Bogota','YYYY-MM-DD"T"HH24:MI') end "start",
 case when all_day then to_char((upper(during) at time zone 'America/Bogota')::date-1,'YYYY-MM-DD') else to_char(upper(during) at time zone 'America/Bogota','YYYY-MM-DD"T"HH24:MI') end "end"
 from salon.time_off where upper(during)>now() order by lower(during)`)
      : [];
    return {
      agendaPersonal,
      catalogo,
      clientas,
      misLineas,
      citas,
      servicios,
      equipo,
      opciones,
      asignaciones,
      plan,
      niveles,
      intentos,
      pendientes,
      productos,
      caja,
      recibos,
      horarios,
      bloqueos,
    };
  });
