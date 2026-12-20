-- Las funciones de control pertenecen al administrador de migraciones.
create function salon.actor() returns uuid language sql stable set search_path='' as $$
select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function salon.permitted(b uuid,roles text[],person uuid default null) returns boolean language sql security definer stable set search_path='' as $$
select exists(select 1 from salon.members where business_id=b and user_id=salon.actor() and is_active and (role=any(roles) or id=person) and business_id=nullif(current_setting('app.business_id',true),'')::uuid) $$;
grant execute on function salon.permitted, salon.actor to salonya_panel;
do $$
declare t text; cond text;
begin
for t in select tablename from pg_tables where schemaname='salon' loop
 execute format('alter table salon.%I enable row level security',t);
 execute format('alter table salon.%I force row level security',t);
 execute format('revoke all on salon.%I from public,salonya_runtime,salonya_panel,salonya_public',t);
 if t in ('rate_limits','webhook_events') then continue; end if;
 cond:=case
 when t='plans' then 'true'
 when t='businesses' then 'salon.permitted(id,''{owner,manager,stylist}'')'
 when t in ('subscriptions','audit_log') then 'salon.permitted(business_id,''{owner}'')'
 when t='members' then 'salon.permitted(business_id,''{owner,manager}'',id)'
 when t in ('appointment_items','sale_lines','working_hours','member_services','time_off') then 'salon.permitted(business_id,''{owner,manager}'',member_id)'
 when t='services' then 'salon.permitted(business_id,''{owner,manager,stylist}'')'
 when t='customer_profiles' then 'salon.permitted(business_id,''{owner,manager}'') and exists(select from salon.customer_consents c where c.business_id=customer_profiles.business_id and c.customer_id=customer_profiles.customer_id and purpose=''health_notes'' and revoked_at is null)'
 else 'salon.permitted(business_id,''{owner,manager}'')' end;
 execute format('create policy panel_read on salon.%I for select to salonya_panel using (%s)',t,cond);
 execute format('grant select on salon.%I to salonya_panel',t);
end loop;
end $$;
create policy service_edit on salon.services for update to salonya_panel using (salon.permitted(business_id,'{owner}')) with check(salon.permitted(business_id,'{owner}'));
grant update(name,price_cop,duration_min,is_active,online_bookable) on salon.services to salonya_panel;
create policy team_edit on salon.members for update to salonya_panel using (salon.permitted(business_id,'{owner}')) with check(salon.permitted(business_id,'{owner}'));
grant update(commission_default_bps,display_name) on salon.members to salonya_panel;
