
-- Un botón registra intención de asistencia, nunca autoriza mover o cancelar.
alter table salon.appointments add column attendance_reply text check(attendance_reply in ('yes','change'));
create function salon.clear_answer() returns trigger language plpgsql set search_path='' as $$
begin
 new.attendance_reply:=null;
 return new;
end $$;
create trigger clear_reply before update of starts_at on salon.appointments for each row execute function salon.clear_answer();
create function salon.receive_answer(delivery uuid,phone text,answer text) returns boolean language plpgsql security definer set search_path='' as $$
declare b uuid;
begin
 if answer is null or answer not in ('yes','change') then return false;end if;
 select business_id into b from salon.reminders where delivery_id=delivery;
 if not found then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 update salon.appointments a set attendance_reply=answer from salon.reminders r,salon.customers c
 where a.business_id=b and c.business_id=b and c.id=a.customer_id and c.phone_e164=phone and r.business_id=b and r.appointment_id=a.id
 and r.delivery_id=delivery and r.channel='whatsapp' and r.status in ('simulated','sent')
 and a.reminders_enabled and a.status='confirmed' and a.starts_at>now() and a.attendance_reply is distinct from answer;
 return found;
end $$;
revoke all on function salon.clear_answer,salon.receive_answer from public;
grant execute on function salon.receive_answer to salonya_worker;