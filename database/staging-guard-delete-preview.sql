create or replace function public.guard_delete_preview(p_guard uuid,p_location uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
if not exists(select 1 from public.profiles where id=auth.uid() and active and role='super_admin') then raise exception using errcode='42501',message='Super Admin required'; end if;
if not exists(select 1 from public.guards where id=p_guard and location_id=p_location and left_on<=current_date) then raise exception 'Ended guard required'; end if;
return jsonb_build_object('attendance',(select count(*) from public.attendance where guard_id=p_guard and location_id=p_location),'corrections',(select count(*) from public.correction_requests where guard_id=p_guard and location_id=p_location));
end $$;
revoke all on function public.guard_delete_preview(uuid,uuid) from public,anon;
grant execute on function public.guard_delete_preview(uuid,uuid) to authenticated;