begin;

create table pilot_private.trial_contacts (
  workspace_id uuid primary key references public.spaces(id) on delete cascade,
  city text not null check (char_length(city) between 1 and 100),
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$')
);

update public.saas_plans
set limits = limits || '{"trial_days":7}'::jsonb
where name = 'Essai découverte' and price = 0;

drop function public.cowork_admin_requests(text);
create function public.cowork_admin_requests(status_filter text default 'pending')
returns table (
  id uuid, name text, status text, requested_at timestamptz,
  applicant text, email text, decided_at timestamptz, city text, phone text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from pilot_private.admins where user_id = auth.uid()) then
    raise exception 'Accès administration refusé' using errcode = '42501';
  end if;
  return query
    select w.id, w.name, w.approval_state, w.approval_requested_at,
           i.display_name, u.email::text, w.approval_decided_at, c.city, c.phone
    from public.spaces w
    left join public.identities i on i.id = w.approval_requested_by
    left join auth.users u on u.id = w.approval_requested_by
    left join pilot_private.trial_contacts c on c.workspace_id = w.id
    where w.approval_requested_at is not null
      and (status_filter = 'all' or w.approval_state = status_filter)
    order by w.approval_requested_at desc, w.id;
end;
$$;

create function public.cowork_admin_activation_target(p_workspace_id uuid)
returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  target_user uuid;
begin
  if not exists (select 1 from pilot_private.admins where user_id = auth.uid()) then
    raise exception 'Accès administration refusé' using errcode = '42501';
  end if;
  select u.id into target_user
  from pilot_private.trial_contacts c
  join public.spaces w on w.id = c.workspace_id
  join auth.users u on u.id = w.approval_requested_by
  where w.id = p_workspace_id and u.email_confirmed_at is null;
  return target_user;
end;
$$;

create or replace function public.cowork_admin_decide(p_workspace_id uuid, p_decision text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := auth.uid();
  current_state text;
  requester uuid;
  today date := (now() at time zone 'Africa/Casablanca')::date;
begin
  if not exists (select 1 from pilot_private.admins where user_id = actor_id) then
    raise exception 'Accès administration refusé' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approved','rejected') then
    raise exception 'Décision invalide' using errcode = '22023';
  end if;
  select w.approval_state, w.approval_requested_by into current_state, requester
  from public.spaces w where w.id = p_workspace_id and w.approval_requested_at is not null
  for update;
  if not found then raise exception 'Demande introuvable'; end if;
  if current_state = p_decision then return; end if;
  if current_state = 'approved' then raise exception 'Cette demande a déjà été approuvée'; end if;

  if p_decision = 'approved' then
    if exists (select 1 from pilot_private.trial_contacts where workspace_id = p_workspace_id)
       and not exists (select 1 from auth.users where id = requester and email_confirmed_at is not null) then
      raise exception 'Le compte doit être activé avant d’ouvrir le coworking';
    end if;
    update public.subscriptions s set starts = today, ends = today + 6
    where s.workspace_id = p_workspace_id and s.state = 'trial';
  end if;
  update public.spaces set approval_state = p_decision, approval_decided_at = now()
  where id = p_workspace_id;
  insert into public.audit(workspace_id, actor, action, target, detail, happened)
    values (p_workspace_id, actor_id, 'adminApproval', p_workspace_id::text, jsonb_build_object('decision', p_decision), now());
end;
$$;

revoke all on function public.cowork_admin_requests(text) from public, anon, authenticated;
revoke all on function public.cowork_admin_activation_target(uuid) from public, anon, authenticated;
grant execute on function public.cowork_admin_requests(text) to authenticated;
grant execute on function public.cowork_admin_activation_target(uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
