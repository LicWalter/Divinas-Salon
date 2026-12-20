alter table salon.customers alter column phone_e164 drop not null,add column anonymized_at timestamptz,
 add constraint anonymous_contact check ((phone_e164 is not null and anonymized_at is null) or
 (phone_e164 is null and anonymized_at is not null and full_name='Registro anónimo' and preferences is null));

create function salon.anonymize(b uuid,c uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not salon.permitted(b,'{owner}') then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(b::text,0));
 perform 1 from salon.customers where business_id=b and id=c and anonymized_at is null for update;
 if not found or exists(select from salon.appointments where business_id=b and customer_id=c and status='confirmed') then return false; end if;
 perform salon.stop_reminders(b,c);
 update salon.customer_consents set revoked_at=now() where business_id=b and customer_id=c and revoked_at is null;
 delete from salon.customer_profiles where business_id=b and customer_id=c;
 update salon.appointments set token_hash=gen_random_uuid()::text,revoked_at=now(),token_expires_at=now(),attendance_reply=null where business_id=b and customer_id=c;
 update salon.customers set phone_e164=null,preferences=null,full_name='Registro anónimo',anonymized_at=now() where business_id=b and id=c;
 insert into salon.audit_log(business_id,actor_user_id,action,entity_id) values(b,salon.actor(),'customer_anonymized',c);
 return true;
end $$;
revoke all on function salon.anonymize from public;
grant execute on function salon.anonymize to salonya_panel;
