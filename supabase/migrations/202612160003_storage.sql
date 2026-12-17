-- Apply through Supabase migrations. Embedded demo uses the same authorization
-- gate and a local filesystem for attachments.
do $block$ begin
if to_regclass('storage.buckets') is not null then
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('cowork-proofs','cowork-proofs',false,5242880,array['application/pdf','image/png','image/jpeg']) on conflict do nothing;
end if;end $block$;
