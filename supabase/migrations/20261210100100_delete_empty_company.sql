-- Remove only an archived company with no dependent business records.
-- Called exclusively by manage-admins after fresh Super Admin password verification.
create or replace function public.mj_delete_empty_company(p_owner uuid,p_company uuid,p_name text)
returns void language plpgsql security invoker set search_path='' as $$
declare c public.companies%rowtype; ids uuid[];
begin
 if not exists(select 1 from public.profiles where id=p_owner and active and role='super_admin') then
   raise exception 'Active Super Admin required' using errcode='42501';
 end if;
 select * into c from public.companies where id=p_company for update;
 if not found or c.active or c.name is distinct from p_name then
   raise exception 'Company must be archived and name must match';
 end if;
 perform id from public.locations where company_id=p_company order by id for update;
 select coalesce(array_agg(id),'{}'::uuid[]) into ids from public.locations where company_id=p_company;
 if exists(select 1 from public.guards where location_id=any(ids))
 or exists(select 1 from public.attendance where location_id=any(ids))
 or exists(select 1 from public.month_locks where location_id=any(ids))
 or exists(select 1 from public.audit_logs where location_id=any(ids))
 or exists(select 1 from public.correction_requests where location_id=any(ids))
 or exists(select 1 from public.location_memberships where location_id=any(ids))
 or exists(select 1 from public.viewer_links where location_id=any(ids)) then
   raise exception 'Company contains records or assignments. Keep it archived.';
 end if;
 delete from public.locations where company_id=p_company;
 delete from public.companies where id=p_company;
end $$;
revoke execute on function public.mj_delete_empty_company(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.mj_delete_empty_company(uuid,uuid,text) to service_role;
