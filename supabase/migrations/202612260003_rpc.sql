begin;
alter function public.omo_commit(uuid,uuid,text[],text[],uuid,uuid,text[]) set schema omo_internal;
grant usage on schema omo_internal to authenticated;
create function public.omo_commit(expected uuid,next_rev uuid,manifest text[],blobs text[],display_expected uuid,display_next uuid,display_parts text[])
returns void language sql security invoker set search_path='' as $$
 select omo_internal.omo_commit(expected,next_rev,manifest,blobs,display_expected,display_next,display_parts);
$$;
revoke all on function public.omo_commit(uuid,uuid,text[],text[],uuid,uuid,text[]) from public,anon;
grant execute on function public.omo_commit(uuid,uuid,text[],text[],uuid,uuid,text[]) to authenticated;
commit;
