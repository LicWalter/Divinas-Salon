-- Las ediciones deben pasar por la validación de versión de save_member.
revoke update(display_name,commission_default_bps) on salon.members from salonya_panel;
drop policy team_edit on salon.members;

-- Asociar el código mostrado a una invitación sin exponer su resumen.
create function salon.invite_member(target_role text, digest text) returns uuid
language plpgsql security definer set search_path='' as $$
begin
  if not salon.issue_code(target_role,digest) then return null; end if;
  return (select id from salon.access_codes
    where code_hash=digest and business_id=nullif(current_setting('app.business_id',true),'')::uuid);
end $$;
revoke all on function salon.invite_member from public,salonya_runtime,salonya_public;
grant execute on function salon.invite_member to salonya_panel;
