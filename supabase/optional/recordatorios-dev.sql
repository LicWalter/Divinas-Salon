-- Solo para el futuro proyecto exclusivo de desarrollo. No aplicar con db:local.
-- Antes de ejecutar, probar el endpoint firmado de desarrollo y guardar en Vault
-- salonya_jobs_url (URL HTTPS completa) y salonya_jobs_key (secreto exclusivo).
-- El endpoint actual solo admite loopback. No dirigirlo a la demo.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;
create extension if not exists supabase_vault;
create extension if not exists pgcrypto with schema extensions;
create or replace function salon.enqueue_tick() returns bigint language plpgsql security definer set search_path='' as $$
declare endpoint text; secret text; payload jsonb:=jsonb_build_object('id',gen_random_uuid());
 stamp text:=floor(extract(epoch from clock_timestamp()))::bigint::text; signature text;
begin
 select decrypted_secret into strict endpoint from vault.decrypted_secrets where name='salonya_jobs_url';
 select decrypted_secret into strict secret from vault.decrypted_secrets where name='salonya_jobs_key';
 if endpoint !~ '^https://[^/]+/api/internal/recordatorios$' or length(secret)<32 then raise exception 'Configuración incompleta'; end if;
 signature:=encode(extensions.hmac(stamp||'.'||payload::text,secret,'sha256'),'hex');
 return net.http_post(url:=endpoint,body:=payload,headers:=jsonb_build_object('Content-Type','application/json','x-timestamp',stamp,'x-signature',signature),timeout_milliseconds:=30000);
end $$;
revoke all on function salon.enqueue_tick() from public,salonya_runtime,salonya_worker,salonya_panel,salonya_public;
select cron.schedule('salonya-avisos-dev','* * * * *','select salon.enqueue_tick()');
commit;
-- Para detener el programador de desarrollo:
-- select cron.unschedule('salonya-avisos-dev');
