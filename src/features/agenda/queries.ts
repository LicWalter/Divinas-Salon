import type {Integrante,Opcion,Asignacion} from "@/features/equipo/modelo";
import type { FilaServicio } from "@/features/servicios/modelo";
import { sql } from "drizzle-orm";
import type { Membresia } from "@/server/auth/sesion";
import { withTenant } from "@/server/db";
export const panel = (
  { user, business_id, role, member_id }: Membresia,
  tab = "",
) =>
  withTenant(user, business_id, async (tx) => {
    const propia = role === "stylist";
    const agendaPersonal = propia
      ? await tx.execute<{
          service: string;
          starts_at: string;
          ends_at: string;
          status: string;
        }>(sql`select * from salon.my_schedule()`)
      : [];
    const citas = propia
      ? []
      : await tx.execute<{
          id: string;
          full_name: string;
          starts_at: string;
          status: string;
          detail: string;
          total: number;
          paid: boolean;
        }>(sql`
select a.id,c.full_name,a.starts_at,a.status,string_agg(i.service_name||' · '||m.display_name,' / ' order by i.position) as detail,sum(i.price_cop)::int as total, s.id is not null as paid from salon.appointments a
join salon.appointment_items i on i.business_id=a.business_id and i.appointment_id=a.id
join salon.members m on m.id=i.member_id and m.business_id=a.business_id
join salon.customers c on c.id=a.customer_id and c.business_id=a.business_id
left join salon.sales s on s.business_id=a.business_id and s.appointment_id=a.id
group by a.business_id,a.id,c.full_name,s.id order by a.starts_at`);
    const servicios =
      role !== "owner" || tab!=="Servicios"
        ? []
        : await tx.execute<FilaServicio>(sql`
select s.id,s.name,s.category,s.description,s.price_cop,s.duration_min,s.deposit_cop,
 s.is_active,s.online_bookable,s.sort_order,s.revision,s.photo_webp,
 exists (select from salon.member_services ms join salon.members m
 on m.business_id=ms.business_id and m.id=ms.member_id
 where ms.business_id=s.business_id and ms.service_id=s.id and ms.is_active and m.is_active and m.role='stylist') assigned
 from salon.services s order by s.sort_order,s.name,s.id`);
    const gestion=role==="owner" && tab==="Equipo";
 const equipo=gestion||tab==="Caja"?await tx.execute<Integrante>(sql`select id,display_name,role,commission_default_bps,is_active,revision from salon.members order by is_active desc,role desc,display_name`):[];
 const opciones=gestion?await tx.execute<Opcion>(sql`select id,name,category,price_cop,deposit_cop,is_active from salon.services order by category,name`):[];
 const asignaciones=gestion?await tx.execute<Asignacion>(sql`select member_id,service_id,price_override_cop,commission_bps from salon.member_services where is_active`):[];
 const plan=gestion?(await tx.execute<{plan_id:string;max_members:number|null;enabled:boolean}>(sql`select plan_id,max_members,status in ('active','trialing','grace') enabled from salon.subscriptions join salon.plans on code=plan_id`))[0]:null;
 const pendientes=gestion?await tx.execute<{id:string;role:"stylist"|"manager";expires_at:string}>(sql`select * from salon.pending_invites(${business_id})`):[];
 const productos = propia
      ? []
      : await tx.execute<{
          id: string;
          name: string;
          price_cop: number;
          stock: number;
        }>(sql`select * from salon.products`);
    const misLineas = propia
      ? await tx.execute<{ amount: number; bps: number }>(
          sql`select quantity*unit_price_cop amount,commission_bps_snapshot bps from salon.sale_lines where member_id=${member_id}`,
        )
      : [];
    const lineas = propia
      ? []
      : await tx.execute<{
          member_id: string | null;
          amount: number;
          bps: number;
          method: string;
        }>(
          sql`select l.member_id, l.quantity*l.unit_price_cop amount,l.commission_bps_snapshot bps,p.method from salon.sales s join salon.sale_lines l on l.sale_id=s.id and l.business_id=s.business_id join salon.payments p on p.sale_id=s.id and p.business_id=s.business_id where s.cash_date=(now() at time zone 'America/Bogota')::date`,
        );
    const horarios =
      role !== "owner"
        ? []
        : await tx.execute<{
            member_id: string;
            weekday: number;
            opens: string;
            closes: string;
          }>(
            sql`select member_id,weekday,to_char(start_time,'HH24:MI') opens,to_char(end_time,'HH24:MI') closes from salon.working_hours order by weekday`,
          );
    const bloqueos =
      role !== "owner"
        ? []
        : await tx.execute<{
            id: string;
            member_id: string;
            starts: string;
            ends: string;
          }>(
            sql`select id,member_id,lower(during) starts,upper(during) ends from salon.time_off where upper(during)>now() order by starts`,
          );
    return {
      agendaPersonal,
      misLineas,
      citas,
      servicios,
      equipo,opciones,asignaciones,plan,pendientes,
      productos,
      lineas,
      horarios,
      bloqueos,
    };
  });
