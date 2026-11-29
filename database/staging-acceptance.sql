-- Read-only acceptance gate. Run on staging after schema installation.
-- No application rows are read or modified.
do $$
declare
  t text;
  rel oid;
  secured boolean;
begin
  foreach t in array array['attendance','audit_logs','companies','correction_requests','guards','location_memberships','locations','month_locks','profiles','viewer_links'] loop
    select c.oid,c.relrowsecurity into rel,secured
      from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname=t and c.relkind='r';
    if rel is null or secured is distinct from true then
      raise exception 'Missing table or RLS disabled: %',t;
    end if;
    if has_table_privilege('anon',rel,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then
      raise exception 'Unexpected anonymous table privilege: %',t;
    end if;
    if exists(select 1 from pg_attribute a where a.attrelid=rel and a.attnum>0 and not a.attisdropped and has_column_privilege('anon',rel,a.attnum,'SELECT,INSERT,UPDATE,REFERENCES')) then
      raise exception 'Unexpected anonymous column privilege: %',t;
    end if;
  end loop;
  if not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='save_attendance_changes' and not p.prosecdef and has_function_privilege('authenticated',p.oid,'EXECUTE') and not has_function_privilege('anon',p.oid,'EXECUTE')) then
    raise exception 'Atomic attendance RPC missing or incorrectly granted';
  end if;
  foreach t in array array['attendance','month_locks'] loop
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      raise exception 'Realtime publication missing: %',t;
    end if;
  end loop;
  raise notice 'Catalog gate passed; hosted Auth and WebSocket tests still required.';
end $$;
