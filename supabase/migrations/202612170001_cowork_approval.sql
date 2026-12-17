begin;

alter table public.spaces
  add column approval_state text not null default 'approved'
    check (approval_state in ('pending','approved','rejected')),
  add column approval_requested_at timestamptz,
  add column approval_requested_by uuid references public.identities(id) on delete restrict,
  add column approval_decided_at timestamptz;

create function public.cowork_admin_requests(status_filter text default 'pending')
returns table (
  id uuid, name text, status text, requested_at timestamptz,
  applicant text, email text, decided_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from pilot_private.admins where user_id = auth.uid()) then
    raise exception 'Accès administration refusé' using errcode = '42501';
  end if;
  return query
    select w.id, w.name, w.approval_state, w.approval_requested_at,
           i.display_name, u.email::text, w.approval_decided_at
    from public.spaces w
    left join public.identities i on i.id = w.approval_requested_by
    left join auth.users u on u.id = w.approval_requested_by
    where w.approval_requested_at is not null
      and (status_filter = 'all' or w.approval_state = status_filter)
    order by w.approval_requested_at desc, w.id;
end;
$$;

create function public.cowork_admin_decide(p_workspace_id uuid, p_decision text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := auth.uid();
  current_state text;
  today date := (now() at time zone 'Africa/Casablanca')::date;
begin
  if not exists (select 1 from pilot_private.admins where user_id = actor_id) then
    raise exception 'Accès administration refusé' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approved','rejected') then
    raise exception 'Décision invalide' using errcode = '22023';
  end if;
  select w.approval_state into current_state
  from public.spaces w where w.id = p_workspace_id and w.approval_requested_at is not null
  for update;
  if not found then raise exception 'Demande introuvable'; end if;
  if current_state = p_decision then return; end if;
  if current_state <> 'pending' and not (current_state = 'rejected' and p_decision = 'approved') then
    raise exception 'Cette demande a déjà été approuvée';
  end if;
  update public.spaces set approval_state = p_decision, approval_decided_at = now()
  where id = p_workspace_id;
  if p_decision = 'approved' then
    update public.subscriptions s set starts = today, ends = today + (s.ends - s.starts)
    where s.workspace_id = p_workspace_id and s.state = 'trial';
  end if;
  insert into public.audit(workspace_id, actor, action, target, detail, happened)
    values (p_workspace_id, actor_id, 'adminApproval', p_workspace_id::text, jsonb_build_object('decision', p_decision), now());
end;
$$;

revoke all on function public.cowork_admin_requests(text) from public, anon, authenticated;
revoke all on function public.cowork_admin_decide(uuid,text) from public, anon, authenticated;
grant execute on function public.cowork_admin_requests(text) to authenticated;
grant execute on function public.cowork_admin_decide(uuid,text) to authenticated;

create or replace function public.pilot_proof_reader(folder text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff f
    join public.spaces w on w.id = f.workspace_id
    join public.subscriptions s on s.workspace_id = w.id
    where f.user_id = auth.uid() and f.role = 'manager' and w.id::text = folder
      and w.approval_state = 'approved' and w.state in ('trial','active')
      and s.state in ('trial','active')
      and (now() at time zone 'Africa/Casablanca')::date between s.starts and s.ends
  )
$$;

alter policy scoped_read on public.members using (
  exists (
    select 1 from public.staff s join public.spaces w on w.id = s.workspace_id
    where s.workspace_id = members.workspace_id and s.user_id = auth.uid()
      and w.approval_state = 'approved' and w.state in ('active','trial')
  )
);
alter policy scoped_read on public.expenses using (
  exists (
    select 1 from public.staff s join public.spaces w on w.id = s.workspace_id
    where s.workspace_id = expenses.workspace_id and s.user_id = auth.uid() and s.role = 'manager'
      and w.approval_state = 'approved' and w.state in ('active','trial')
  )
);
notify pgrst, 'reload schema';
commit;
