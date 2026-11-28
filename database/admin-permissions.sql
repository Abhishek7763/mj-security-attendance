alter table public.profiles add column username text unique;
alter table public.location_memberships add column can_attendance boolean not null default true,add column can_guards boolean not null default true,add column can_corrections boolean not null default true;
create function public.can_manage_site(s uuid,k text) returns boolean language sql stable security invoker set search_path='' as $$ select exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and (p.role in ('owner','super_admin') or (p.role='location_admin' and exists(select 1 from public.location_memberships m where m.user_id=p.id and m.location_id=s and m.active and case k when 'attendance' then m.can_attendance when 'guards' then m.can_guards when 'corrections' then m.can_corrections else false end)))) $$;
revoke execute on function public.can_manage_site(uuid,text) from public,anon;
grant execute on function public.can_manage_site(uuid,text) to authenticated;
create policy guard_permission_insert on public.guards as restrictive for insert to authenticated with check(public.can_manage_site(location_id,'guards'));
create policy guard_permission_update on public.guards as restrictive for update to authenticated using(public.can_manage_site(location_id,'guards')) with check(public.can_manage_site(location_id,'guards'));
create policy attendance_permission_insert on public.attendance as restrictive for insert to authenticated with check(public.can_manage_site(location_id,'attendance'));
create policy attendance_permission_update on public.attendance as restrictive for update to authenticated using(public.can_manage_site(location_id,'attendance')) with check(public.can_manage_site(location_id,'attendance'));
create policy correction_permission_insert on public.correction_requests as restrictive for insert to authenticated with check(public.can_manage_site(location_id,'corrections'));
create policy correction_permission_update on public.correction_requests as restrictive for update to authenticated using(public.can_manage_site(location_id,'corrections')) with check(public.can_manage_site(location_id,'corrections'));
create function public.assign_admin_sites(p_id uuid,p_sites uuid[],p_att boolean,p_guards boolean,p_corr boolean) returns void language plpgsql security invoker set search_path='' as $$ begin
if not exists(select 1 from public.profiles where id=p_id and role='location_admin') then raise exception 'Invalid admin'; end if;
if cardinality(p_sites)<1 or cardinality(p_sites)>100 or (select count(*) from public.locations l join public.companies c on c.id=l.company_id where l.id=any(p_sites) and l.active and c.active)<>cardinality(p_sites) then raise exception 'Invalid sites'; end if;
update public.location_memberships set active=false where user_id=p_id;
insert into public.location_memberships(user_id,location_id,active,can_attendance,can_guards,can_corrections) select p_id,s,true,p_att,p_guards,p_corr from unnest(p_sites) s on conflict(user_id,location_id) do update set active=true,can_attendance=excluded.can_attendance,can_guards=excluded.can_guards,can_corrections=excluded.can_corrections;
end $$;
revoke execute on function public.assign_admin_sites(uuid,uuid[],boolean,boolean,boolean) from public,anon,authenticated;
grant execute on function public.assign_admin_sites(uuid,uuid[],boolean,boolean,boolean) to service_role;