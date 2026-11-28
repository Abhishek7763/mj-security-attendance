create or replace function private.log_attendance() returns trigger language plpgsql security definer set search_path='' as $$ begin insert into public.audit_logs(actor,operation,before_data,after_data,location_id) values(auth.uid(),TG_OP,case when TG_OP='INSERT' then null else to_jsonb(old) end,case when TG_OP='DELETE' then null else to_jsonb(new) end,case when TG_OP='DELETE' then old.location_id else new.location_id end); return null; end $$;
alter table public.audit_logs alter column location_id set not null;
revoke all on public.audit_logs from anon,authenticated;
grant select on public.audit_logs to authenticated;
revoke delete on public.guards,public.attendance,public.month_locks,public.companies,public.locations,public.location_memberships from authenticated;
