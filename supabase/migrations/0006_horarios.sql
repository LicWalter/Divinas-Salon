create function salon.schedule(b uuid,person uuid,d int,opens time,closes time) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not salon.permitted(b,'{owner}') or d not between 0 and 6 or opens>=closes then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 if not exists(select from salon.members where business_id=b and id=person and role='stylist' and is_active) then return false; end if;
 if exists(select from salon.appointment_items where business_id=b and member_id=person and blocks_time and lower(during)>now() and extract(dow from lower(during) at time zone 'America/Bogota')=d and ((lower(during) at time zone 'America/Bogota')::time<opens or (upper(during) at time zone 'America/Bogota')::time>closes)) then return false; end if;
 delete from salon.working_hours where business_id=b and member_id=person and weekday=d;
 insert into salon.working_hours values (b,person,d,opens,closes);
 return true;
end $$;
create function salon.block_time(b uuid,person uuid,starts timestamptz,ends timestamptz) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not salon.permitted(b,'{owner}') or starts>=ends then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 if exists(select from salon.appointment_items where business_id=b and member_id=person and during && tstzrange(starts,ends) and blocks_time) then return false; end if;
 insert into salon.time_off(business_id,member_id,during) values(b,person,tstzrange(starts,ends));
 return true;
end $$;
grant execute on function salon.schedule, salon.block_time to salonya_panel;
grant delete on salon.time_off to salonya_panel;
create policy remove_block on salon.time_off for delete to salonya_panel using(salon.permitted(business_id,'{owner}'));
create function salon.claim_reminders(batch_size int) returns setof salon.reminders language sql set search_path='' as $$
 with ready as (select r.business_id,r.appointment_id,r.kind,r.channel from salon.reminders r join salon.appointments a on a.id=r.appointment_id and a.business_id=r.business_id
 where a.status='confirmed' and a.starts_at>now() and r.scheduled_for<=now() and r.attempts<5 and (r.status='pending' or (r.status='sending' and r.locked_until<now()) or (r.status='failed' and r.next_attempt_at<=now()))
 order by r.scheduled_for limit greatest(0,least(batch_size,100)) for update of r skip locked)
 update salon.reminders r set status='sending', attempts=attempts+1,locked_until=now()+interval '5 minutes' from ready q
 where (r.business_id,r.appointment_id,r.kind,r.channel)=(q.business_id,q.appointment_id,q.kind,q.channel) returning r.*
$$;
-- El trabajador de mensajería no se habilita durante la demo.
