-- Minimal pre-handover schema used only in a new, disposable test database.
create schema auth;
create function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated,anon,service_role;
create table auth.users(id uuid primary key);
