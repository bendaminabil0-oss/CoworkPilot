-- PostgreSQL / Supabase. Référence de conception. Auth et rôles Supabase requis.
begin;
create extension if not exists btree_gist;
create table spaces (
  creation_key uuid unique,
  id uuid not null default gen_random_uuid(),
  name text not null,
  logo text,
  state text not null,
  primary key (id),
  check(state in ('trial','active','expired','suspended'))
);
create table identities (
  id uuid not null default gen_random_uuid(),
  display_name text not null,
  primary key (id)
);
create table staff (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  role text not null,
  primary key (workspace_id,id),
  unique(workspace_id,user_id),
  check(role in ('manager','reception'))
);
create table settings (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  config jsonb not null,
  primary key (workspace_id,id),
  unique(workspace_id)
);
create table saas_plans (
  id uuid not null default gen_random_uuid(),
  name text not null,
  price numeric(14,2) not null,
  limits jsonb not null,
  primary key (id)
);
create table subscriptions (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  plan_id uuid not null,
  state text not null,
  starts date not null,
  ends date not null,
  primary key (workspace_id,id),
  check(state in ('trial','active','expired','suspended'))
);
create table saas_bills (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  subscription_id uuid not null,
  amount numeric(14,2) not null,
  due date not null,
  paid_at timestamptz,
  primary key (workspace_id,id)
);
create table audit (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  actor uuid,
  action text not null,
  target text not null,
  detail jsonb not null,
  happened timestamptz not null,
  primary key (workspace_id,id)
);
create table forms (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  slug text not null,
  fields jsonb not null,
  revoked timestamptz,
  primary key (workspace_id,id),
  unique(slug)
);
create table admissions (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  form_id uuid,
  first_name text not null,
  last_name text not null,
  phone text not null,
  email text,
  state text not null,
  member_id uuid,
  reason text,
  opt_in boolean not null,
  submitted_at timestamptz not null,
  primary key (workspace_id,id),
  check(state in ('pending','confirmed','refused','duplicate'))
);
create table members (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  first_name text not null,
  last_name text not null,
  phone text not null,
  email text,
  group_name text,
  opt_in boolean not null,
  state text not null,
  primary key (workspace_id,id),
  check(state in ('active','archived'))
);
create table cards (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  member_id uuid not null,
  digest text not null,
  secret_ref text not null,
  revoked timestamptz,
  primary key (workspace_id,id),
  unique(digest)
);
create table plans (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  label text not null,
  kind text not null,
  price numeric(14,2) not null,
  days integer,
  hours numeric(10,2),
  primary key (workspace_id,id)
);
create table passes (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  member_id uuid not null,
  plan_id uuid not null,
  line_id uuid not null,
  starts date not null,
  ends date not null,
  state text not null,
  granted_days integer,
  granted_hours numeric(10,2),
  primary key (workspace_id,id),
  check(ends >= starts),
  unique(workspace_id,line_id),
  unique(workspace_id,id,member_id),
  check(state in ('pending','enabled','revoked'))
);
create table daily_uses (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  pass_id uuid not null,
  member_id uuid not null,
  local_day date not null,
  primary key (workspace_id,id),
  unique(workspace_id,member_id,local_day)
);
create table visits (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  member_id uuid not null,
  pass_id uuid not null,
  entered timestamptz not null,
  exited timestamptz,
  primary key (workspace_id,id),
  check(exited >= entered)
);
create table rooms (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  label text not null,
  capacity integer not null,
  hourly_price numeric(14,2) not null,
  schedule jsonb not null,
  primary key (workspace_id,id),
  check(capacity > 0)
);
create table bookings (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  room_id uuid not null,
  member_id uuid,
  contact text not null,
  phone text not null,
  participants integer not null,
  starts timestamptz not null,
  ends timestamptz not null,
  state text not null,
  notes text,
  line_id uuid,
  primary key (workspace_id,id),
  check(ends > starts and participants > 0),
  exclude using gist (workspace_id with =, room_id with =, tstzrange(starts,ends,'[)') with &&) where (state in ('confirmed','completed')),
  check(state in ('draft','confirmed','cancelled','completed'))
);
create table hour_moves (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  booking_id uuid not null,
  pass_id uuid not null,
  delta numeric(10,2) not null,
  happened timestamptz not null,
  primary key (workspace_id,id)
);
create table sales (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  member_id uuid,
  customer text not null,
  sold_at timestamptz not null,
  primary key (workspace_id,id)
);
create table lines (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  sale_id uuid not null,
  label text not null,
  service text not null,
  qty integer not null,
  unit_price numeric(14,2) not null,
  primary key (workspace_id,id),
  check(qty > 0 and unit_price >= 0)
);
create table payments (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  sale_id uuid not null,
  amount numeric(14,2) not null,
  mode text not null,
  happened timestamptz not null,
  reverses uuid,
  primary key (workspace_id,id),
  check((amount > 0 and reverses is null) or (amount < 0 and reverses is not null))
);
create table credits (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  line_id uuid not null,
  amount numeric(14,2) not null,
  reason text not null,
  issued timestamptz not null,
  primary key (workspace_id,id),
  check(amount > 0)
);
create table invoices (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  sale_id uuid not null,
  payment_id uuid,
  kind text not null,
  number text not null,
  snapshot jsonb not null,
  object_key text not null,
  issued timestamptz not null,
  primary key (workspace_id,id),
  unique(workspace_id,number)
);
create table expenses (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  category text not null,
  amount numeric(14,2) not null,
  incurred date not null,
  paid_at timestamptz,
  method text,
  proof text,
  state text not null,
  primary key (workspace_id,id),
  check(amount > 0 and ((state='paid') = (paid_at is not null))),
  check(state in ('draft','due','paid','cancelled'))
);
create table announcements (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  body text not null,
  audience jsonb not null,
  mode text not null,
  state text not null,
  primary key (workspace_id,id)
);
create table recipients (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  announcement_id uuid not null,
  member_id uuid not null,
  state text not null,
  provider_id text,
  updated timestamptz not null,
  primary key (workspace_id,id),
  unique(workspace_id,announcement_id,member_id)
);
create table commands (
  workspace_id uuid not null references spaces(id) on delete restrict,
  id uuid not null default gen_random_uuid(),
  request_key text not null,
  operation text not null,
  actor uuid not null,
  payload_hash text not null,
  result jsonb not null,
  primary key (workspace_id,id),
  unique(workspace_id,request_key)
);
alter table staff add foreign key (user_id) references identities(id) on delete restrict;
alter table subscriptions add foreign key (plan_id) references saas_plans(id) on delete restrict;
alter table saas_bills add foreign key (workspace_id,subscription_id) references subscriptions(workspace_id,id) on delete restrict;
alter table audit add foreign key (actor) references identities(id) on delete restrict;
alter table admissions add foreign key (workspace_id,form_id) references forms(workspace_id,id) on delete restrict;
alter table admissions add foreign key (workspace_id,member_id) references members(workspace_id,id) on delete restrict;
alter table cards add foreign key (workspace_id,member_id) references members(workspace_id,id) on delete restrict;
alter table passes add foreign key (workspace_id,member_id) references members(workspace_id,id) on delete restrict;
alter table passes add foreign key (workspace_id,plan_id) references plans(workspace_id,id) on delete restrict;
alter table passes add foreign key (workspace_id,line_id) references lines(workspace_id,id) on delete restrict;
alter table daily_uses add foreign key (workspace_id,pass_id) references passes(workspace_id,id) on delete restrict;
alter table daily_uses add foreign key (workspace_id,member_id) references members(workspace_id,id) on delete restrict;
alter table visits add foreign key (workspace_id,member_id) references members(workspace_id,id) on delete restrict;
alter table visits add foreign key (workspace_id,pass_id) references passes(workspace_id,id) on delete restrict;
alter table bookings add foreign key (workspace_id,room_id) references rooms(workspace_id,id) on delete restrict;
alter table bookings add foreign key (workspace_id,member_id) references members(workspace_id,id) on delete restrict;
alter table bookings add foreign key (workspace_id,line_id) references lines(workspace_id,id) on delete restrict;
alter table hour_moves add foreign key (workspace_id,booking_id) references bookings(workspace_id,id) on delete restrict;
alter table hour_moves add foreign key (workspace_id,pass_id) references passes(workspace_id,id) on delete restrict;
alter table sales add foreign key (workspace_id,member_id) references members(workspace_id,id) on delete restrict;
alter table lines add foreign key (workspace_id,sale_id) references sales(workspace_id,id) on delete restrict;
alter table payments add foreign key (workspace_id,sale_id) references sales(workspace_id,id) on delete restrict;
alter table payments add foreign key (workspace_id,reverses) references payments(workspace_id,id) on delete restrict;
alter table credits add foreign key (workspace_id,line_id) references lines(workspace_id,id) on delete restrict;
alter table invoices add foreign key (workspace_id,sale_id) references sales(workspace_id,id) on delete restrict;
alter table invoices add foreign key (workspace_id,payment_id) references payments(workspace_id,id) on delete restrict;
alter table recipients add foreign key (workspace_id,announcement_id) references announcements(workspace_id,id) on delete restrict;
alter table recipients add foreign key (workspace_id,member_id) references members(workspace_id,id) on delete restrict;
alter table commands add foreign key (actor) references identities(id) on delete restrict;
alter table identities add foreign key(id) references auth.users(id) on delete restrict;
alter table daily_uses add foreign key(workspace_id,pass_id,member_id) references passes(workspace_id,id,member_id);
alter table visits add foreign key(workspace_id,pass_id,member_id) references passes(workspace_id,id,member_id);
create unique index open_visit on visits(workspace_id,member_id) where exited is null;
create unique index current_card on cards(workspace_id,member_id) where revoked is null;
create index member_phone on members(workspace_id,phone);
create unique index public_form on forms(workspace_id) where revoked is null;
create index payment_date on payments(workspace_id,happened);
alter table spaces enable row level security;
revoke all on spaces from anon, authenticated;
alter table identities enable row level security;
revoke all on identities from anon, authenticated;
alter table staff enable row level security;
revoke all on staff from anon, authenticated;
alter table settings enable row level security;
revoke all on settings from anon, authenticated;
alter table saas_plans enable row level security;
revoke all on saas_plans from anon, authenticated;
alter table subscriptions enable row level security;
revoke all on subscriptions from anon, authenticated;
alter table saas_bills enable row level security;
revoke all on saas_bills from anon, authenticated;
alter table audit enable row level security;
revoke all on audit from anon, authenticated;
alter table forms enable row level security;
revoke all on forms from anon, authenticated;
alter table admissions enable row level security;
revoke all on admissions from anon, authenticated;
alter table members enable row level security;
revoke all on members from anon, authenticated;
alter table cards enable row level security;
revoke all on cards from anon, authenticated;
alter table plans enable row level security;
revoke all on plans from anon, authenticated;
alter table passes enable row level security;
revoke all on passes from anon, authenticated;
alter table daily_uses enable row level security;
revoke all on daily_uses from anon, authenticated;
alter table visits enable row level security;
revoke all on visits from anon, authenticated;
alter table rooms enable row level security;
revoke all on rooms from anon, authenticated;
alter table bookings enable row level security;
revoke all on bookings from anon, authenticated;
alter table hour_moves enable row level security;
revoke all on hour_moves from anon, authenticated;
alter table sales enable row level security;
revoke all on sales from anon, authenticated;
alter table lines enable row level security;
revoke all on lines from anon, authenticated;
alter table payments enable row level security;
revoke all on payments from anon, authenticated;
alter table credits enable row level security;
revoke all on credits from anon, authenticated;
alter table invoices enable row level security;
revoke all on invoices from anon, authenticated;
alter table expenses enable row level security;
revoke all on expenses from anon, authenticated;
alter table announcements enable row level security;
revoke all on announcements from anon, authenticated;
alter table recipients enable row level security;
revoke all on recipients from anon, authenticated;
alter table commands enable row level security;
revoke all on commands from anon, authenticated;
create policy own_roles on staff for select to authenticated using (user_id=auth.uid());
grant select on staff, members, expenses to authenticated;
create policy scoped_read on members for select to authenticated using (exists(select 1 from staff s where s.workspace_id=members.workspace_id and s.user_id=auth.uid() and exists(select 1 from spaces w where w.id=s.workspace_id and w.state in ('active','trial'))));
create policy scoped_read on expenses for select to authenticated using (exists(select 1 from staff s where s.workspace_id=expenses.workspace_id and s.user_id=auth.uid() and s.role='manager' and exists(select 1 from spaces w where w.id=s.workspace_id and w.state in ('active','trial'))));
grant select on spaces to authenticated;
create policy my_spaces on spaces for select to authenticated using(exists(select 1 from staff s where s.workspace_id=spaces.id and s.user_id=auth.uid()));
-- Avant production : RPC transactionnelles, accès support temporaire, Storage privé, tests RLS et politiques complémentaires. Les écritures client sont fermées.
-- Demandes commerciales : dépôt serveur exclusivement, après validation et limitation de débit.
create table demo_requests (
  id uuid primary key default gen_random_uuid(),
  request_key uuid not null unique,
  contact_name text not null,
  email text not null,
  company text not null,
  purpose text not null check (purpose in ('demo','contact')),
  phone text,
  message text,
  state text not null default 'new' check (state in ('new','contacted','closed')),
  created_at timestamptz not null default now()
);
create index demo_queue on demo_requests(state,created_at);
alter table demo_requests enable row level security;
revoke all on demo_requests from anon, authenticated;
commit;