alter table plans add check(price>=0 and kind in ('carnet','jour','mensuel','personnalisé','salle') and (kind<>'carnet' or days is not null and days>0) and (kind<>'salle' or hours is not null and hours>0));
alter table rooms add check(hourly_price>=0);
alter table subscriptions add check(ends>=starts);
alter table saas_plans add check(price>=0);
create unique index unique_provider_message on recipients(provider_id) where provider_id is not null;
