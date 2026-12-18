begin;
do $migration$
begin
  -- Local demo databases have no Supabase Auth or dedicated server role.
  if not exists (select from pg_roles where rolname = 'cowork_pilot_app') then
    return;
  end if;
  create or replace function pilot_private.trial_identity(mail text)
  returns table(id uuid, request_key text)
  language sql stable security definer set search_path = '' as $$
    select u.id, u.raw_app_meta_data->>'cowork_trial_request'
    from auth.users u where lower(u.email) = lower(mail)
  $$;
  revoke all on function pilot_private.trial_identity(text) from public, anon, authenticated;
  grant execute on function pilot_private.trial_identity(text) to cowork_pilot_app;
  grant insert, select(workspace_id) on pilot_private.trial_contacts to cowork_pilot_app;
end
$migration$;
commit;
