alter table public.guards add column if not exists archived_at timestamptz;
create or replace function public.set_guard_archive(p_guard uuid,p_location uuid,p_archive boolean)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null or not public.can_manage_site(p_location,'guards') then raise exception using errcode='42501',message='Guard management access required'; end if;
 update public.guards set archived_at=case when p_archive then now() else null end where id=p_guard and location_id=p_location and left_on is not null and left_on<=current_date;
 if not found then raise exception 'Only ended guards can be archived or restored'; end if;
end; $$;
revoke all on function public.set_guard_archive(uuid,uuid,boolean) from public,anon;
grant execute on function public.set_guard_archive(uuid,uuid,boolean) to authenticated;
