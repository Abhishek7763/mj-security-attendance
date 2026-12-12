-- Applied to production via admin_archive_location_visibility.
alter table public.locations add column if not exists archived_with_admin boolean not null default false;
create or replace function private.mj_set_admin_archive(p_admin uuid,p_archive boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare changed integer:=0; revoked integer:=0; was_active boolean;
begin
 if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and p.role='super_admin') then raise exception 'Active Super Admin required' using errcode='42501'; end if;
 if p_archive is null or p_admin is null then raise exception 'Invalid archive request'; end if;
 perform pg_catalog.pg_advisory_xact_lock(78348990);
 select p.active into was_active from public.profiles p where p.id=p_admin and p.role='location_admin' for update;
 if not found then raise exception 'Admin not found'; end if;
 if p_archive then
  update public.profiles set active=false where id=p_admin;
  update public.locations l set active=false,archived_with_admin=true
   where l.active and exists(select 1 from public.location_memberships m where m.user_id=p_admin and m.location_id=l.id and m.active)
   and not exists(select 1 from public.location_memberships m join public.profiles p on p.id=m.user_id where m.location_id=l.id and m.active and p.active and p.role='location_admin');
  get diagnostics changed=row_count;
  revoked:=public.revoke_location_admin_sessions(p_admin);
 else
  update public.profiles set active=true where id=p_admin;
  update public.locations l set active=true,archived_with_admin=false
   where l.archived_with_admin and exists(select 1 from public.location_memberships m where m.user_id=p_admin and m.location_id=l.id and m.active)
   and exists(select 1 from public.companies c where c.id=l.company_id and c.active);
  get diagnostics changed=row_count;
 end if;
 return jsonb_build_object('ok',true,'archived',p_archive,'locations_changed',changed,'sessions_revoked',revoked);
end $$;
revoke all on function private.mj_set_admin_archive(uuid,boolean) from public,anon,authenticated;
grant execute on function private.mj_set_admin_archive(uuid,boolean) to authenticated;
create or replace function public.mj_set_admin_archive(p_admin uuid,p_archive boolean) returns jsonb language sql security invoker set search_path='' as $$ select private.mj_set_admin_archive(p_admin,p_archive) $$;
revoke all on function public.mj_set_admin_archive(uuid,boolean) from public,anon,authenticated;
grant execute on function public.mj_set_admin_archive(uuid,boolean) to authenticated;
