
alter table salon.products add column revision integer not null default 1,add column is_active boolean not null default true;
alter table salon.payments drop constraint payments_pkey, add primary key(business_id,sale_id,method);
alter table salon.sale_lines add column label text,add column professional_name text;
update salon.sale_lines l set label=coalesce(
 (select p.name from salon.products p where p.id=l.product_id and p.business_id=l.business_id),
 (select i.service_name from salon.appointment_items i join salon.sales s on s.business_id=i.business_id and s.appointment_id=i.appointment_id
  where s.business_id=l.business_id and s.id=l.sale_id and i.position=l.position)),
 professional_name=(select m.display_name from salon.members m where m.business_id=l.business_id and m.id=l.member_id);
alter table salon.sale_lines alter column label set not null;

create function salon.save_product(b uuid,p uuid,title text,price int,units int,active boolean,rev int)
returns boolean language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if not salon.permitted(b,'{owner}') or num_nulls(title,price,units,active,rev)>0 or length(trim(title)) not between 2 and 80
   or price not between 1 and 10000000 or units not between 0 and 1000000 then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 if exists(select from salon.products where business_id=b and lower(name)=lower(trim(title)) and id is distinct from p) then return false; end if;
 if p is null and rev=0 then
   insert into salon.products(business_id,name,price_cop,stock,is_active) values(b,trim(title),price,units,active) returning id into target;
 else
   update salon.products set name=trim(title),price_cop=price,stock=units,is_active=active,revision=revision+1
    where business_id=b and id=p and revision=rev returning id into target;
 end if;
 if target is null then return false; end if;
 insert into salon.audit_log(business_id,actor_user_id,action,entity_id) values(b,salon.actor(),'save_product',target);
 return true;
end $$;

-- Una sola transacción para servicio, productos, pagos y descuento de existencias.
create function salon.checkout(b uuid,a uuid,cart jsonb,paid jsonb) returns text language plpgsql security definer set search_path='' as $$
declare sale uuid; total bigint; extra bigint; n int;
begin
 if not salon.permitted(b,'{owner,manager}') then return 'denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 perform 1 from salon.appointments where id=a and business_id=b and status='completed' for update;
 if not found or exists(select from salon.sales where business_id=b and appointment_id=a)
  or jsonb_typeof(cart) is distinct from 'array' or jsonb_typeof(paid) is distinct from 'object' then return 'invalid'; end if;
 n:=jsonb_array_length(cart);
 if n>50 or (select count(distinct (x->>'id')::uuid) from jsonb_array_elements(cart) x)<>n
 or exists(select from jsonb_array_elements(cart) x where jsonb_typeof(x)<>'object' or x-array['id','qty','revision']<>'{}'::jsonb
  or coalesce(x->>'qty','')!~'^[1-9][0-9]{0,2}$' or coalesce(x->>'revision','')!~'^[1-9][0-9]*$') then return 'invalid'; end if;
 if exists(select from jsonb_each(paid) where key not in ('nequi','cash','transfer','card') or jsonb_typeof(value)<>'number'
  or value::text!~'^[1-9][0-9]{0,9}$') then return 'amount'; end if;
 select sum(price_cop) into total from salon.appointment_items where business_id=b and appointment_id=a;
 select case when count(*)=n then coalesce(sum(p.price_cop::bigint*x.qty),0) end into extra
 from jsonb_to_recordset(cart) x(id uuid,qty int,revision int) join salon.products p on p.business_id=b and p.id=x.id
 where p.is_active and p.stock>=x.qty and p.revision=x.revision;
 if extra is null then return 'stock'; end if;
 total:=total+extra;
 if total is null or total not between 1 and 2147483647 or total is distinct from (select sum(value::bigint) from jsonb_each_text(paid)) then return 'amount'; end if;
 insert into salon.sales(business_id,appointment_id,total_cop) values(b,a,total) returning id into sale;
 insert into salon.sale_lines(business_id,sale_id,position,member_id,service_id,quantity,unit_price_cop,commission_bps_snapshot,label,professional_name)
 select b,sale,i.position,i.member_id,i.service_id,1,i.price_cop,i.commission_bps_snapshot,i.service_name,m.display_name
 from salon.appointment_items i join salon.members m on m.business_id=i.business_id and m.id=i.member_id where i.business_id=b and i.appointment_id=a;
 with changed as (
  update salon.products p set stock=p.stock-x.qty,revision=p.revision+1 from jsonb_to_recordset(cart) x(id uuid,qty int,revision int)
   where p.business_id=b and p.id=x.id and p.stock>=x.qty and p.revision=x.revision and p.is_active
   returning p.id,p.price_cop,p.name,x.qty
 )
 insert into salon.sale_lines(business_id,sale_id,position,product_id,quantity,unit_price_cop,commission_bps_snapshot,label)
 select b,sale,-row_number() over(order by id),id,qty,price_cop,0,name from changed;
 get diagnostics n=row_count;
 if n<>jsonb_array_length(cart) then raise exception 'stock changed'; end if;
 insert into salon.payments select b,sale,key,value::int from jsonb_each_text(paid);
 insert into salon.audit_log(business_id,actor_user_id,action,entity_id) values(b,salon.actor(),'checkout',sale);
 return 'ok';
exception when data_exception then return 'invalid';
end $$;

-- Mantener los clientes de la primera demo por la misma ruta de cobro.
alter function salon.close_visit rename to visit_state_v1;
revoke all on function salon.visit_state_v1 from public,salonya_panel;
create function salon.close_visit(b uuid,a uuid,action text,product uuid default null) returns boolean language plpgsql security definer set search_path='' as $$
declare cart jsonb:='[]'; total bigint; item salon.products;
begin
 if not salon.permitted(b,'{owner,manager}') then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 if action in ('completed','cancelled','no_show') then return salon.visit_state_v1(b,a,action,null); end if;
 if action is null or action not in ('cash','card','transfer','nequi') then return false; end if;
 select sum(price_cop) into total from salon.appointment_items where business_id=b and appointment_id=a;
 if product is not null then
  select * into item from salon.products where business_id=b and id=product;
  if not found then return false; end if;
  cart:=jsonb_build_array(jsonb_build_object('id',product,'qty',1,'revision',item.revision));
  total:=total+item.price_cop;
 end if;
 return salon.checkout(b,a,cart,jsonb_build_object(action,total))='ok';
end $$;
revoke all on function salon.save_product,salon.checkout,salon.close_visit from public;
grant execute on function salon.save_product,salon.checkout,salon.close_visit to salonya_panel;