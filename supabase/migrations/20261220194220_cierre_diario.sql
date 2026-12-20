
create table salon.cash_closures(
 business_id uuid references salon.businesses,cash_date date not null,closed_at timestamptz not null default clock_timestamp(),
 closed_by uuid not null, counted jsonb not null, summary jsonb not null, primary key(business_id,cash_date),
 foreign key(business_id,closed_by) references salon.members(business_id,id)
);
alter table salon.cash_closures enable row level security;
alter table salon.cash_closures force row level security;
revoke all on salon.cash_closures from public,salonya_panel,salonya_public,salonya_runtime,salonya_worker;
create policy cash_read on salon.cash_closures for select to salonya_panel using(salon.permitted(business_id,'{owner,manager}'));
grant select on salon.cash_closures to salonya_panel;

create function salon.cash_summary(b uuid,d date) returns jsonb language sql security definer stable set search_path='' as $$
 with visits as (select * from salon.sales where business_id=b and cash_date=d and salon.permitted(b,'{owner,manager}')),
 lines as (
  select l.*,l.quantity::bigint*l.unit_price_cop amount,
   (l.quantity::bigint*l.unit_price_cop*l.commission_bps_snapshot+5000)/10000 commission
  from visits v join salon.sale_lines l on l.business_id=v.business_id and l.sale_id=v.id
 ), payments as (
  select p.method,sum(p.amount_cop) amount from visits v join salon.payments p on p.business_id=v.business_id and p.sale_id=v.id group by p.method
 ), people as (
  select member_id,(array_agg(professional_name order by sale_id,position))[1] name,sum(amount) amount,sum(commission) commission
  from lines where member_id is not null group by member_id
 )
 select case when salon.permitted(b,'{owner,manager}') then coalesce(
   (select summary from salon.cash_closures where business_id=b and cash_date=d),
   jsonb_build_object('total',coalesce(sum(total_cop),0),'sales',count(*),
    'products',coalesce((select sum(amount) from lines where product_id is not null),0),
    'commission',coalesce((select sum(commission) from lines),0),
    'professionals',coalesce((select jsonb_agg(to_jsonb(people) order by name,member_id) from people),'[]'::jsonb),
    'methods','{"cash":0,"nequi":0,"card":0,"transfer":0}'::jsonb||coalesce((select jsonb_object_agg(method,amount) from payments),'{}'::jsonb))
 ) end from visits
$$;

create function salon.close_day(b uuid,d date,counts jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare report jsonb; actor_id uuid;
begin
 if not salon.permitted(b,'{owner,manager}') or d is null or d>(now() at time zone 'America/Bogota')::date then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 select id into actor_id from salon.members where business_id=b and user_id=salon.actor() and is_active and role in ('owner','manager');
 if not found then return false; end if;
 report:=salon.cash_summary(b,d);
 if counts is distinct from report->'methods' or (report->>'total')::bigint<>(select sum(value::bigint) from jsonb_each_text(counts)) then return false; end if;
 insert into salon.cash_closures(business_id,cash_date,closed_by,counted,summary)
  values(b,d,actor_id,counts,report) on conflict do nothing;
 if not found then return false; end if;
 insert into salon.audit_log(business_id,actor_user_id,action,entity_id) values(b,salon.actor(),'close_day',actor_id);
 return true;
end $$;

alter function salon.checkout rename to record_sale;
revoke all on function salon.record_sale from public,salonya_panel;
create function salon.checkout(b uuid,a uuid,cart jsonb,paid jsonb) returns text language plpgsql security definer set search_path='' as $$
begin
 if not salon.permitted(b,'{owner,manager}') then return 'denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 if exists(select from salon.cash_closures where business_id=b and cash_date=(now() at time zone 'America/Bogota')::date) then return 'closed'; end if;
 return salon.record_sale(b,a,cart,paid);
end $$;
revoke all on function salon.checkout,salon.cash_summary,salon.close_day from public;
grant execute on function salon.checkout,salon.cash_summary,salon.close_day to salonya_panel;
create trigger sales_changed after insert on salon.sales for each statement execute function salon.calendar_changed();
create trigger closures_changed after insert on salon.cash_closures for each statement execute function salon.calendar_changed();