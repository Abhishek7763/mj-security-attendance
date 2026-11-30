create or replace function public.bulk_guard_archive(p_location uuid,p_guards uuid[],p_archive boolean[])
returns integer language plpgsql security invoker set search_path='' as $$
declare i integer; n integer;
begin
n:=coalesce(cardinality(p_guards),0);
if auth.uid() is null or not public.can_manage_site(p_location,'guards') then raise exception using errcode='42501',message='Guard management access required'; end if;
if n<1 or n>500 or cardinality(p_archive) is distinct from n or array_position(p_guards,null) is not null or array_position(p_archive,null) is not null or (select count(distinct x) from unnest(p_guards) x)<>n then raise exception 'Invalid selection'; end if;
for i in 1..n loop
perform public.set_guard_archive(p_guards[i],p_location,p_archive[i]);
end loop;
return n;
end $$;
revoke all on function public.bulk_guard_archive(uuid,uuid[],boolean[]) from public,anon;
grant execute on function public.bulk_guard_archive(uuid,uuid[],boolean[]) to authenticated;