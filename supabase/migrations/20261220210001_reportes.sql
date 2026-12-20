create function salon.report_period(b uuid,d date,e date) returns jsonb
language sql stable security definer set search_path='' as $$
 with visits as (
 select customer_id,status,starts_at>=d::timestamp at time zone 'America/Bogota' current_range
 from salon.appointments where business_id=b and status in ('completed','no_show')
 and starts_at>=(d-(e-d+1))::timestamp at time zone 'America/Bogota'
 and starts_at<(e+1)::timestamp at time zone 'America/Bogota'
 ), sales as (
 select id,total_cop from salon.sales where business_id=b and cash_date between d and e
 ), team as (
 select l.member_id,(array_agg(l.professional_name order by l.sale_id,l.position))[1] name,
 sum(l.quantity::bigint*l.unit_price_cop) amount,
 sum((l.quantity::bigint*l.unit_price_cop*l.commission_bps_snapshot+5000)/10000) commission
 from salon.sale_lines l join sales s on s.id=l.sale_id where l.business_id=b and l.member_id is not null group by l.member_id
 )
 select case when salon.permitted(b,'{owner}') and e-d between 0 and 365 then jsonb_build_object(
 'sales',coalesce((select sum(total_cop) from sales),0),
 'commission',coalesce((select sum(commission) from team),0),
 'team',coalesce((select jsonb_agg(to_jsonb(t) order by t.amount desc) from team t),'[]'),
 'attended',count(*) filter(where current_range and status='completed'),
 'missed',count(*) filter(where current_range and status='no_show'),
 'previous',count(*) filter(where not current_range),
 'previous_missed',count(*) filter(where not current_range and status='no_show'),
 'clients',count(distinct customer_id) filter(where current_range and status='completed'),
 'repeat',(select count(*) from (select customer_id from visits where current_range and status='completed' group by customer_id having count(*)>1) r)
 ) end from visits
$$;
revoke all on function salon.report_period from public;
grant execute on function salon.report_period to salonya_panel;
