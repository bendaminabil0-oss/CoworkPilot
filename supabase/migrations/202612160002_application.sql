create schema if not exists pilot_private;
revoke all on schema pilot_private from public,anon,authenticated;
create table pilot_private.admins(user_id uuid primary key references identities);
create table pilot_private.invitations(token uuid primary key default gen_random_uuid(), workspace_id uuid not null references spaces,email text not null,role text not null check(role in ('manager','reception')), expires timestamptz not null default now()+interval '7 days');
create table pilot_private.passwords(user_id uuid primary key references identities,email text unique not null,hash text not null);
create table pilot_private.sessions(token text primary key,user_id uuid references identities,expires timestamptz not null);
alter table saas_plans add column published boolean not null default false;
-- Le serveur contrôle les permissions par opération. Aucun accès direct aux données métier.
revoke select on spaces,staff,members,expenses from authenticated;
insert into saas_plans(name,price,limits,published) values ('Essai découverte',0,'{"trial_days":14}',true);
