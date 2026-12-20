-- Datos exclusivamente locales.
set local search_path=salon,public;
insert into businesses(id,name,slug) values ('10000000-0000-4000-8000-000000000001','Divinas Salon','divinas-salon'),('10000000-0000-4000-8000-000000000002','Salón de prueba','otro-salon') on conflict do nothing;
insert into subscriptions(business_id,plan_id,status) select id,'free','active' from businesses where slug in ('divinas-salon','otro-salon') on conflict do nothing;
update businesses set catalog_published=true where slug='divinas-salon';
insert into members(business_id,user_id,display_name,role)
select id,id,'Administración','owner' from businesses where slug='otro-salon' on conflict do nothing;
-- La cuenta de Auth de la demo sustituyó al propietario ficticio de la fase 3.
update members set is_active=false
 where business_id='10000000-0000-4000-8000-000000000001' and user_id=business_id
   and role='owner' and display_name='Administración' and is_active;
insert into members(business_id, user_id, display_name,role,commission_default_bps)
select id,u::uuid,n,'stylist',c from businesses cross join (values
('20000000-0000-4000-8000-000000000001','Laura',4000),
('20000000-0000-4000-8000-000000000002','Isabel',3500),
('20000000-0000-4000-8000-000000000003','Diana',4500)
) x(u,n,c) where slug='divinas-salon' on conflict do nothing;
insert into services(business_id,id,name,category,duration_min,price_cop,online_bookable)
select b.id,s.* from businesses b cross join (values
('cepillado','Cepillado y planchado','Cabello',90,40000,true),
('gel','Builder gel','Uñas',150,100000,true),
('cejas','Cejas con cera','Cejas y pestañas',20,20000,true),
('corte','Corte con diseño','Cabello',40,50000,true),
('facial','Limpieza facial sencilla','Estética',60,130000,true),
('pierna','Depilación media pierna','Depilación',30,40000,true),
('peinado','Peinado','Cabello',60,60000,false),
('express','Pestañas express','Cejas y pestañas',30,50000,false),
('maquillaje','Maquillaje','Estética',90,150000,false),
('puntas','Corte de puntas','Cabello',30,35000,true),
('tinte','Aplicación de tinte','Cabello',90,70000,true),
('henna','Cejas con henna','Cejas y pestañas',40,45000,false),
('axilas','Depilación de axilas','Depilación',20,20000,true)
) s where b.slug in ('divinas-salon','otro-salon') on conflict do nothing;
update services set sort_order=array_position(array['cepillado','gel','cejas','corte','facial','pierna','peinado','express','maquillaje','puntas','tinte','henna','axilas'],id) where business_id in (select id from businesses where slug in ('divinas-salon','otro-salon')) and revision=1 and sort_order=100 and id in ('cepillado','gel','cejas','corte','facial','pierna','peinado','express','maquillaje','puntas','tinte','henna','axilas');
insert into member_services(business_id,member_id,service_id)
select m.business_id,m.id,s.id from members m join services s using(business_id)
where m.business_id='10000000-0000-4000-8000-000000000001' and s.id in ('cepillado','gel','cejas','corte','facial','pierna','peinado','express','maquillaje','puntas','tinte','henna','axilas') and not exists (select from member_services ms where ms.business_id=s.business_id and ms.service_id=s.id) and role='stylist' and (display_name='Isabel' or (display_name='Laura' and category='Cabello') or (display_name='Diana' and category<>'Cabello')) on conflict do nothing;
insert into working_hours(business_id,member_id,weekday,start_time,end_time)
select business_id,id,d,case when d=0 then '10:00'::time else '09:00'::time end,case when d=0 then '17:00'::time else '20:00'::time end from members cross join generate_series(0,6) d where business_id='10000000-0000-4000-8000-000000000001' and role='stylist' and schedule_revision=1 and not exists(select from working_hours h where h.member_id=members.id);
insert into products(business_id,name,price_cop,stock)
select id,'Champú de muestra',35000,100 from businesses where slug in ('divinas-salon','otro-salon') and not exists(select from products where business_id=businesses.id);
reset search_path;
