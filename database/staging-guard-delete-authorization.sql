create or replace function public.delete_ended_guard(p_guard uuid,p_location uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and active and role='super_admin') then raise exception using errcode='42501',message='Super Admin access required'; end if;
 delete from public.guards where id=p_guard and location_id=p_location and left_on is not null and left_on<=current_date;
 if not found then raise exception 'Only ended guards can be deleted'; end if;
exception when foreign_key_violation then raise exception 'Guard has attendance or correction history. Archive instead.';
end; $$;
revoke all on function public.delete_ended_guard(uuid,uuid) from public,anon;
grant execute on function public.delete_ended_guard(uuid,uuid) to authenticated;
