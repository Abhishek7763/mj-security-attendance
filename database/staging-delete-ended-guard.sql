create or replace function public.delete_ended_guard(p_guard uuid,p_location uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.can_manage_site(p_location,'guards') then raise exception using errcode='42501',message='Guard management access required'; end if;
 delete from public.guards g where g.id=p_guard and g.location_id=p_location and g.left_on is not null and g.left_on<=current_date;
 if not found then raise exception 'Only ended guards can be deleted'; end if;
exception when foreign_key_violation then raise exception 'Guard has attendance or correction history. Keep the ended record for reports.';
end; $$;
revoke all on function public.delete_ended_guard(uuid,uuid) from public,anon;
grant execute on function public.delete_ended_guard(uuid,uuid) to authenticated;
