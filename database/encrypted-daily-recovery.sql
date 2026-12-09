create extension if not exists pg_cron;
create table if not exists private.mj_daily_recovery (snapshot_date date primary key,created_at timestamptz not null default now(),ciphertext bytea not null,sha256 text not null,raw_bytes integer not null check(raw_bytes>0));
revoke all on private.mj_daily_recovery from public,anon,authenticated,service_role;
alter table private.mj_daily_recovery enable row level security;
do $$begin if not exists(select 1 from vault.secrets where name='mj_daily_recovery_key_v1') then perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'mj_daily_recovery_key_v1','MJ local recovery encryption');end if;end$$;
CREATE OR REPLACE FUNCTION public.mj_full_business_snapshot()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
select public.business_snapshot() || jsonb_build_object('format','MJ-business-v2','guard_contact_profiles',(select coalesce(jsonb_agg(to_jsonb(g) order by employee_code),'[]') from public.guard_contact_profiles g))
$function$
;
CREATE OR REPLACE FUNCTION private.mj_capture_daily_recovery()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d date:=(now() at time zone 'Asia/Kolkata')::date; raw text; k text; enc bytea; digest text;
begin
perform pg_catalog.pg_advisory_xact_lock(91238124);
raw:=public.mj_full_business_snapshot()::text;
if octet_length(raw)>20000000 then raise exception 'Recovery snapshot exceeds 20 MB safety limit';end if;
select decrypted_secret into strict k from vault.decrypted_secrets where name='mj_daily_recovery_key_v1';
enc:=extensions.pgp_sym_encrypt(raw,k,'cipher-algo=aes256,compress-algo=1');
digest:=encode(extensions.digest(raw,'sha256'),'hex');
if extensions.pgp_sym_decrypt(enc,k)<>raw then raise exception 'Recovery encryption verification failed';end if;
insert into private.mj_daily_recovery(snapshot_date,ciphertext,sha256,raw_bytes) values(d,enc,digest,octet_length(raw)) on conflict(snapshot_date) do nothing;
delete from private.mj_daily_recovery where snapshot_date not in (select snapshot_date from private.mj_daily_recovery order by snapshot_date desc limit 7);
if (select coalesce(sum(octet_length(ciphertext)),0) from private.mj_daily_recovery)>25000000 then raise exception 'Recovery storage limit reached';end if;
return jsonb_build_object('date',d,'bytes',octet_length(raw),'verified',true);
end;$function$
;
CREATE OR REPLACE FUNCTION public.mj_recovery_list()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select coalesce(jsonb_agg(jsonb_build_object('date',snapshot_date,'created_at',created_at,'raw_bytes',raw_bytes,'sha256',sha256) order by snapshot_date desc),'[]') from private.mj_daily_recovery
$function$
;
CREATE OR REPLACE FUNCTION public.mj_recovery_download(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r private.mj_daily_recovery%rowtype; k text; raw text;
begin select * into strict r from private.mj_daily_recovery where snapshot_date=p_date;select decrypted_secret into strict k from vault.decrypted_secrets where name='mj_daily_recovery_key_v1';raw:=extensions.pgp_sym_decrypt(r.ciphertext,k);if encode(extensions.digest(raw,'sha256'),'hex')<>r.sha256 then raise exception 'Snapshot checksum mismatch';end if;return raw::jsonb;end;$function$
;
revoke all on function private.mj_capture_daily_recovery() from public,anon,authenticated,service_role;
revoke all on function public.mj_full_business_snapshot(),public.mj_recovery_list(),public.mj_recovery_download(date) from public,anon,authenticated;
grant execute on function public.mj_full_business_snapshot(),public.mj_recovery_list(),public.mj_recovery_download(date) to service_role;
select cron.schedule('mj-daily-recovery-v1','45 20 * * *','select private.mj_capture_daily_recovery()');