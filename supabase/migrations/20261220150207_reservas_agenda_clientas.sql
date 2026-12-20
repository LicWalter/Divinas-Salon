alter table salon.appointments
 add column reminders_enabled boolean not null default false,
 add column reminder_email text check(length(reminder_email)<=254),
 add column token_expires_at timestamptz,
 add column revoked_at timestamptz;
update salon.appointments a set token_expires_at=starts_at,
 reminders_enabled=exists(select from salon.reminders r where r.business_id=a.business_id and r.appointment_id=a.id);
create unique index booking_token_per_salon on salon.appointments(business_id,token_hash);
drop function salon.book(text,jsonb,timestamptz,text,text,boolean,uuid,text,text);

create or replace function salon.assign(b uuid,items jsonb,at_time timestamptz) returns jsonb
language sql stable set search_path='' as $$
 select case when exists(select from salon.businesses where id=b and (catalog_published or salon.permitted(id,'{owner,manager}')))
   and salon.valid_selection(b,items) then salon.assign_segments(b,items,at_time) end
$$;

create or replace function salon.catalog(sl text) returns jsonb
language sql security definer stable set search_path='' as $$
  with business as (
    select id from salon.businesses where slug=sl and (catalog_published or salon.permitted(id,'{owner,manager}'))
  ), visible as (
    select s.* from salon.services s join business b on s.business_id=b.id where s.is_active
  ), available as (
    select m.id,m.display_name,ms.service_id,coalesce(ms.price_override_cop,v.price_cop) price from salon.members m
    join salon.member_services ms on ms.business_id=m.business_id and ms.member_id=m.id
    join visible v on v.business_id=ms.business_id and v.id=ms.service_id
    where m.is_active and ms.is_active and m.role='stylist'
  ), team as (
    select id,display_name,array_agg(service_id order by service_id) ids,jsonb_object_agg(service_id,price) rates
    from available group by id,display_name
  )
  select jsonb_build_object(
    'services',coalesce((select jsonb_agg(jsonb_build_object(
      'id',v.id,'name',name,'price',coalesce((select min(price) from available where service_id=v.id),price_cop),
      'maximum',coalesce((select max(price) from available where service_id=v.id),price_cop),'category',category,'duration',duration_min,
      'deposit',deposit_cop,'description',description,'photo',photo_webp,'revision',revision,
      'consult',not online_bookable or coalesce(deposit_cop,0)>0
        or not exists(select from available where service_id=v.id)
    ) order by sort_order,name,id) from visible v),'[]'::jsonb),
    'team',coalesce((select jsonb_agg(jsonb_build_object(
      'id',id,'name',display_name,'services',ids,'rates',rates
    ) order by display_name,id) from team),'[]'::jsonb)
  ) from business
$$;
revoke all on function salon.catalog from public;
grant execute on function salon.catalog to salonya_public;

create or replace function salon.slot_options(sl text,items jsonb,day_local date)
returns table(slot timestamptz,assigned jsonb) language sql stable security definer set search_path='' as $$
  with options as materialized (
    select t, salon.assign(b.id,items,t) parts from salon.businesses b
    cross join generate_series(day_local::timestamp at time zone 'America/Bogota',
      (day_local+time '23:45') at time zone 'America/Bogota',interval '15 minutes') t
    where b.slug=sl and (b.catalog_published or salon.permitted(b.id,'{owner,manager}'))
  )
  select t,(select jsonb_agg(x->'member' order by n) from jsonb_array_elements(parts) with ordinality e(x,n))
    from options where parts is not null order by t
$$;
revoke all on function salon.slot_options from public;
grant execute on function salon.slot_options to salonya_public;
create or replace function salon.book(sl text,items jsonb,t timestamptz,full_name text,phone text,accepted boolean,idem uuid,token text,origin_hash text,remind boolean default false,contact_email text default null) returns uuid language plpgsql security definer set search_path='' as $$
declare b uuid; a uuid; c uuid; parts jsonb; attempts int;
begin
 if accepted is not true or length(trim(full_name)) not between 2 and 70 or token !~ '^[a-f0-9]{64}$' then raise exception 'invalid'; end if;
 select id into strict b from salon.businesses where slug=sl;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 select id into a from salon.appointments where business_id=b and idempotency_key=idem and token_hash=token;
 if found then return a; end if;
 if exists(select from salon.appointments where business_id=b and (token_hash=token or idempotency_key=idem)) then return '00000000-0000-0000-0000-000000000000'; end if;
 insert into salon.rate_limits values (origin_hash,date_trunc('minute',now()),1) on conflict(key_hash,window_start) do update set count=salon.rate_limits.count+1 returning count into attempts;
 if attempts>12 then return null; end if;
 parts:=salon.assign(b,items,t);
 if parts is null then return '00000000-0000-0000-0000-000000000000'; end if;
 insert into salon.customers(business_id,full_name,phone_e164) values(b,trim(full_name),phone) on conflict(business_id,phone_e164) do update set phone_e164=excluded.phone_e164 returning id into c;
 insert into salon.customer_consents(business_id,customer_id,purpose,version) values(b,c,'booking','agenda-2');
 if remind then insert into salon.customer_consents(business_id,customer_id,purpose,version) values(b,c,'reminders','avisos-1'); end if;
 insert into salon.appointments(business_id,customer_id,starts_at,ends_at,idempotency_key,token_hash,reminders_enabled,reminder_email,token_expires_at) values(b,c,t,(parts->-1->>'finish')::timestamptz,idem,token,remind,case when remind then contact_email end,t) returning id into a;
 insert into salon.appointment_items(business_id,appointment_id,position,service_id,member_id,service_name,during,price_cop,commission_bps_snapshot)
 select b,a,n,s.id,m.id,s.name,tstzrange((p->>'start')::timestamptz,(p->>'finish')::timestamptz,'[)'),coalesce(ms.price_override_cop,s.price_cop),coalesce(ms.commission_bps,m.commission_default_bps)
 from jsonb_array_elements(parts) with ordinality v(p,n)
 join salon.services s on s.id=p->>'id' and s.business_id=b
 join salon.members m on m.id=(p->>'member')::uuid and m.business_id=b
 join salon.member_services ms on ms.member_id=m.id and ms.business_id=b and ms.service_id=s.id and ms.is_active;
 if (select count(*) from salon.appointment_items where business_id=b and appointment_id=a)<>jsonb_array_length(items) then raise exception 'incomplete'; end if;
 if remind then perform salon.queue(b,a,t); end if;
 return a;
end $$;



revoke all on function salon.book from public;
grant execute on function salon.book to salonya_public;
grant execute on function salon.book,salon.catalog,salon.slot_options to salonya_panel;

-- Solo se notifica que hubo cambios. Cada sesión vuelve a leer bajo su RLS.
create function salon.calendar_changed() returns trigger language plpgsql set search_path='' as $$
begin
 perform pg_notify('salonya_calendar','changed');
 return null;
end $$;
revoke all on function salon.calendar_changed from public;
create trigger calendar_change after insert or update on salon.appointments for each statement execute function salon.calendar_changed();
create trigger segment_change after insert or update on salon.appointment_items for each statement execute function salon.calendar_changed();

alter table salon.customers add column preferences text check(length(preferences)<=500);
drop policy panel_read on salon.customer_profiles;
create policy read_sensitive on salon.customer_profiles for select to salonya_panel using (
 salon.permitted(business_id,'{owner}') and exists(
   select from salon.customer_consents c where c.business_id=customer_profiles.business_id
     and c.customer_id=customer_profiles.customer_id and c.purpose='health_notes' and c.revoked_at is null));
create function salon.edit_profile(b uuid,c uuid,prefs text,allowed boolean,color text,allergy text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not salon.permitted(b,'{owner}') or allowed is null or length(prefs)>500 or length(color)>1000 or length(allergy)>1000 then return false; end if;
 update salon.customers set preferences=trim(prefs) where business_id=b and id=c;
 if not found then return false; end if;
 if allowed then
   if not exists(select from salon.customer_consents where business_id=b and customer_id=c and purpose='health_notes' and revoked_at is null) then
     insert into salon.customer_consents(business_id,customer_id,purpose,version) values(b,c,'health_notes','notas-1');
   end if;
   insert into salon.customer_profiles(business_id,customer_id,color_notes,allergy_notes)
     values(b,c,trim(color),trim(allergy)) on conflict(business_id,customer_id) do update
       set color_notes=excluded.color_notes,allergy_notes=excluded.allergy_notes;
 else
   update salon.customer_consents set revoked_at=now() where business_id=b and customer_id=c and purpose='health_notes' and revoked_at is null;
   delete from salon.customer_profiles where business_id=b and customer_id=c;
 end if;
 insert into salon.audit_log(business_id,actor_user_id,action,entity_id) values(b,salon.actor(),'profile_updated',c);
 return true;
end $$;
create function salon.stop_reminders(b uuid,c uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not salon.permitted(b,'{owner,manager}') then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 update salon.customer_consents set revoked_at=now() where business_id=b and customer_id=c and purpose='reminders' and revoked_at is null;
 update salon.appointments set reminders_enabled=false,reminder_email=null where business_id=b and customer_id=c;
 update salon.reminders r set status='skipped',locked_until=null where r.business_id=b and r.status in ('pending','failed','sending')
   and exists(select from salon.appointments a where a.business_id=b and a.id=r.appointment_id and a.customer_id=c);
 return true;
end $$;
revoke all on function salon.edit_profile,salon.stop_reminders from public;
grant execute on function salon.edit_profile,salon.stop_reminders to salonya_panel;
