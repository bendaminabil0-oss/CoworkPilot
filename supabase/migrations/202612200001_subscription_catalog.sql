begin;

-- Le prix est celui de la période facturée, y compris pour l'offre annuelle.
update public.saas_plans
set limits = limits || '{"billing_cycle":"trial","trial_days":7}'::jsonb
where id = (
  select id from public.saas_plans
  where name = 'Essai découverte' and price = 0 and limits ? 'trial_days'
  order by id limit 1
);

insert into public.saas_plans(name, price, limits, published) values
  ('Mensuel', 249, '{"billing_cycle":"monthly"}', true),
  ('Annuel', 2400, '{"billing_cycle":"annual"}', true);

create unique index saas_plan_cycle on public.saas_plans ((limits->>'billing_cycle'))
  where limits ? 'billing_cycle';

commit;
