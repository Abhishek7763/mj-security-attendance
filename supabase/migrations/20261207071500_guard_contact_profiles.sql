-- Additive: keep private contact/photo payloads off the attendance register.
begin;
create schema if not exists private;
create table public.guard_contact_profiles (
 employee_code text primary key check(employee_code ~ '^MJ-[0-9]{8,}$'),
 mobile text check(mobile is null or mobile ~ '^\+[1-9][0-9]{7,14}$'),
 email text check(email is null or (length(email)<=254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
 photo_webp text check(photo_webp is null or (length(photo_webp)<=54638 and photo_webp ~ '^data:image/webp;base64,[A-Za-z0-9+/]+={0,2}$')),
 share_contact boolean not null default false,
 share_photo boolean not null default false,
 revision uuid not null default gen_random_uuid()
);
-- The latest period determines authority, including after transfers; never use caller-filtered history.
create function private.mj_can_manage_guard_profile(p_code text) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and coalesce((
   select public.can_manage_site(g.location_id,'guards')
   from public.guards g where g.employee_code=p_code
   order by g.joined_on desc,g.id desc limit 1
 ),false)
$$;
revoke all on function private.mj_can_manage_guard_profile(text) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.mj_can_manage_guard_profile(text) to authenticated;
alter table public.guard_contact_profiles enable row level security;
revoke all on public.guard_contact_profiles from public,anon,authenticated;
grant select,insert,update on public.guard_contact_profiles to authenticated;
grant select on public.guard_contact_profiles to service_role;
create policy guard_contact_select on public.guard_contact_profiles for select to authenticated using(private.mj_can_manage_guard_profile(employee_code));
create policy guard_contact_insert on public.guard_contact_profiles for insert to authenticated with check(private.mj_can_manage_guard_profile(employee_code));
create policy guard_contact_update on public.guard_contact_profiles for update to authenticated using(private.mj_can_manage_guard_profile(employee_code)) with check(private.mj_can_manage_guard_profile(employee_code));
-- Disallow identity reassignment through the API, even if the admin manages both sites.
revoke update on public.guard_contact_profiles from authenticated;
grant update(mobile,email,photo_webp,share_contact,share_photo,revision) on public.guard_contact_profiles to authenticated;
-- Existing permanent guard deletion also removes the contact only when no duty period remains.
create function private.mj_delete_unused_guard_profile() returns trigger
language plpgsql security definer set search_path='' as $cleanup$
begin
 if not exists(select 1 from public.guards g where g.employee_code=old.employee_code) then
   delete from public.guard_contact_profiles p where p.employee_code=old.employee_code;
 end if;
 return old;
end;
$cleanup$;
revoke all on function private.mj_delete_unused_guard_profile() from public,anon,authenticated;
create trigger mj_guard_profile_cleanup after delete on public.guards
for each row execute function private.mj_delete_unused_guard_profile();
commit;
