create function salon.catalog(sl text) returns jsonb language sql security definer stable set search_path='' as $$
 select jsonb_build_object('services',(select jsonb_agg(jsonb_build_object('id',id,'name',name,'price',price_cop,'category',category,'duration',duration_min,'consult',not online_bookable or coalesce(deposit_cop,0)>0)) from salon.services where business_id=b.id and is_active),
 'team',(select jsonb_agg(jsonb_build_object('id',m.id,'name',display_name,'services',(select array_agg(service_id) from salon.member_services where business_id=b.id and member_id=m.id)) order by display_name) from salon.members m where m.business_id=b.id and m.is_active and exists(select from salon.member_services where business_id=b.id and member_id=m.id)))
 from salon.businesses b where slug=sl $$;

-- El motor elige un tramo por cada servicio. Reutilizado en lectura y escritura.
create function salon.assign(b uuid,items jsonb,at_time timestamptz) returns jsonb language plpgsql stable set search_path='' as $$
declare x jsonb; svc salon.services; who uuid; cursor_time timestamptz:=at_time; dt date:=(at_time at time zone 'America/Bogota')::date; span tstzrange; result jsonb:='[]';
begin
 if at_time<now()+interval '30 minutes' or at_time>now()+interval '60 days' or date_trunc('minute',at_time)<>at_time or extract(minute from at_time)::int%15<>0 or jsonb_array_length(items) not between 1 and 10 then return null; end if;
 for x in select value from jsonb_array_elements(items) loop
 select * into svc from salon.services where business_id=b and id=x->>'id' and is_active and online_bookable and coalesce(deposit_cop,0)=0;
 if not found then return null; end if;
 span:=tstzrange(cursor_time,cursor_time+make_interval(mins=>svc.duration_min),'[)');
 select m.id into who from salon.members m join salon.member_services ms on ms.member_id=m.id and ms.business_id=b and ms.service_id=svc.id
 where m.business_id=b and m.is_active and (x->>'member' is null or m.id=(x->>'member')::uuid)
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

create function salon.slots(sl text,items jsonb,day_local date) returns table(slot timestamptz) language sql stable security definer set search_path='' as $$
select t from salon.businesses b cross join generate_series(day_local::timestamp at time zone 'America/Bogota',(day_local+time '23:45') at time zone 'America/Bogota',interval '15 minutes') t
where b.slug=sl and salon.assign(b.id,items,t) is not null order by t $$;

create function salon.queue(b uuid,a uuid,t timestamptz) returns void language sql set search_path='' as $$
 insert into salon.reminders(business_id,appointment_id,kind,channel,scheduled_for)
 select b,a,k,'whatsapp',due from (values ('confirmation',now()),('h24',t-interval '24 hours'),('h2',t-interval '2 hours')) v(k,due) where due>=now()
$$;
create function salon.book(sl text,items jsonb,t timestamptz,full_name text,phone text,accepted boolean,idem uuid,token text,origin_hash text) returns uuid language plpgsql security definer set search_path='' as $$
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
 select b,a,n,s.id,m.id,s.name,tstzrange((p->>'start')::timestamptz,(p->>'finish')::timestamptz,'[)'),s.price_cop,coalesce(ms.commission_bps,m.commission_default_bps)
 from jsonb_array_elements(parts) with ordinality v(p,n)
 join salon.services s on s.id=p->>'id' and s.business_id=b
 join salon.members m on m.id=(p->>'member')::uuid and m.business_id=b
 join salon.member_services ms on ms.member_id=m.id and ms.business_id=b and ms.service_id=s.id;
 if (select count(*) from salon.appointment_items where business_id=b and appointment_id=a)<>jsonb_array_length(items) then raise exception 'incomplete'; end if;
 perform salon.queue(b,a,t);
 return a;
end $$;

create function salon.manage(sl text,token text,new_time timestamptz default null) returns boolean language plpgsql security definer set search_path='' as $$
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
 not exists(select from salon.working_hours h join salon.members m on m.id=h.member_id and m.business_id=b where m.is_active and h.business_id=b and h.member_id=i.member_id and h.weekday=extract(dow from dt) and p.span <@ tstzrange((dt+h.start_time) at time zone 'America/Bogota',(dt+h.end_time) at time zone 'America/Bogota','[)'))
 or exists(select from salon.time_off where business_id=b and member_id=i.member_id and during && p.span))) then return false; end if;
 update salon.appointment_items set blocks_time=false where business_id=b and appointment_id=ap.id;
 update salon.appointment_items set during=tstzrange(lower(during)+delta,upper(during)+delta,'[)'),blocks_time=true where business_id=b and appointment_id=ap.id;
 update salon.appointments set starts_at=new_time,ends_at=ends_at+delta,changes=1 where business_id=b and id=ap.id;
 end if;
 delete from salon.reminders where business_id=b and appointment_id=ap.id and status='pending';
 if new_time is not null then perform salon.queue(b,ap.id,new_time); end if;
 return true;
end $$;
grant execute on function salon.catalog,salon.slots,salon.book,salon.manage to salonya_public;
