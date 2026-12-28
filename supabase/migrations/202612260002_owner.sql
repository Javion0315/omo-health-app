begin;
create schema if not exists omo_internal;
revoke all on schema omo_internal from public, anon, authenticated;
create table omo_internal.owner_invite (
 slot boolean primary key default true check(slot),
 address text unique not null,
 claimed_by uuid unique
);
revoke all on omo_internal.owner_invite from public,anon,authenticated;
alter table omo_internal.owner_invite enable row level security;
create function omo_internal.accept_owner()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.email_confirmed_at is not null and new.email is not null then
  update omo_internal.owner_invite set claimed_by=new.id where address=lower(new.email) and claimed_by is null;
  if found then
    insert into public.omo_admins(user_id) values(new.id) on conflict do nothing;
  end if;
 end if;
 return new;
end $$;
revoke all on function omo_internal.accept_owner() from public,anon,authenticated;
create trigger omo_owner_after_verify after insert or update of email_confirmed_at,email on auth.users for each row execute function omo_internal.accept_owner();
commit;
