create function salon.close_visit(b uuid,a uuid,action text,product uuid default null) returns boolean language plpgsql security definer set search_path='' as $$
declare ap salon.appointments; sale uuid; total int; extra int:=0;
begin
 if not salon.permitted(b,'{owner,manager}') then return false; end if;
 select * into ap from salon.appointments where business_id=b and id=a for update;
 if not found then return false; end if;
 if action in ('completed','no_show','cancelled') and ap.status='confirmed' then
 update salon.appointments set status=action where business_id=b and id=a;
 update salon.reminders set status='skipped' where business_id=b and appointment_id=a and status='pending';
 if action='cancelled' then update salon.appointment_items set blocks_time=false where business_id=b and appointment_id=a; end if;
 elsif action in ('cash','card','nequi','transfer') and ap.status='completed' and not exists(select from salon.sales where business_id=b and appointment_id=a) then
 if product is not null then
 update salon.products set stock=stock-1 where business_id=b and id=product and stock>0 returning price_cop into extra;
 if not found then return false; end if;
 end if;
 select sum(price_cop)+extra into total from salon.appointment_items where business_id=b and appointment_id=a;
 insert into salon.sales(business_id,appointment_id,total_cop) values(b,a,total) returning id into sale;
 insert into salon.sale_lines(business_id,sale_id,position,member_id,service_id,quantity,unit_price_cop,commission_bps_snapshot)
 select b,sale,position,member_id,service_id,1,price_cop,commission_bps_snapshot from salon.appointment_items where business_id=b and appointment_id=a;
 if product is not null then insert into salon.sale_lines(business_id,sale_id,position,product_id,quantity,unit_price_cop,commission_bps_snapshot) values(b,sale,0,product,1,extra,0); end if;
 insert into salon.payments values(b,sale,action,total);
 else return false; end if;
 insert into salon.audit_log(business_id,actor_user_id,action,entity_id) values (b,salon.actor(),action,a);
 return true;
end $$;
grant execute on function salon.close_visit to salonya_panel;
