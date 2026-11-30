create or replace function public.rejoin_guard(p_guard uuid,p_location uuid,p_date date)
returns uuid language plpgsql security invoker set search_path='' as $$
declare g public.guards%rowtype; result uuid;
begin
if auth.uid() is null or not public.can_manage_site(p_location,'guards') then raise exception using errcode='42501',message='Guard management access required'; end if;
select * into strict g from public.guards where id=p_guard and location_id=p_location for update;
if g.left_on is null or g.left_on>current_date or g.archived_at is not null or p_date is null or p_date<=g.left_on then raise exception 'Restore archived guard first and choose a joining date after last duty'; end if;
if exists(select 1 from public.guards where employee_code=g.employee_code and id<>g.id and (left_on is null or left_on>=p_date)) then raise exception 'Employee already has an overlapping duty period'; end if;
insert into public.guards(name,rank,joined_on,location_id,employee_code) values(g.name,g.rank,p_date,p_location,g.employee_code) returning id into result;
return result;
end $$;
revoke all on function public.rejoin_guard(uuid,uuid,date) from public,anon;
grant execute on function public.rejoin_guard(uuid,uuid,date) to authenticated;