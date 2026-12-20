-- Conservar los turnos y bloqueos existentes. El domingo corresponde a 0.
alter table salon.members add column schedule_revision integer not null default 1;
alter table salon.working_hours add column breaks jsonb not null default '[]'
  check (jsonb_typeof(breaks)='array');
alter table salon.time_off
  add column kind text not null default 'absence' check(kind in ('absence','vacation','break','lunch')),
  add column all_day boolean not null default false;
create index time_off_period on salon.time_off using gist(business_id,member_id,during);

-- Se usa la misma comprobación en disponibilidad, reserva, cambios y reprogramación.
create function salon.on_duty(b uuid, person uuid, span tstzrange) returns boolean
language sql stable set search_path='' as $$
 with local_day as (select (lower(span) at time zone 'America/Bogota')::date d)
 select exists(
   select from salon.working_hours h cross join local_day
   where h.business_id=b and h.member_id=person and h.weekday=extract(dow from d)
     and span <@ tstzrange((d+h.start_time) at time zone 'America/Bogota',
                          (d+h.end_time) at time zone 'America/Bogota','[)')
     and not exists(select from jsonb_to_recordset(h.breaks) pause(opens time,closes time)
       where span && tstzrange((d+pause.opens) at time zone 'America/Bogota',
                               (d+pause.closes) at time zone 'America/Bogota','[)'))
 ) and not exists(select from salon.time_off t where t.business_id=b and t.member_id=person and t.during && span)
$$;
revoke all on function salon.on_duty from public,salonya_public,salonya_panel;

-- No dejar rutas de escritura que permitan saltar las validaciones o la revisión.
revoke execute on function salon.schedule, salon.block_time from salonya_panel;
revoke delete on salon.time_off from salonya_panel;
drop policy remove_block on salon.time_off;

create function salon.set_hours(b uuid,person uuid,rev int,days jsonb,shifts jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare selected int[]; s record; pause record; previous_end time;
  hhmm constant text:='^([01][0-9]|2[0-3]):[0-5][0-9]$';
begin
  if not salon.permitted(b,'{owner}') or jsonb_typeof(days) is distinct from 'array'
    or jsonb_typeof(shifts) is distinct from 'array' or jsonb_array_length(days) not between 1 and 7
    or exists(select from jsonb_array_elements_text(days) v where v is null or v !~ '^[0-6]$')
    then return 'invalid'; end if;
  select array_agg(distinct v::int) into selected from jsonb_array_elements_text(days) v;
  perform pg_advisory_xact_lock(hashtextextended(b::text,0));
  if not exists(select from salon.members where business_id=b and id=person and role='stylist'
    and is_active and schedule_revision=rev) then return 'stale'; end if;
  -- El bloque interno se revierte entero si falla un día o deja una cita sin cobertura.
  begin
    delete from salon.working_hours where business_id=b and member_id=person and weekday=any(selected);
    for s in select * from jsonb_to_recordset(shifts) x(opens text,closes text,breaks jsonb) loop
      if s.opens is null or s.closes is null or s.opens !~ hhmm or s.closes !~ hhmm
        or s.opens>=s.closes or jsonb_typeof(s.breaks) is distinct from 'array'
        then raise exception using errcode='P7001'; end if;
      previous_end:=s.opens::time;
      for pause in select * from jsonb_to_recordset(s.breaks) x(kind text,opens text,closes text) order by opens loop
        if pause.kind is null or pause.kind not in ('lunch','break') or pause.opens is null or pause.closes is null
          or pause.opens !~ hhmm or pause.closes !~ hhmm or pause.opens>=pause.closes
          or pause.opens::time<previous_end or pause.closes>s.closes
          then raise exception using errcode='P7001'; end if;
        previous_end:=pause.closes::time;
      end loop;
      insert into salon.working_hours(business_id,member_id,weekday,start_time,end_time,breaks)
        select b,person,d,s.opens::time,s.closes::time,s.breaks from unnest(selected) d;
    end loop;
    if exists(select from salon.appointment_items i join salon.appointments a
      on a.business_id=i.business_id and a.id=i.appointment_id
      where i.business_id=b and i.member_id=person and i.blocks_time and a.status='confirmed'
        and upper(i.during)>now() and extract(dow from lower(i.during) at time zone 'America/Bogota')=any(selected)
        and not salon.on_duty(b,person,i.during))
      then raise exception using errcode='P7002'; end if;
  exception
    when sqlstate 'P7002' then return 'appointments';
    when exclusion_violation then return 'overlap';
    when sqlstate 'P7001' or data_exception then return 'invalid';
  end;
  update salon.members set schedule_revision=schedule_revision+1 where business_id=b and id=person;
  return 'ok';
end $$;

create function salon.save_leave(b uuid,person uuid,rev int,data jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare target uuid:=(data->>'id')::uuid; category text:=data->>'kind';
  full_day boolean:=(data->>'allDay')::boolean; period tstzrange;
  starts timestamp; ends timestamp;
begin
  if not salon.permitted(b,'{owner}') then return 'invalid'; end if;
  perform pg_advisory_xact_lock(hashtextextended(b::text,0));
  if not exists(select from salon.members where business_id=b and id=person and role='stylist'
    and is_active and schedule_revision=rev) then return 'stale'; end if;
  if target is not null and not exists(select from salon.time_off where business_id=b and member_id=person
    and id=target and upper(during)>now()) then return 'stale'; end if;
  if target is not null and data->'remove'='true'::jsonb then
    delete from salon.time_off where business_id=b and member_id=person and id=target;
  else
    if category is null or category not in ('vacation','absence','lunch','break') or full_day is null
      or (category='vacation' and not full_day) or (category in ('break','lunch') and full_day)
      then return 'invalid'; end if;
    if full_day then
      starts:=(data->>'start')::date;
      ends:=(data->>'end')::date+1;
    else
      starts:=(data->>'start')::timestamp;
      ends:=(data->>'end')::timestamp;
    end if;
    if starts is null or ends is null or not isfinite(starts) or not isfinite(ends)
      or starts>=ends or (ends at time zone 'America/Bogota')<=now() then return 'invalid'; end if;
    period:=tstzrange(starts at time zone 'America/Bogota',ends at time zone 'America/Bogota','[)');
    if exists(select from salon.time_off where business_id=b and member_id=person
      and id is distinct from target and during && period) then return 'overlap'; end if;
    if exists(select from salon.appointment_items i join salon.appointments a
      on a.business_id=i.business_id and a.id=i.appointment_id
      where i.business_id=b and i.member_id=person and i.blocks_time and a.status='confirmed'
        and upper(i.during)>now() and i.during && period) then return 'appointments'; end if;
    if target is null then
      insert into salon.time_off(business_id,member_id,during,kind,all_day)
        values(b,person,period,category,full_day);
    else
      update salon.time_off set during=period,kind=category,all_day=full_day
        where business_id=b and member_id=person and id=target;
    end if;
  end if;
  update salon.members set schedule_revision=schedule_revision+1 where business_id=b and id=person;
  return 'ok';
exception when data_exception then return 'invalid';
end $$;
revoke all on function salon.set_hours,salon.save_leave from public,salonya_runtime,salonya_public;
grant execute on function salon.set_hours,salon.save_leave to salonya_panel;

create or replace function salon.assign_segments(b uuid,items jsonb,at_time timestamptz) returns jsonb language plpgsql stable set search_path='' as $$
declare x jsonb; svc salon.services; who uuid; cursor_time timestamptz:=at_time; dt date:=(at_time at time zone 'America/Bogota')::date; span tstzrange; result jsonb:='[]';
begin
 if at_time<now()+interval '30 minutes' or at_time>now()+interval '60 days' or date_trunc('minute',at_time)<>at_time or extract(minute from at_time)::int%15<>0 or jsonb_array_length(items) not between 1 and 10 then return null; end if;
 for x in select value from jsonb_array_elements(items) loop
 select * into svc from salon.services where business_id=b and id=x->>'id' and is_active and online_bookable and coalesce(deposit_cop,0)=0;
 if not found then return null; end if;
 span:=tstzrange(cursor_time,cursor_time+make_interval(mins=>svc.duration_min),'[)');
 select m.id into who from salon.members m join salon.member_services ms on ms.member_id=m.id and ms.business_id=b and ms.service_id=svc.id
 where m.business_id=b and m.is_active and ms.is_active and m.role='stylist' and (x->>'member' is null or m.id=(x->>'member')::uuid)
 and salon.on_duty(b,m.id,span)
 and not exists(select from salon.appointment_items where business_id=b and member_id=m.id and blocks_time and during && span)
 order by (select count(*) from salon.appointment_items where business_id=b and member_id=m.id and blocks_time and (lower(during) at time zone 'America/Bogota')::date=dt),m.display_name,m.id limit 1;
 if who is null then return null; end if;
 result:=result||jsonb_build_object('id',svc.id,'member',who,'start',lower(span),'finish',upper(span));
 cursor_time:=upper(span);
 end loop;
 return result;
end $$;

create or replace function salon.manage(sl text,token text,new_time timestamptz default null) returns boolean language plpgsql security definer set search_path='' as $$
declare b uuid; ap salon.appointments; delta interval; dt date;
begin
 select id into strict b from salon.businesses where slug=sl;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 select * into ap from salon.appointments where business_id=b and token_hash=token and status='confirmed' and starts_at>now() for update;
 if not found then return false; end if;
 if new_time is null then
 update salon.appointments set status='cancelled' where business_id=b and id=ap.id;
 update salon.appointment_items set blocks_time=false where business_id=b and appointment_id=ap.id;
 else
 if ap.changes>0 or new_time=ap.starts_at or new_time<now()+interval '30 minutes' or new_time>now()+interval '60 days' or date_trunc('minute',new_time)<>new_time or extract(minute from new_time)::int%15<>0 then return false; end if;
 delta:=new_time-ap.starts_at; dt:=(new_time at time zone 'America/Bogota')::date;
 if exists(select from salon.appointment_items i cross join lateral (select tstzrange(lower(i.during)+delta,upper(i.during)+delta,'[)') as span) p where i.appointment_id=ap.id and i.business_id=b and (
 not exists(select from salon.members m where m.id=i.member_id and m.business_id=b and m.is_active) or not salon.on_duty(b,i.member_id,p.span))) then return false; end if;
 update salon.appointment_items set blocks_time=false where business_id=b and appointment_id=ap.id;
 update salon.appointment_items set during=tstzrange(lower(during)+delta,upper(during)+delta,'[)'),blocks_time=true where business_id=b and appointment_id=ap.id;
 update salon.appointments set starts_at=new_time,ends_at=ends_at+delta,changes=1 where business_id=b and id=ap.id;
 end if;
 delete from salon.reminders where business_id=b and appointment_id=ap.id and status='pending';
 if new_time is not null then perform salon.queue(b,ap.id,new_time); end if;
 return true;
end $$;
