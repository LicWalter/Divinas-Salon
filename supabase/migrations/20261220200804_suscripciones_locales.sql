
-- Simulación local. La suscripción del negocio es independiente de la caja.
alter table salon.plans add column monthly_cop int not null default 0 check(monthly_cop>=0);
update salon.plans set monthly_cop=case code when 'pro' then 49900 when 'plus' then 89900 else 0 end;

alter table salon.subscriptions
 add column billing_revision bigint not null default 0,
 add column billing_anchor timestamptz,
 add column billing_cycle int not null default 0 check(billing_cycle>=0),
 add column current_period_end timestamptz,
 add column cancel_at_period_end boolean not null default false,
 add column next_retry_at timestamptz;

-- Calcular desde el aniversario original (31 ene -> 28 feb -> 31 mar).
create function salon.period_end(anchor_at timestamptz,cycle_no int) returns timestamptz
language sql stable set search_path='' as $$
 select ((anchor_at at time zone 'America/Bogota')+make_interval(months=>cycle_no)) at time zone 'America/Bogota'
$$;
update salon.subscriptions set billing_anchor=now(),billing_cycle=1,current_period_end=salon.period_end(now(),1)
where plan_id<>'free' and status='active';

create table salon.subscription_charges(
 business_id uuid not null references salon.subscriptions(business_id),
 reference uuid not null default gen_random_uuid() unique,
 transaction_id text not null unique default 'sim-'||gen_random_uuid()::text,
 plan_id text not null references salon.plans(code) check(plan_id<>'free'),
 amount_cop int not null check(amount_cop>0),
 kind text not null check(kind in ('initial','change','renew','retry')),
 status text not null default 'PENDING' check(status in ('PENDING','APPROVED','DECLINED','ERROR','VOIDED')),
 anchor_at timestamptz not null,
 cycle_no int not null check(cycle_no>0),
 created_at timestamptz not null default now(),
 finished_at timestamptz,
 primary key(business_id,reference),
 check((finished_at is null)=(status='PENDING'))
);
create unique index one_pending_charge on salon.subscription_charges(business_id) where status='PENDING';
create unique index one_approved_cycle on salon.subscription_charges(business_id,anchor_at,cycle_no) where status='APPROVED';
create index recent_charges on salon.subscription_charges(business_id,created_at desc);
alter table salon.subscription_charges enable row level security;
alter table salon.subscription_charges force row level security;
revoke all on salon.subscription_charges from public,salonya_runtime,salonya_public,salonya_panel,salonya_worker;
create policy owner_read on salon.subscription_charges for select to salonya_panel using (salon.permitted(business_id,'{owner}'));
grant select on salon.subscription_charges to salonya_panel;

-- Los vencimientos afectan los cupos incluso si el proceso local está detenido.
create or replace function salon.rights(b uuid) returns table(plan_id text,status text,enabled boolean,max_members integer,max_appointments_month integer,trial_ends_at timestamptz,grace_ends_at timestamptz)
language sql stable set search_path='' as $$
 with state as (
 select s.*,(s.status='trialing' and coalesce(s.trial_ends_at<=now(),true))
    or (s.cancel_at_period_end and s.current_period_end<=now()) expired
 from salon.subscriptions s where business_id=b
 )
 select p.code,case when expired then 'active' else s.status end,
  expired or s.status='trialing' or (s.status='active' and (s.current_period_end is null or s.current_period_end>now()))
   or (s.status='grace' and coalesce(s.grace_ends_at>now(),false)),
  p.max_members,p.max_appointments_month,s.trial_ends_at,s.grace_ends_at
 from state s join salon.plans p on p.code=case when expired then 'free' else s.plan_id end
$$;

-- Punto único de serialización para el panel y el reloj. Sin permisos de ejecución directos.
create function salon.process_subscription(b uuid,op text,rev bigint) returns jsonb
language plpgsql set search_path='' as $$
declare
 s salon.subscriptions; c salon.subscription_charges;
 target text; reason text; anchor_at timestamptz; cycle_no int;
 invalid constant jsonb:='{"result":"invalid"}';
 idle constant jsonb:='{"result":"idle"}';
begin
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 select * into s from salon.subscriptions where business_id=b for update;
 if not found then return invalid; end if;
 if op<>'tick' and s.billing_revision is distinct from rev then return '{"result":"stale"}'; end if;
 select * into c from salon.subscription_charges where business_id=b and status='PENDING';
 if found then
   if op='resolve' then
    return jsonb_build_object('result','pending','reference',c.reference,'transaction',c.transaction_id,'amount',c.amount_cop);
   end if;
   return idle;
 end if;
 if op='tick' then
   if s.status='active' and s.current_period_end<=now() then
     op:=case when s.cancel_at_period_end then 'expire' else 'renew' end;
   elsif s.status='grace' and s.grace_ends_at<=now() then op:='expire';
   elsif s.status='grace' and s.next_retry_at<=now() then op:='retry';
   else return idle;
   end if;
 end if;
 if op='trial' and s.plan_id='free' and s.status='active' and s.trial_ends_at is null then
   update salon.subscriptions set plan_id='pro',status='trialing',trial_ends_at=now()+interval '14 days' where business_id=b;
 elsif op='cancel' and s.status='active' and s.current_period_end is not null and not s.cancel_at_period_end then
   update salon.subscriptions set cancel_at_period_end=true where business_id=b;
 elsif op='resume' and s.cancel_at_period_end and s.current_period_end>now() then
   update salon.subscriptions set cancel_at_period_end=false where business_id=b;
 elsif (op='expire' and s.cancel_at_period_end) or (op='free' and s.status in ('trialing','past_due','grace')) then
   update salon.subscriptions set plan_id='free',status='active',billing_cycle=0,billing_anchor=null,
      current_period_end=null,grace_ends_at=null,next_retry_at=null,cancel_at_period_end=false where business_id=b;
 elsif op='expire' and s.status='grace' then
   update salon.subscriptions set status='past_due',grace_ends_at=least(now(),grace_ends_at),next_retry_at=null where business_id=b;
 else
   if op in ('pro','plus') and s.status in ('trialing','active') and
      (s.plan_id<>op or s.status='trialing' or (s.cancel_at_period_end and s.current_period_end<=now())) then
      target:=op;
      reason:=case when s.current_period_end is null then 'initial' else 'change' end;
      if exists(select from salon.plans where code=target and max_members<(select count(*) from salon.members where business_id=b and is_active)) then return invalid; end if;
   elsif (op='renew' and s.status='active' and s.current_period_end is not null and not s.cancel_at_period_end)
      or (op='retry' and s.status in ('past_due','grace')) then
      target:=s.plan_id;
      reason:=op;
   else return invalid;
   end if;
   anchor_at:=now(); cycle_no:=1;
   if reason in ('renew','retry') and s.status<>'past_due' and salon.period_end(s.billing_anchor,s.billing_cycle+1)>now() then
      anchor_at:=s.billing_anchor; cycle_no:=s.billing_cycle+1;
   end if;
   insert into salon.subscription_charges(business_id,plan_id,amount_cop,kind,anchor_at,cycle_no)
    values (b,target,(select monthly_cop from salon.plans where code=target),reason,anchor_at,cycle_no) returning * into c;
 end if;
 update salon.subscriptions set billing_revision=billing_revision+1 where business_id=b;
 insert into salon.audit_log(business_id,actor_user_id,action,entity_id)
 values(b,salon.actor(),'subscription_'||op,coalesce(c.reference,b));
 if c.reference is null then return '{"result":"ok"}'; end if;
 return jsonb_build_object('result','pending','reference',c.reference,'transaction',c.transaction_id,'amount',c.amount_cop);
end $$;

create function salon.subscription_action(b uuid,op text,rev bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if current_setting('app.simulation',true) is distinct from 'on' or not salon.permitted(b,'{owner}') or op is null or op='tick'
 then return '{"result":"denied"}'; end if;
 return salon.process_subscription(b,op,rev);
end $$;

-- La API anterior ya no puede activar planes de pago.
create or replace function salon.simulate_plan(b uuid,target text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if target is distinct from 'trial' then return false; end if;
 return salon.subscription_action(b,target,(select billing_revision from salon.subscriptions where business_id=b))->>'result'='ok';
end $$;

create function salon.due_subscriptions(scope uuid) returns setof uuid
language sql stable security definer set search_path='' as $$
 select s.business_id from salon.subscriptions s
 where (scope is null or scope=s.business_id) and
 ((s.status='active' and s.current_period_end<=now()) or
  (s.status='grace' and (s.grace_ends_at<=now() or s.next_retry_at<=now())))
 and not exists(select from salon.subscription_charges c where c.business_id=s.business_id and c.status='PENDING')
 order by s.current_period_end,s.business_id limit 25
$$;
create function salon.next_subscription(b uuid) returns jsonb language sql security definer set search_path='' as $$
 select salon.process_subscription(b,'tick',null)
$$;
create function salon.apply_subscription_event(ref uuid,txn text,cents bigint,currency text,outcome text) returns text
language plpgsql security definer set search_path='' as $$
declare
 b uuid; c salon.subscription_charges; s salon.subscriptions; until_at timestamptz;
begin
 select business_id into b from salon.subscription_charges where reference=ref;
 if b is null or currency is distinct from 'COP' or outcome is null or outcome not in ('PENDING','APPROVED','DECLINED','ERROR','VOIDED') then return 'invalid'; end if;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 select * into s from salon.subscriptions where business_id=b for update;
 select * into c from salon.subscription_charges where business_id=b and reference=ref for update;
 if not found or c.transaction_id is distinct from txn or c.amount_cop::bigint*100 is distinct from cents then return 'invalid'; end if;
 if c.status=outcome then return 'duplicate'; end if;
 if c.status<>'PENDING' then return 'ignored'; end if;
 update salon.subscription_charges set status=outcome,finished_at=now() where business_id=b and reference=ref;
 if outcome='APPROVED' then
    update salon.subscriptions set plan_id=c.plan_id,status='active',billing_anchor=c.anchor_at,billing_cycle=c.cycle_no,
      current_period_end=salon.period_end(c.anchor_at,c.cycle_no),cancel_at_period_end=false,
      next_retry_at=null,grace_ends_at=null where business_id=b;
 elsif c.kind in ('renew','retry') then
    until_at:=case when s.status='active' then now()+interval '72 hours' else coalesce(s.grace_ends_at,now()) end;
    update salon.subscriptions set status=case when until_at>now() then 'grace' else 'past_due' end,
      grace_ends_at=until_at,next_retry_at=case when now()+interval '24 hours'<until_at then now()+interval '24 hours' end where business_id=b;
 end if;
 update salon.subscriptions set billing_revision=billing_revision+1 where business_id=b;
 insert into salon.audit_log(business_id,action,entity_id) values(b,'subscription_'||lower(outcome),ref);
 return 'applied';
end $$;
revoke all on function salon.period_end,salon.process_subscription,salon.subscription_action,salon.next_subscription,salon.due_subscriptions,salon.apply_subscription_event from public;
grant execute on function salon.subscription_action to salonya_panel;
grant execute on function salon.next_subscription,salon.due_subscriptions,salon.apply_subscription_event to salonya_worker;