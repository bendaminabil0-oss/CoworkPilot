begin;

create function public.cowork_admin_plans()
returns table (cycle text, name text, price numeric, trial_days int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from pilot_private.admins where user_id = auth.uid()) then
    raise exception 'Accès administration refusé' using errcode = '42501';
  end if;
  return query
    select p.limits->>'billing_cycle', p.name, p.price, (p.limits->>'trial_days')::int
    from public.saas_plans p
    where p.published and p.limits->>'billing_cycle' in ('trial','monthly','annual')
    order by p.price;
end;
$$;

drop function public.cowork_admin_requests(text);
create function public.cowork_admin_requests(status_filter text default 'pending')
returns table (
  id uuid, name text, status text, requested_at timestamptz,
  applicant text, email text, decided_at timestamptz, city text, phone text,
  plan_name text, ends text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from pilot_private.admins where user_id = auth.uid()) then
    raise exception 'Accès administration refusé' using errcode = '42501';
  end if;
  return query
    select w.id, w.name, w.approval_state, w.approval_requested_at,
           i.display_name, u.email::text, w.approval_decided_at, c.city, c.phone,
           contract.name, contract.ends::text
    from public.spaces w
    left join public.identities i on i.id = w.approval_requested_by
    left join auth.users u on u.id = w.approval_requested_by
    left join pilot_private.trial_contacts c on c.workspace_id = w.id
    left join lateral (
      select p.name, s.ends from public.subscriptions s
      join public.saas_plans p on p.id = s.plan_id
      where s.workspace_id = w.id and w.approval_state = 'approved'
      order by s.starts desc, s.ends desc limit 1
    ) contract on true
    where w.approval_requested_at is not null
      and (status_filter = 'all' or w.approval_state = status_filter)
    order by w.approval_requested_at desc, w.id;
end;
$$;

drop function public.cowork_admin_decide(uuid, text);
create function public.cowork_admin_decide(p_workspace_id uuid, p_decision text, p_plan text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := auth.uid();
  current_state text;
  requester uuid;
  chosen public.saas_plans%rowtype;
  today date := (now() at time zone 'Africa/Casablanca')::date;
  last_day date;
  next_state text;
begin
  if not exists (select 1 from pilot_private.admins where user_id = actor_id) then
    raise exception 'Accès administration refusé' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approved','rejected') then
    raise exception 'Décision invalide' using errcode = '22023';
  end if;
  if p_decision = 'approved' and (p_plan is null or p_plan not in ('trial','monthly','annual')) then
    raise exception 'Formule invalide' using errcode = '22023';
  end if;
  select w.approval_state, w.approval_requested_by into current_state, requester
  from public.spaces w where w.id = p_workspace_id and w.approval_requested_at is not null
  for update;
  if not found then raise exception 'Demande introuvable'; end if;
  if current_state = 'approved' then
    if p_decision = 'approved' and exists (
      select 1 from public.subscriptions s join public.saas_plans p on p.id = s.plan_id
      where s.workspace_id = p_workspace_id and p.limits->>'billing_cycle' = p_plan
    ) then return; end if;
    raise exception 'Cette demande a déjà été approuvée';
  end if;
  if current_state = 'rejected' and p_decision = 'rejected' then return; end if;

  if p_decision = 'approved' then
    if exists (select 1 from pilot_private.trial_contacts where workspace_id = p_workspace_id)
       and not exists (select 1 from auth.users where id = requester and email_confirmed_at is not null) then
      raise exception 'Le compte doit être activé avant d’ouvrir le coworking';
    end if;
    select * into strict chosen from public.saas_plans
    where published and limits->>'billing_cycle' = p_plan for share;
    if p_plan = 'trial' then
      next_state := 'trial';
      last_day := today + (chosen.limits->>'trial_days')::int - 1;
    else
      next_state := 'active';
      -- Dates inclusives. Si le jour anniversaire n’existe pas, couvrir le dernier jour du mois.
      last_day := (today + case p_plan when 'monthly' then interval '1 month' else interval '1 year' end)::date;
      if extract(day from last_day) = extract(day from today) then last_day := last_day - 1; end if;
    end if;
    update public.subscriptions set plan_id = chosen.id, state = next_state,
      starts = today, ends = last_day
    where workspace_id = p_workspace_id and state = 'trial';
    if not found then raise exception 'Abonnement en attente introuvable'; end if;
  end if;
  update public.spaces set approval_state = p_decision, approval_decided_at = now(),
    state = coalesce(next_state, state) where id = p_workspace_id;
  insert into public.audit(workspace_id, actor, action, target, detail, happened)
    values (p_workspace_id, actor_id, 'adminApproval', p_workspace_id::text,
      jsonb_strip_nulls(jsonb_build_object('decision', p_decision,
        'plan', chosen.limits->>'billing_cycle', 'price', chosen.price, 'ends', last_day)), now());
end;
$$;

revoke all on function public.cowork_admin_plans() from public, anon, authenticated;
revoke all on function public.cowork_admin_requests(text) from public, anon, authenticated;
revoke all on function public.cowork_admin_decide(uuid,text,text) from public, anon, authenticated;
grant execute on function public.cowork_admin_plans() to authenticated;
grant execute on function public.cowork_admin_requests(text) to authenticated;
grant execute on function public.cowork_admin_decide(uuid,text,text) to authenticated;
notify pgrst, 'reload schema';
commit;
