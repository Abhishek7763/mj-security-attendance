create or replace function public.delete_guard_verified(p_guard uuid,p_location uuid,p_actor uuid,p_digest text,p_confirmation text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare impact jsonb;
begin
 -- Only the Edge service client may call this, after password reauthentication.
 if current_user not in ('service_role','postgres') then raise exception using errcode='42501',message='Verified server request required'; end if;
 -- Serialize against lock insertion, attendance updates and correction writes.
 lock table public.month_locks,public.guards,public.attendance,public.correction_requests in share row exclusive mode;
 perform 1 from public.profiles where id=p_actor and active and role='super_admin' for share;
 if not found then raise exception using errcode='42501',message='Active Super Admin required'; end if;
 impact:=private.guard_deletion_impact(p_guard,p_location);
 if impact is null or (impact->'guard'->>'left_on') is null or (impact->'guard'->>'left_on')::date>current_date then raise exception 'Ended guard required'; end if;
 if p_confirmation is distinct from ('DELETE '||(impact->'guard'->>'employee_code')) then raise exception 'Exact confirmation required'; end if;
 if jsonb_array_length(impact->'lockedMonths')>0 then raise exception 'Locked months protect this duty period'; end if;
 if p_digest is distinct from impact->>'digest' then raise exception using errcode='40001',message='Records changed. Review a fresh deletion preview'; end if;
 delete from public.correction_requests where guard_id=p_guard and location_id=p_location;
 delete from public.attendance where guard_id=p_guard and location_id=p_location;
 delete from public.guards where id=p_guard and location_id=p_location;
 insert into public.audit_logs(actor,operation,before_data,after_data,location_id)
 values(p_actor,'DELETE',(impact->'guard')||jsonb_build_object('entity','guard','deleted_attendance',impact->'attendance','deleted_corrections',impact->'corrections'),null,p_location);
 return jsonb_build_object('ok',true,'attendance',impact->'attendance','corrections',impact->'corrections');
end $$;
revoke all on function public.delete_guard_verified(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.delete_guard_verified(uuid,uuid,uuid,text,text) to service_role;
