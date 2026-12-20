
-- Fases 13 y 14. El trabajador solo puede operar la cola mediante estas funciones.
create role salonya_worker nologin nobypassrls;
grant salonya_worker to salonya_runtime;
grant usage on schema salon to salonya_worker;
alter table salon.reminders add column lease uuid unique,
 add column delivery_id uuid not null default gen_random_uuid() unique,
 drop constraint reminders_status_check,
 add check(status in ('pending','sending','sent','failed','dead','skipped','simulated'));
create function salon.record_event(source text,ref text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if source not in ('cron','meta','resend') or length(ref) not between 1 and 255 then return false; end if;
 insert into salon.webhook_events(provider,provider_event_id,processed_at) values(source,ref,now()) on conflict do nothing;
 return found;
end $$;

create function salon.take_due(batch int,scope uuid default null)
returns table(lease uuid,delivery_id uuid,channel text,kind text,recipient text,salon_name text,starts_at timestamptz)
language plpgsql security definer set search_path='' as $$
begin
 return query with ready as (
 select r.delivery_id from salon.reminders r join salon.appointments a on a.id=r.appointment_id and a.business_id=r.business_id
 where (scope is null or r.business_id=scope) and a.status='confirmed' and a.reminders_enabled and a.starts_at>now()
 and exists(select from salon.customer_consents c where c.business_id=a.business_id and c.customer_id=a.customer_id and c.purpose='reminders' and c.revoked_at is null)
 and r.scheduled_for<=now() and (r.status='pending' or (r.status='failed' and r.next_attempt_at<=now()) or (r.status='sending' and r.locked_until<=now()))
 order by r.scheduled_for limit least(50,greatest(batch,1)) for update of r skip locked
 ), claimed as (
 update salon.reminders r set status='sending',lease=gen_random_uuid(),locked_until=now()+interval '90 seconds',
 attempts=case when status='sending' then attempts else attempts+1 end
 from ready x where r.delivery_id=x.delivery_id returning r.*
 )
 select j.lease,j.delivery_id,j.channel,j.kind,case when j.channel='email' then a.reminder_email else c.phone_e164 end,b.name,a.starts_at
 from claimed j join salon.appointments a on a.business_id=j.business_id and a.id=j.appointment_id
 join salon.customers c on c.business_id=a.business_id and c.id=a.customer_id join salon.businesses b on b.id=a.business_id;
end $$;

create function salon.finish_job(ticket uuid,success boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare j salon.reminders; business uuid; a salon.appointments;
begin
 select business_id into business from salon.reminders where lease=ticket;
 if not found then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(business::text,0));
 select ap.* into a from salon.appointments ap join salon.reminders r on ap.business_id=r.business_id and ap.id=r.appointment_id
 where r.lease=ticket and ap.status='confirmed' and ap.reminders_enabled and ap.starts_at>clock_timestamp() for update of ap;
 if not found then return false; end if;
 update salon.reminders set status=case when success then 'simulated' when attempts>=3 then 'dead' else 'failed' end,
 next_attempt_at=case when not success and attempts<3 then now()+interval '1 minute'*power(2,attempts-1) end,lease=null,locked_until=null
 where lease=ticket and status='sending' and locked_until>clock_timestamp() returning * into j;
 if not found then return false; end if;
 if j.status='dead' and j.channel='whatsapp' and a.reminder_email is not null then
 insert into salon.reminders(business_id,appointment_id,kind,channel,scheduled_for)
 values(j.business_id,j.appointment_id,j.kind,'email',now()) on conflict do nothing;
 end if;
 return true;
end $$;
create function salon.skip_remaining() returns trigger language plpgsql set search_path='' as $$
begin
 update salon.reminders set status='skipped',lease=null,locked_until=null where business_id=new.business_id and appointment_id=new.id and status in ('pending','failed','sending');
 return null;
end $$;
create trigger finish_appointment after update of status,reminders_enabled on salon.appointments
 for each row when(new.status<>'confirmed' or not new.reminders_enabled) execute function salon.skip_remaining();
revoke all on function salon.record_event,salon.take_due,salon.finish_job,salon.skip_remaining from public;
grant execute on function salon.record_event,salon.take_due,salon.finish_job to salonya_worker;

-- Fase 15. Mismos tramos, tarifas y profesionales. Los horarios se vuelven a validar bajo el bloqueo al guardar.
create function salon.can_move(ap salon.appointments,t timestamptz) returns boolean language sql stable set search_path='' as $$
 select ap.changes=0 and t<>ap.starts_at and t between now()+interval '30 minutes' and now()+interval '60 days'
 and date_trunc('minute',t)=t and extract(minute from t)::int%15=0 and not exists(
 select from salon.appointment_items i cross join lateral
 (select tstzrange(lower(i.during)+(t-ap.starts_at),upper(i.during)+(t-ap.starts_at),'[)') span) p
 where i.business_id=ap.business_id and i.appointment_id=ap.id and (
 not exists(select from salon.members m join salon.member_services ms on ms.business_id=m.business_id and ms.member_id=m.id
 where m.business_id=i.business_id and m.id=i.member_id and ms.service_id=i.service_id and ms.is_active and m.is_active and m.role='stylist')
 or not salon.on_duty(i.business_id,i.member_id,p.span)
 or exists(select from salon.appointment_items j where j.business_id=i.business_id and j.appointment_id<>ap.id and j.member_id=i.member_id and j.blocks_time and j.during && p.span)))
$$;
create function salon.visit(sl text,token text,d date) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('salon',b.name,'time',a.starts_at,'changes',a.changes,
 'services',(select jsonb_agg(service_name order by position) from salon.appointment_items where business_id=b.id and appointment_id=a.id),
 'total',(select sum(price_cop) from salon.appointment_items where business_id=b.id and appointment_id=a.id),
 'slots',coalesce((select jsonb_agg(t order by t) from generate_series(d::timestamp at time zone 'America/Bogota',
 (d+time '23:45') at time zone 'America/Bogota',interval '15 minutes') t where salon.can_move(a,t)),'[]'::jsonb))
 from salon.appointments a join salon.businesses b on b.id=a.business_id where b.slug=sl and a.token_hash=token and a.status='confirmed'
 and a.starts_at>now() and a.token_expires_at>now() and a.revoked_at is null
$$;
create function salon.reset_link(b uuid,a uuid,replacement text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not salon.permitted(b,'{owner,manager}') or replacement !~ '^[0-9a-f]{64}$' then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 update salon.appointments set revoked_at=case when replacement is null then now() end,token_hash=coalesce(replacement,token_hash),token_expires_at=starts_at
 where business_id=b and id=a and status='confirmed' and starts_at>now() and token_hash is distinct from replacement;
 if not found then return false; end if;
 insert into salon.audit_log(business_id,actor_user_id,action,entity_id) values(b,salon.actor(),case when replacement is null then 'link_revoked' else 'link_rotated' end,a);
 return true;
end $$;
create or replace function salon.manage(sl text,token text,new_time timestamptz default null) returns boolean language plpgsql security definer set search_path='' as $$
declare b uuid; ap salon.appointments; delta interval;
begin
 select id into b from salon.businesses where slug=sl;
 if not found then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 select * into ap from salon.appointments where business_id=b and token_hash=token and status='confirmed' and starts_at>now() and revoked_at is null and token_expires_at>now() for update;
 if not found then return false; end if;
 if new_time is not null and not salon.can_move(ap,new_time) then return false; end if;
 delete from salon.reminders where business_id=b and appointment_id=ap.id;
 update salon.appointment_items set blocks_time=false where business_id=b and appointment_id=ap.id;
 if new_time is null then
 update salon.appointments set status='cancelled',revoked_at=now() where business_id=b and id=ap.id;
 else
 delta:=new_time-ap.starts_at;
 update salon.appointment_items set during=tstzrange(lower(during)+delta,upper(during)+delta,'[)'),blocks_time=true where business_id=b and appointment_id=ap.id;
 update salon.appointments set starts_at=new_time,ends_at=ends_at+delta,changes=1,token_expires_at=new_time where business_id=b and id=ap.id;
 if ap.reminders_enabled then perform salon.queue(b,ap.id,new_time); end if;
 end if;
 return true;
exception when exclusion_violation then return false;
end $$;
revoke all on function salon.can_move,salon.visit,salon.manage,salon.reset_link from public;
grant execute on function salon.visit,salon.manage to salonya_public;
grant execute on function salon.reset_link to salonya_panel;