
-- 8. Validación común en reservas públicas y recepción.
create function salon.valid_selection(b uuid,items jsonb) returns boolean
language sql stable set search_path='' as $$
 select jsonb_typeof(items)='array' and jsonb_array_length(items) between 1 and 10
   and jsonb_array_length(items)=(select count(distinct i->>'id') from jsonb_array_elements(items) i)
   and not exists(select from jsonb_array_elements(items) i
     left join salon.services s on s.business_id=b and s.id=i->>'id'
     where s.id is null or (i - array['id','member','revision']) <> '{}'::jsonb
       or coalesce(i->>'revision','1')<>s.revision::text)
$$;
revoke all on function salon.valid_selection from public;
create or replace function salon.assign(b uuid,items jsonb,at_time timestamptz) returns jsonb
language sql stable set search_path='' as $$
 select case when exists(select from salon.businesses where id=b and catalog_published)
   and salon.valid_selection(b,items) then salon.assign_segments(b,items,at_time) end
$$;

-- 9. Datos editoriales públicos separados de los campos privados del negocio.
alter table salon.businesses add column address text check(length(address)<=160),
  add column introduction text check(length(introduction)<=200);
create function salon.configure_page(b uuid,published boolean,location text,intro text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not salon.permitted(b,'{owner}') or published is null or (published and coalesce(length(trim(location)),0)<4) then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 update salon.businesses set catalog_published=published,address=trim(location),introduction=trim(intro)
   where id=b and slug not in ('divinas-salon','otro-salon');
 return found;
end $$;
create function salon.public_page(sl text) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('name',b.name,'address',b.address,'intro',b.introduction,
   'hours',coalesce((select jsonb_object_agg(weekday,periods) from (
     select h.weekday,string_agg(distinct to_char(h.start_time,'HH24:MI')||' – '||to_char(h.end_time,'HH24:MI'),', ') periods
       from salon.working_hours h join salon.members m on m.id=h.member_id and m.business_id=h.business_id
       where h.business_id=b.id and m.is_active and m.role='stylist' group by h.weekday) x),'{}'::jsonb))
 from salon.businesses b where slug=sl and catalog_published
$$;
revoke all on function salon.configure_page,salon.public_page from public;
grant execute on function salon.configure_page to salonya_panel;
grant execute on function salon.public_page to salonya_public;
