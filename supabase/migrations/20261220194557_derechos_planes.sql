
-- Límites provisionales aprobados para la simulación. No hay importes ni pasarela.
update salon.plans set max_appointments_month=100 where code='free';
insert into salon.plans(code,max_members,max_appointments_month) values ('pro',10,500),('plus',null,null);
alter table salon.plans add constraint monthly_limit_positive check(max_appointments_month>0);
alter table salon.subscriptions add column trial_ends_at timestamptz,add column grace_ends_at timestamptz;
create index monthly_usage on salon.appointments(business_id,starts_at) where status<>'cancelled';

create function salon.rights(b uuid) returns table(plan_id text,status text,enabled boolean,max_members integer,max_appointments_month integer,trial_ends_at timestamptz,grace_ends_at timestamptz)
language sql stable set search_path='' as $$
 with state as (
 select s.*,s.status='trialing' and coalesce(s.trial_ends_at<=now(),true) expired from salon.subscriptions s where s.business_id=b
 )
 select p.code,case when expired then 'active' else s.status end,
  s.status in ('active','trialing') or (s.status='grace' and coalesce(s.grace_ends_at>now(),false)),
  p.max_members,p.max_appointments_month,s.trial_ends_at,s.grace_ends_at
 from state s join salon.plans p on p.code=case when expired then 'free' else s.plan_id end
$$;

create function salon.monthly_usage(b uuid,d date) returns integer language sql stable set search_path='' as $$
 select count(*)::int from salon.appointments where business_id=b and status<>'cancelled'
 and starts_at>=date_trunc('month',d::timestamp) at time zone 'America/Bogota'
 and starts_at<(date_trunc('month',d::timestamp)+interval '1 month') at time zone 'America/Bogota'
$$;
create function salon.entitlements(b uuid,d date)
returns table(plan_id text,status text,enabled boolean,max_members int,max_appointments_month int,trial_ends_at timestamptz,grace_ends_at timestamptz,used int,accounts int)
language sql stable security definer set search_path='' as $$
 select r.*,salon.monthly_usage(b,d),(select count(*)::int from salon.members where business_id=b and is_active)
 from salon.rights(b) r where salon.permitted(b,'{owner}')
$$;
create or replace function salon.room_for_member(b uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select from salon.rights(b) r where r.enabled and
   (r.max_members is null or r.max_members>(select count(*) from salon.members where business_id=b and is_active)))
$$;
create function salon.booking_room(b uuid,d date) returns boolean language sql stable set search_path='' as $$
 select exists(select from salon.rights(b) where enabled and (max_appointments_month is null or salon.monthly_usage(b,d)<max_appointments_month))
$$;
-- El escritor de reservas consulta assign después de obtener el bloqueo del salón y reconocer reintentos.
create or replace function salon.assign(b uuid,items jsonb,at_time timestamptz) returns jsonb
language sql stable set search_path='' as $$
 select case when exists(select from salon.businesses where id=b and (catalog_published or salon.permitted(id,'{owner,manager}')))
   and salon.booking_room(b,(at_time at time zone 'America/Bogota')::date)
   and salon.valid_selection(b,items) then salon.assign_segments(b,items,at_time) end
$$;
alter function salon.can_move rename to valid_move;
create function salon.can_move(ap salon.appointments,t timestamptz) returns boolean language sql stable set search_path='' as $$
 select (date_trunc('month',ap.starts_at at time zone 'America/Bogota')=date_trunc('month',t at time zone 'America/Bogota')
  or salon.booking_room(ap.business_id,(t at time zone 'America/Bogota')::date))
  and salon.valid_move(ap,t)
$$;
create function salon.simulate_plan(b uuid,target text) returns boolean language plpgsql security definer set search_path='' as $$
declare desired text:=case when target='trial' then 'pro' else target end;
begin
 if current_setting('app.simulation',true) is distinct from 'on' or not salon.permitted(b,'{owner}')
   or target is null or target not in ('pro','free','plus','trial') then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 if exists(select from salon.plans where code=desired and max_members<(select count(*) from salon.members where business_id=b and is_active)) then return false; end if;
 update salon.subscriptions set plan_id=desired,status=case when target='trial' then 'trialing' else 'active' end,
  trial_ends_at=case when target='trial' then now()+interval '14 days' else trial_ends_at end,grace_ends_at=null
  where business_id=b and (target<>'trial' or (trial_ends_at is null and plan_id='free' and status='active'));
 if not found then return false; end if;
 insert into salon.audit_log(business_id,actor_user_id,action,entity_id) values(b,salon.actor(),'simulate_'||target,b);
 return true;
end $$;
revoke all on function salon.rights,salon.room_for_member,salon.booking_room,salon.monthly_usage,salon.entitlements,salon.can_move,salon.simulate_plan from public;
grant execute on function salon.entitlements,salon.simulate_plan to salonya_panel;