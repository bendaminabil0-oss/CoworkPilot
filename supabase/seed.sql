do $$
declare u uuid; w uuid; i integer; x text; pid uuid;
begin
for i in 1..4 loop
u:=('00000000-0000-4000-8000-00000000000'||i)::uuid;
insert into auth.users(id) values(u);
insert into identities values(u,(array['Gérant Atlas','Réception Atlas','Gérant Rabat','Super Admin'])[i]);
end loop;
insert into pilot_private.admins values('00000000-0000-4000-8000-000000000004');
for i in 1..2 loop
insert into spaces(name,state) values((array['Atlas Cowork Casablanca','Rabat Centre'])[i],'active') returning id into w;
insert into staff(workspace_id,user_id,role) values(w,('00000000-0000-4000-8000-00000000000'||(2*i-1))::uuid,'manager');
if i=1 then insert into staff(workspace_id,user_id,role) values(w,'00000000-0000-4000-8000-000000000002','reception'); end if;
insert into settings(workspace_id,config) values(w,'{"mode":"mixte"}');
insert into forms(workspace_id,slug,fields) values(w,gen_random_uuid()::text,'{}');
insert into subscriptions(workspace_id,plan_id,state,starts,ends) select w,id,'active',current_date,current_date+365 from saas_plans limit 1;
insert into plans(workspace_id,label,kind,price,days) values(w,'Carnet 10 jours','carnet',800,10),(w,'Journée','jour',100,null);
insert into rooms(workspace_id,label,capacity,hourly_price,schedule) values(w,'Salle Atlas',8,150,'{}');
end loop;end $$;
-- Local Supabase Auth credentials. The embedded runner has its own auth adapter.
do $seed$
declare r record;
begin
if exists(select 1 from information_schema.columns where table_schema='auth' and table_name='users' and column_name='encrypted_password') then
for r in select * from (values
('00000000-0000-4000-8000-000000000001'::uuid,'gerant@pilot.test'),
('00000000-0000-4000-8000-000000000002'::uuid,'reception@pilot.test'),
('00000000-0000-4000-8000-000000000003'::uuid,'rabat@pilot.test'),
('00000000-0000-4000-8000-000000000004'::uuid,'admin@pilot.test')) as a(id,email)
loop
update auth.users set instance_id='00000000-0000-0000-0000-000000000000',email=r.email,aud='authenticated',role='authenticated',encrypted_password=extensions.crypt('Atlas-Pilot-2026',extensions.gen_salt('bf')),email_confirmed_at=now(),confirmation_token='',recovery_token='',email_change='',email_change_token_new='',created_at=now(),updated_at=now(),raw_app_meta_data='{"provider":"email","providers":["email"]}',raw_user_meta_data='{}' where id=r.id;
insert into auth.identities(user_id,provider_id,identity_data,provider,created_at,updated_at) values(r.id,r.id::text,jsonb_build_object('sub',r.id,'email',r.email),'email',now(),now());
end loop;end if;end $seed$;
do $$
declare w uuid; s uuid;
begin
select id into w from spaces where name='Atlas Cowork Casablanca';
insert into sales(workspace_id,customer,sold_at) values(w,'Entreprise Atlas · exemple',now()) returning id into s;
insert into lines(workspace_id,sale_id,label,service,qty,unit_price) values(w,s,'Forfait entreprise','Bureaux',1,35000);
insert into payments(workspace_id,sale_id,amount,mode,happened) values(w,s,30000,'Virement',now());
insert into expenses(workspace_id,category,amount,incurred,paid_at,method,state) values(w,'Loyer',21000,current_date,now(),'Virement','paid');
end $$;
