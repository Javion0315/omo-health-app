-- Apply to a dedicated Supabase project. No owner is automatically an administrator.
begin;
create table public.omo_admins(user_id uuid primary key references auth.users(id) on delete cascade);
create table public.omo_vaults(
 user_id uuid primary key references auth.users(id) on delete cascade,
 rev uuid not null, parts text[] not null, objects text[] not null,
 updated_at timestamptz not null default now()
);
create table public.omo_display(
 slot boolean primary key default true check(slot),
 rev uuid not null, parts text[] not null
);
alter table public.omo_admins enable row level security;
alter table public.omo_vaults enable row level security;
alter table public.omo_display enable row level security;
revoke all on public.omo_vaults,public.omo_admins,public.omo_display from public,anon,authenticated;
grant select on public.omo_vaults,public.omo_admins to authenticated;
grant select on public.omo_display to authenticated,anon;
create policy omo_identity on public.omo_admins for select to authenticated using(user_id=(select auth.uid()));
create policy omo_owner on public.omo_vaults for select to authenticated using(user_id=(select auth.uid()));
create policy omo_reader on public.omo_display for select using(true);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('omo-private','omo-private',false,5000000,array['application/octet-stream']),
 ('omo-showcase','omo-showcase',false,5000000,array['application/octet-stream']);

create policy omo_personal_insert on storage.objects for insert to authenticated with check(
 bucket_id='omo-private' and name ~ ('^'||auth.uid()::text||'/[a-f0-9-]{36}$'));
create policy omo_personal_read on storage.objects for select to authenticated using(
 bucket_id='omo-private' and split_part(name,'/',1)=auth.uid()::text);
create policy omo_personal_cleanup on storage.objects for delete to authenticated using(
 bucket_id='omo-private' and split_part(name,'/',1)=auth.uid()::text
 and not exists(select 1 from public.omo_vaults where name=any(objects)));
create policy omo_publish_insert on storage.objects for insert to authenticated with check(
 bucket_id='omo-showcase' and name ~ ('^'||auth.uid()::text||'/[a-f0-9-]{36}$')
 and exists(select 1 from public.omo_admins where user_id=auth.uid()));
create policy omo_public_read on storage.objects for select using(
 bucket_id='omo-showcase' and exists(select 1 from public.omo_display where name=any(parts)));
create policy omo_review on storage.objects for select to authenticated using(
 bucket_id='omo-showcase' and exists(select 1 from public.omo_admins where user_id=auth.uid()));
create policy omo_publish_cleanup on storage.objects for delete to authenticated using(
 bucket_id='omo-showcase' and exists(select 1 from public.omo_admins where user_id=auth.uid())
 and not exists(select 1 from public.omo_display where name=any(parts)));

-- Serialize per-account writes and reject stale snapshots. A journal edit can
-- atomically withdraw the previous display before committing the new revision.
create function public.omo_commit(expected uuid, next_rev uuid, manifest text[], blobs text[],
 display_expected uuid,display_next uuid,display_parts text[])
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); prior uuid; path text;
begin
 if actor is null then raise exception 'unauthorized'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,0));
 select rev into prior from public.omo_vaults where user_id=actor;
 if expected is distinct from prior then raise exception 'stale'; end if;
 if next_rev is not null then
   if next_rev=prior or manifest is null or blobs is null or cardinality(manifest) not between 1 and 32 or cardinality(blobs) not between 1 and 1100 or not (manifest <@ blobs) then raise exception 'invalid';end if;
   foreach path in array blobs loop
    if path is null or path !~ ('^'||actor::text||'/[a-f0-9-]{36}$') or not exists(select 1 from storage.objects where bucket_id='omo-private' and name=path) then raise exception 'missing';end if;
   end loop;
   insert into public.omo_vaults(user_id,rev,parts,objects) values(actor,next_rev,manifest,blobs)
   on conflict(user_id) do update set rev=excluded.rev,parts=excluded.parts,objects=excluded.objects,updated_at=now();
 end if;
 if display_next is not null then
   if not exists(select 1 from public.omo_admins where user_id=actor) then raise exception 'unauthorized';end if;
   perform pg_catalog.pg_advisory_xact_lock(31819800);
   if display_expected is distinct from (select rev from public.omo_display) then raise exception 'stale';end if;
   if display_parts is null or cardinality(display_parts)>45 or display_expected=display_next then raise exception 'invalid';end if;
   foreach path in array display_parts loop
    if path is null or path !~ ('^'||actor::text||'/[a-f0-9-]{36}$') or not exists(select 1 from storage.objects where bucket_id='omo-showcase' and name=path) then raise exception 'missing';end if;
   end loop;
   insert into public.omo_display(slot,rev,parts) values(true,display_next,display_parts)
   on conflict(slot) do update set rev=excluded.rev,parts=excluded.parts;
 end if;
end $$;
revoke all on function public.omo_commit(uuid,uuid,text[],text[],uuid,uuid,text[]) from public,anon;
grant execute on function public.omo_commit(uuid,uuid,text[],text[],uuid,uuid,text[]) to authenticated;
commit;
