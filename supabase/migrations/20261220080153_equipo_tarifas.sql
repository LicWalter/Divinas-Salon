-- Los cupos incluyen todas las cuentas activas. Una invitación no reserva plaza.
update salon.plans set max_members=4 where code='free';
alter table salon.plans add constraint positive_member_limit check(max_members>0);
alter table salon.members add column revision integer not null default 1;
alter table salon.member_services
  add column price_override_cop integer check(price_override_cop between 1 and 10000000),
  add column is_active boolean not null default true;
alter table salon.access_codes add column id uuid not null default gen_random_uuid(),
  add column revoked_at timestamptz, add unique(business_id,id);
create index pending_access on salon.access_codes(business_id,expires_at)
  where used_at is null and revoked_at is null;

create function salon.room_for_member(b uuid) returns boolean language sql stable set search_path='' as $$
  select exists(select from salon.subscriptions s join salon.plans p on p.code=s.plan_id
    where s.business_id=b and s.status in ('active','trialing','grace')
      and (p.max_members is null or p.max_members>(select count(*) from salon.members where business_id=b and is_active)))
$$;
revoke all on function salon.room_for_member from public,salonya_panel,salonya_public;

create or replace function salon.issue_code(target_role text,digest text) returns boolean
language plpgsql security definer set search_path='' as $$
declare b uuid:=nullif(current_setting('app.business_id',true),'')::uuid;
begin
  if not salon.permitted(b,'{owner}') or target_role not in ('manager','stylist')
    or exists(select from salon.businesses where id=b and slug in ('divinas-salon','otro-salon'))
    then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(b::text,0));
  if not salon.room_for_member(b) then return false; end if;
  insert into salon.access_codes(business_id,role,code_hash,expires_at)
    values(b,target_role,digest,now()+interval '24 hours');
  return true;
end $$;

create or replace function salon.join_business(digest text,person text) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=salon.actor(); invitation salon.access_codes;
begin
  if actor_id is null or person is null or length(trim(person)) not between 2 and 70 then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('identity:'||actor_id::text,0));
  if exists(select from salon.members where user_id=actor_id and is_active) then return false; end if;
  select * into invitation from salon.access_codes
    where code_hash=digest and revoked_at is null and used_at is null for update;
  if not found then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(invitation.business_id::text,0));
  if invitation.expires_at<=clock_timestamp() or not salon.room_for_member(invitation.business_id) then return false; end if;
  insert into salon.members(business_id,user_id,display_name,role)
    values(invitation.business_id,actor_id,trim(person),invitation.role)
    on conflict (business_id,user_id) do nothing;
  if not found then return false; end if;
  update salon.access_codes set used_at=now() where code_hash=digest;
  return true;
end $$;

create function salon.pending_invites(b uuid)
returns table(id uuid,role text,expires_at timestamptz)
language sql stable security definer set search_path='' as $$
  select c.id,c.role,c.expires_at from salon.access_codes c
    where c.business_id=b and salon.permitted(b,'{owner}') and c.expires_at>now()
    and c.revoked_at is null and c.used_at is null order by c.expires_at desc
$$;
create function salon.revoke_invite(b uuid,target uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  update salon.access_codes set revoked_at=now()
  where business_id=b and id=target and salon.permitted(b,'{owner}')
    and expires_at>now() and used_at is null and revoked_at is null;
  return found;
end $$;

create function salon.set_member_active(b uuid,person uuid,active boolean,rev integer) returns text
language plpgsql security definer set search_path='' as $$
declare account uuid;
begin
  if not salon.permitted(b,'{owner}') or active is null then return 'invalid'; end if;
  select user_id into account from salon.members
    where business_id=b and id=person and role<>'owner';
  if not found then return 'invalid'; end if;
  perform pg_advisory_xact_lock(hashtextextended('identity:'||account::text,0));
  perform pg_advisory_xact_lock(hashtextextended(b::text,0));
  if active then
    if not salon.room_for_member(b) then return 'limit'; end if;
    if exists(select from salon.members where user_id=account and is_active) then return 'account'; end if;
  elsif exists(select from salon.appointment_items i join salon.appointments a
    on a.business_id=i.business_id and a.id=i.appointment_id
    where i.business_id=b and i.member_id=person and a.status='confirmed' and upper(i.during)>now())
    then return 'appointments';
  end if;
  update salon.members set is_active=active,revision=revision+1
    where business_id=b and id=person and role<>'owner' and revision=rev and is_active<>active;
  if not found then return 'stale'; end if;
  update salon.services s set sort_order=s.sort_order where s.business_id=b and exists(
    select from salon.member_services ms where ms.business_id=b and ms.member_id=person and ms.is_active and ms.service_id=s.id);
  return 'ok';
end $$;

-- La lista se guarda completa. Las bajas lógicas conservan las claves históricas.
create function salon.save_member(b uuid,person uuid,rev integer,label text,bps integer,items jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare kind text;
begin
  if not salon.permitted(b,'{owner}') or label is null or length(trim(label)) not between 2 and 70
    or bps is null or bps not between 0 and 10000 or jsonb_typeof(items) is distinct from 'array'
    then return 'invalid'; end if;
  perform pg_advisory_xact_lock(hashtextextended(b::text,0));
  select role into kind from salon.members where business_id=b and id=person and revision=rev and is_active and role<>'owner' for update;
  if not found then return 'stale'; end if;
  if kind<>'stylist' and (bps<>0 or items<>'[]'::jsonb) then return 'invalid'; end if;
  if jsonb_array_length(items)<>(select count(distinct x->>'id') from jsonb_array_elements(items) x)
    or exists(select from jsonb_to_recordset(items) x(id text,price integer,commission integer)
      left join salon.services s on s.business_id=b and s.id=x.id
      where s.id is null or x.price not between 1 and 10000000
        or x.commission not between 0 and 10000 or x.price<s.deposit_cop
        or (not s.is_active and not exists(select from salon.member_services ms
          where ms.business_id=b and ms.service_id=x.id and ms.member_id=person and ms.is_active)))
    then return 'invalid'; end if;
  update salon.members set display_name=trim(label),commission_default_bps=bps,revision=revision+1
    where business_id=b and id=person;
  -- Invalidar las selecciones cuyo precio o profesional pudo cambiar.
  update salon.services s set sort_order=s.sort_order where s.business_id=b and (
    exists(select from salon.member_services ms where ms.business_id=b and ms.member_id=person and ms.is_active and ms.service_id=s.id)
    or exists(select from jsonb_array_elements(items) x where x->>'id'=s.id));
  update salon.member_services set is_active=false where business_id=b and member_id=person and is_active
    and not exists(select from jsonb_array_elements(items) x where x->>'id'=service_id);
  insert into salon.member_services(business_id,member_id,service_id,price_override_cop,commission_bps)
    select b,person,x.id,x.price,x.commission from jsonb_to_recordset(items) x(id text,price integer,commission integer)
    on conflict(business_id,member_id,service_id) do update set is_active=true,
      price_override_cop=excluded.price_override_cop,commission_bps=excluded.commission_bps;
  return 'ok';
end $$;
revoke all on function salon.save_member,salon.set_member_active,salon.pending_invites,salon.revoke_invite from public,salonya_runtime,salonya_public;
grant execute on function salon.save_member,salon.set_member_active,salon.pending_invites,salon.revoke_invite to salonya_panel;

create function salon.check_deposit() returns trigger language plpgsql set search_path='' as $$
begin
  if exists(select from salon.member_services ms where ms.business_id=new.business_id and ms.service_id=new.id
    and ms.is_active and ms.price_override_cop<new.deposit_cop)
    then raise exception 'deposit exceeds assigned price' using errcode='23514',constraint='assigned_price'; end if;
  return new;
end $$;
revoke all on function salon.check_deposit from public;
create trigger deposit_limit before update of deposit_cop on salon.services for each row execute function salon.check_deposit();

create or replace function salon.catalog(sl text) returns jsonb
language sql security definer stable set search_path='' as $$
  with business as (
    select id from salon.businesses where slug=sl and catalog_published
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
 and exists(select from salon.working_hours h where h.business_id=b and h.member_id=m.id and h.weekday=extract(dow from dt) and span <@ tstzrange((dt+h.start_time) at time zone 'America/Bogota',(dt+h.end_time) at time zone 'America/Bogota','[)'))
 and not exists(select from salon.time_off where business_id=b and member_id=m.id and during && span)
 and not exists(select from salon.appointment_items where business_id=b and member_id=m.id and blocks_time and during && span)
 order by (select count(*) from salon.appointment_items where business_id=b and member_id=m.id and blocks_time and (lower(during) at time zone 'America/Bogota')::date=dt),m.display_name,m.id limit 1;
 if who is null then return null; end if;
 result:=result||jsonb_build_object('id',svc.id,'member',who,'start',lower(span),'finish',upper(span));
 cursor_time:=upper(span);
 end loop;
 return result;
end $$;

create or replace function salon.book(sl text,items jsonb,t timestamptz,full_name text,phone text,accepted boolean,idem uuid,token text,origin_hash text) returns uuid language plpgsql security definer set search_path='' as $$
declare b uuid; a uuid; c uuid; parts jsonb; attempts int;
begin
 if accepted is not true or length(trim(full_name)) not between 2 and 70 or token !~ '^[a-f0-9]{64}$' then raise exception 'invalid'; end if;
 select id into strict b from salon.businesses where slug=sl;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 select id into a from salon.appointments where business_id=b and idempotency_key=idem and token_hash=token;
 if found then return a; end if;
 insert into salon.rate_limits values (origin_hash,date_trunc('minute',now()),1) on conflict(key_hash,window_start) do update set count=salon.rate_limits.count+1 returning count into attempts;
 if attempts>12 then return null; end if;
 parts:=salon.assign(b,items,t);
 if parts is null then return '00000000-0000-0000-0000-000000000000'; end if;
 insert into salon.customers(business_id,full_name,phone_e164) values(b,trim(full_name),phone) on conflict(business_id,phone_e164) do update set phone_e164=excluded.phone_e164 returning id into c;
 insert into salon.customer_consents(business_id,customer_id,purpose,version) values(b,c,'booking','demo-1'),(b,c,'reminders','demo-1');
 insert into salon.appointments(business_id,customer_id,starts_at,ends_at,idempotency_key,token_hash) values(b,c,t,(parts->-1->>'finish')::timestamptz,idem,token) returning id into a;
 insert into salon.appointment_items(business_id,appointment_id,position,service_id,member_id,service_name,during,price_cop,commission_bps_snapshot)
 select b,a,n,s.id,m.id,s.name,tstzrange((p->>'start')::timestamptz,(p->>'finish')::timestamptz,'[)'),coalesce(ms.price_override_cop,s.price_cop),coalesce(ms.commission_bps,m.commission_default_bps)
 from jsonb_array_elements(parts) with ordinality v(p,n)
 join salon.services s on s.id=p->>'id' and s.business_id=b
 join salon.members m on m.id=(p->>'member')::uuid and m.business_id=b
 join salon.member_services ms on ms.member_id=m.id and ms.business_id=b and ms.service_id=s.id and ms.is_active;
 if (select count(*) from salon.appointment_items where business_id=b and appointment_id=a)<>jsonb_array_length(items) then raise exception 'incomplete'; end if;
 perform salon.queue(b,a,t);
 return a;
end $$;


-- Para «cualquiera» se comunica la asignación exacta antes de confirmar el total.
create function salon.slot_options(sl text,items jsonb,day_local date)
returns table(slot timestamptz,assigned jsonb) language sql stable security definer set search_path='' as $$
  with options as materialized (
    select t, salon.assign(b.id,items,t) parts from salon.businesses b
    cross join generate_series(day_local::timestamp at time zone 'America/Bogota',
      (day_local+time '23:45') at time zone 'America/Bogota',interval '15 minutes') t
    where b.slug=sl and b.catalog_published
  )
  select t,(select jsonb_agg(x->'member' order by n) from jsonb_array_elements(parts) with ordinality e(x,n))
    from options where parts is not null order by t
$$;
revoke all on function salon.slot_options from public;
grant execute on function salon.slot_options to salonya_public;
