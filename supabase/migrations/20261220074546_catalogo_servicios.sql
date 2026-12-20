alter table salon.businesses add column catalog_published boolean not null default false;

alter table salon.services
  add column description text not null default '' check (length(description) <= 240),
  add column photo_webp text check (length(photo_webp) <= 90000),
  add column sort_order integer not null default 100 check (sort_order between 1 and 9999),
  add column revision integer not null default 1,
  add constraint service_fields check (
    length(trim(name)) between 2 and 80 and length(trim(category)) between 2 and 48
    and lower(trim(category)) <> 'todos' and price_cop between 1 and 10000000
    and duration_min between 5 and 720
  );

create unique index service_name_per_category
  on salon.services (business_id, lower(trim(category)), lower(trim(name)));

create function salon.service_revision() returns trigger language plpgsql set search_path='' as $$
begin
  new.revision := old.revision + 1;
  return new;
end $$;
revoke all on function salon.service_revision from public;
create trigger service_revision before update on salon.services
  for each row execute function salon.service_revision();

create policy service_create on salon.services for insert to salonya_panel
  with check (salon.permitted(business_id,'{owner}'));
grant insert (business_id,id,name,category,description,price_cop,duration_min,
  online_bookable,deposit_cop,sort_order,photo_webp) on salon.services to salonya_panel;
grant update (category,description,deposit_cop,sort_order,photo_webp)
  on salon.services to salonya_panel;

-- Solo se anuncian profesionales activos con al menos un servicio visible.
create or replace function salon.catalog(sl text) returns jsonb
language sql security definer stable set search_path='' as $$
  with business as (
    select id from salon.businesses where slug=sl and catalog_published
  ), visible as (
    select s.* from salon.services s join business b on s.business_id=b.id where s.is_active
  ), available as (
    select m.id,m.display_name,ms.service_id from salon.members m
    join salon.member_services ms on ms.business_id=m.business_id and ms.member_id=m.id
    join visible v on v.business_id=ms.business_id and v.id=ms.service_id
    where m.is_active
  ), team as (
    select id,display_name,array_agg(service_id order by service_id) ids
    from available group by id,display_name
  )
  select jsonb_build_object(
    'services',coalesce((select jsonb_agg(jsonb_build_object(
      'id',v.id,'name',name,'price',price_cop,'category',category,'duration',duration_min,
      'deposit',deposit_cop,'description',description,'photo',photo_webp,'revision',revision,
      'consult',not online_bookable or coalesce(deposit_cop,0)>0
        or not exists(select from available where service_id=v.id)
    ) order by sort_order,name,id) from visible v),'[]'::jsonb),
    'team',coalesce((select jsonb_agg(jsonb_build_object(
      'id',id,'name',display_name,'services',ids
    ) order by display_name,id) from team),'[]'::jsonb)
  ) from business
$$;
revoke all on function salon.catalog from public;
grant execute on function salon.catalog to salonya_public;

-- Las consultas de cupos y las reservas usan el mismo filtro. El reintento
-- idempotente en book sigue devolviendo la cita ya confirmada.
alter function salon.assign(uuid,jsonb,timestamptz) rename to assign_segments;
revoke all on function salon.assign_segments from public,salonya_public,salonya_panel;
create function salon.assign(b uuid,items jsonb,at_time timestamptz) returns jsonb
language sql stable set search_path='' as $$
  select case when exists(select from salon.businesses where id=b and catalog_published)
    and not exists(
      select from jsonb_array_elements(items) i
      left join salon.services s on s.business_id=b and s.id=i->>'id'
      where s.id is null or (i - array['id','member','revision']) <> '{}'::jsonb
        or coalesce(i->>'revision','1') <> s.revision::text
    ) then salon.assign_segments(b,items,at_time) end
$$;
revoke all on function salon.assign from public,salonya_public,salonya_panel;
