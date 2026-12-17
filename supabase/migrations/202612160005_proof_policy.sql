-- Explicit Storage scope for authenticated downloads. Server uploads validate MIME/size.
create function public.pilot_proof_reader(folder text) returns boolean
language sql stable security definer set search_path='' as $$
select exists(select 1 from public.staff f join public.spaces w on w.id=f.workspace_id
 join public.subscriptions s on s.workspace_id=w.id
 where f.user_id=auth.uid() and f.role='manager' and w.id::text=folder
 and w.state in ('trial','active') and s.state in ('trial','active')
 and (now() at time zone 'Africa/Casablanca')::date between s.starts and s.ends)
$$;
revoke all on function public.pilot_proof_reader(text) from public;
grant execute on function public.pilot_proof_reader(text) to authenticated;
do $$ begin
 if to_regclass('storage.objects') is not null then
 execute $policy$create policy pilot_proof_download on storage.objects for select to authenticated
 using(bucket_id='cowork-proofs' and public.pilot_proof_reader(split_part(name,'/',1)))$policy$;
 end if;
end $$;
