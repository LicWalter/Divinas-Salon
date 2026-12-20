insert into salon.plans(code) values ('free') on conflict do nothing;

create table salon.access_codes(
  business_id uuid not null references salon.businesses,
  code_hash text primary key check(code_hash ~ '^[a-f0-9]{64}$'),
  role text not null check(role in ('manager','stylist')),
  expires_at timestamptz not null,
  used_at timestamptz
);
alter table salon.access_codes enable row level security;
alter table salon.access_codes force row level security;
revoke all on salon.access_codes from public,salonya_runtime,salonya_panel,salonya_public;

-- Única lectura anterior a la selección del salón, limitada al usuario verificado.
create function salon.my_memberships()
returns table (business_id uuid, name text, slug text, role text, display_name text, member_id uuid)
language sql stable security definer set search_path='' as $$
  select b.id,b.name,b.slug,m.role,m.display_name,m.id
  from salon.members m join salon.businesses b on b.id=m.business_id
  where m.user_id=salon.actor() and m.is_active order by b.id
$$;

create function salon.register_business(title text,handle text,person text)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=salon.actor(); created uuid;
begin
  if actor_id is null or length(trim(title)) not between 2 and 80
    or length(trim(person)) not between 2 and 70
    or length(handle) not between 3 and 48 or handle !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    or handle in ('agenda','api','auth','login','registro','onboarding','panel','salones','cuenta','servicios','equipo','clientas','caja','ajustes','precios','reportes','reservar','divinas-salon','otro-salon','demo','admin','acceso')
    then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('identity:'||actor_id::text,0));
  if exists(select from salon.members where user_id=actor_id and is_active) then return null; end if;
  insert into salon.businesses(name,slug) values(trim(title),handle)
    on conflict(slug) do nothing returning id into created;
  if created is null then return null; end if;
  insert into salon.members(business_id,user_id,display_name,role)
    values(created,actor_id,trim(person),'owner');
  insert into salon.subscriptions(business_id,plan_id,status) values(created,'free','active');
  return created;
end $$;

create function salon.issue_code(target_role text,digest text) returns boolean
language plpgsql security definer set search_path='' as $$
declare b uuid:=nullif(current_setting('app.business_id',true),'')::uuid;
begin
  if not salon.permitted(b,'{owner}') or target_role not in ('manager','stylist')
    or exists(select from salon.businesses where id=b and slug in ('divinas-salon','otro-salon'))
    then return false; end if;
  insert into salon.access_codes(business_id,role,code_hash,expires_at)
    values(b,target_role,digest,now()+interval '24 hours');
  return true;
end $$;

create function salon.join_business(digest text,person text) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=salon.actor(); invitation salon.access_codes;
begin
  if actor_id is null or length(trim(person)) not between 2 and 70 then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('identity:'||actor_id::text,0));
  if exists(select from salon.members where user_id=actor_id and is_active) then return false; end if;
  select * into invitation from salon.access_codes
    where code_hash=digest and expires_at>now() and used_at is null for update;
  if not found then return false; end if;
  insert into salon.members(business_id,user_id,display_name,role)
    values(invitation.business_id,actor_id,trim(person),invitation.role)
    on conflict (business_id,user_id) do nothing;
  if not found then return false; end if;
  update salon.access_codes set used_at=now() where code_hash=digest;
  return true;
end $$;

-- La vista de profesional no requiere leer la tabla de clientas ni el resto de la cita.
create function salon.my_schedule()
returns table(service text,starts_at timestamptz,ends_at timestamptz,status text)
language sql stable security definer set search_path='' as $$
  select i.service_name,lower(i.during),upper(i.during),a.status
  from salon.appointment_items i
  join salon.appointments a on a.business_id=i.business_id and a.id=i.appointment_id
  join salon.members m on m.business_id=i.business_id and m.id=i.member_id
  where m.user_id=salon.actor() and m.is_active and m.role='stylist'
    and m.business_id=nullif(current_setting('app.business_id',true),'')::uuid
    and a.status<>'cancelled' order by lower(i.during)
$$;
revoke all on function salon.my_memberships,salon.register_business,salon.issue_code,
  salon.join_business,salon.my_schedule from public,salonya_runtime,salonya_public;
grant execute on function salon.my_memberships,salon.register_business,salon.issue_code,
  salon.join_business,salon.my_schedule to salonya_panel;
