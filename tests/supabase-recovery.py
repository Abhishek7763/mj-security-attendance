"""Round-trip an encrypted synthetic Supabase backup across two fresh CLI stacks."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlsplit, unquote
from urllib.request import Request, urlopen

import psycopg
from psycopg import sql

ROOT = Path(__file__).resolve().parents[1]


def run(*args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def default_grants(db):
    # Both stacks must supply identical default privileges before reusing managed defaults.
    return db.execute("""select pg_get_userbyid(d.defaclrole), n.nspname, d.defaclobjtype,
        d.defaclacl::text from pg_default_acl d join pg_namespace n on n.oid=d.defaclnamespace
        where n.nspname in ('public','private') order by 1,2,3""").fetchall()


def client_grants(db):
    # Get PostgreSQL-quoted object identities and direct grants, including implicit PUBLIC grants.
    return db.execute("""with objects as (
        select format('%s %I.%I',case when c.relkind='S' then 'SEQUENCE' else 'TABLE' end,
            n.nspname,c.relname) as obj, coalesce(c.relacl,acldefault(
            case when c.relkind='S' then 's'::"char" else 'r'::"char" end,c.relowner)) as acl
        from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where c.relkind in ('r','p','v','m','S') and n.nspname in ('public','private')
        union all
        select format('FUNCTION %I.%I(%s)',n.nspname,p.proname,pg_get_function_identity_arguments(p.oid)),
            coalesce(p.proacl,acldefault('f',p.proowner))
        from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where p.prokind='f' and n.nspname in ('public','private'))
        select o.obj, g.role_name, a.privilege_type, a.is_grantable from objects o cross join
        (select 0::oid as id, 'PUBLIC' as role_name union all select oid,rolname::text from pg_roles
         where rolname in ('anon','authenticated','service_role')) g
        left join lateral aclexplode(o.acl) a on a.grantee=g.id
        order by 1,2,3,4""").fetchall()


def inventory(db):
    tables = db.execute("""select schemaname,tablename from pg_tables where schemaname='public'
        or (schemaname='auth' and tablename in ('users','identities')) order by 1,2""").fetchall()
    result = {}
    for schema, name in tables:
        q = sql.SQL("select count(*) from {}.{}").format(sql.Identifier(schema),sql.Identifier(name))
        result[schema+'.'+name] = db.execute(q).fetchone()[0]
    result['client_grants'] = client_grants(db)
    result['default_grants'] = default_grants(db)
    result['auth_user_ids'] = [str(row[0]) for row in db.execute('select id from auth.users order by id')]
    result['attendance_marks'] = db.execute('select day_status,night_status from attendance order by guard_id,duty_date').fetchall()
    return json.loads(json.dumps(result))


def backup(work, db, env):
    config = work/'configuration'
    vault = work/'vault'
    config.mkdir()
    vault.mkdir()
    source_id = db.execute('select system_identifier from pg_control_system()').fetchone()[0]
    (config/'inventory.json').write_text(json.dumps({'instance':source_id,'tables':inventory(db)}))
    key = work/'recovery-key'
    run('age-keygen','-o',key,capture_output=True)
    recipient = run('age-keygen','-y',key,capture_output=True,text=True).stdout.strip()
    remote = work/'rclone.conf'
    remote.write_text(f'[training]\ntype = alias\nremote = {vault}\n')
    # Use the cluster's exact client binaries. Stream stdout to age on the runner.
    wrappers = work/'clients'
    wrappers.mkdir()
    for tool in ['pg_dump','pg_dumpall']:
        file = wrappers/tool
        file.write_text('#!/bin/sh\nexec docker exec -i -e PGUSER -e PGDATABASE -e PGPASSWORD -e PGHOST=127.0.0.1 -e PGPORT=5432 "$MJ_DB_CONTAINER" '+tool+' "$@"\n')
        file.chmod(0o700)
    run('bash',ROOT/'ops/backup/backup.sh',env={**env,'PATH':str(wrappers)+':'+env['PATH'],
        'MJ_RECOVERY_CONFIG':str(config),'MJ_BACKUP_REMOTE':'training:sets','RCLONE_CONFIG':str(remote),'MJ_AGE_RECIPIENT':recipient})
    print('Created encrypted set from real local Supabase Auth and application tables.')


def restore(work, db, settings, env):
    marker, = (work/'vault'/'sets').glob('*/COMPLETE')
    folder = marker.parent
    run('sha256sum','--check','SHA256SUMS',cwd=folder)
    def decrypt(name):
        return run('age','-d','-i',work/'recovery-key',folder/name,capture_output=True).stdout
    archived_config = decrypt('configuration.tgz.age')
    proof = json.loads(run('tar','-xzO','./inventory.json',input=archived_config,capture_output=True).stdout)
    target_id = db.execute('select system_identifier from pg_control_system()').fetchone()[0]
    assert proof['instance'] != target_id, 'Recovery requires a separately initialized instance'
    assert db.execute("select to_regclass('public.attendance'),count(*) from auth.users").fetchone() == (None,0)
    dump = work/'synthetic.dump'
    with dump.open('wb') as output:
        run('age','-d','-i',work/'recovery-key',folder/'database.dump.age',stdout=output)
    # The new Supabase stack supplies supported managed Auth schemas and roles.
    # Restore sign-in identities then the application's full schema, data and ACLs.
    client = ['docker','exec','-i','-e','PGUSER','-e','PGDATABASE','-e','PGPASSWORD',
              '-e','PGHOST=127.0.0.1','-e','PGPORT=5432',env['MJ_DB_CONTAINER']]
    # Managed Auth already has its foreign keys. The archive TOC may put identities first.
    # Generate the ordered restore, then submit every phase as a single transaction.
    assert json.loads(json.dumps(default_grants(db))) == proof['tables']['default_grants']
    # Keep the managed defaults supplied by the matching target. Restore all object ACLs.
    with dump.open('rb') as stream:
        toc = run(*client,'pg_restore','--list',stdin=stream,capture_output=True).stdout.splitlines(True)
    selected = b''.join(line for line in toc if b' DEFAULT ACL ' not in line)
    container = env['MJ_DB_CONTAINER']
    archive = run(*client,'mktemp',capture_output=True,text=True).stdout.strip()
    try:
        run('docker','cp',str(dump),container+':'+archive)
        with tempfile.TemporaryFile(dir=work) as script:
            script.write(b'CREATE SCHEMA private;\n')
            script.flush()
            for table in ['users','identities']:
                run(*client,'pg_restore','--file=-','--data-only','--schema=auth','--table='+table,
                    archive,stdout=script,env=env)
            run(*client,'pg_restore','--file=-','--use-list=/dev/stdin','--schema=public',
                '--schema=private',archive,input=selected,stdout=script,env=env)
            # The target can grant anon EXECUTE as each function is created. pg_restore's
            # ACL deltas assume PostgreSQL defaults. Reconcile the four API principals
            # to the source snapshot before committing, then compare the whole matrix.
            reset = set()
            for obj, role, privilege, grantable in proof['tables']['client_grants']:
                if (obj, role) not in reset:
                    script.write(f'REVOKE ALL ON {obj} FROM {role};\n'.encode())
                    reset.add((obj, role))
                if privilege:
                    option = ' WITH GRANT OPTION' if grantable else ''
                    script.write(f'GRANT {privilege} ON {obj} TO {role}{option};\n'.encode())
            script.seek(0)
            run(*client,'psql','-X','--quiet','--single-transaction','--set','ON_ERROR_STOP=1',
                '--dbname',env['PGDATABASE'],'--file=-',stdin=script,env=env)
    finally:
        run(*client,'rm','--',archive)
    assert proof['tables'] == inventory(db)
    assert db.execute("select has_function_privilege('anon','save_attendance_changes(uuid,jsonb)','execute')").fetchone() == (False,)
    db.execute("notify pgrst, 'reload schema'")
    password = (work/'test-password').read_text()
    for username, expected_sites in [('qa_first',2),('qa_second',1)]:
        headers = {'apikey':settings['ANON_KEY'],'Content-Type':'application/json'}
        request = Request(settings['API_URL']+'/auth/v1/token?grant_type=password',headers=headers,
            data=json.dumps({'email':username+'@mj-security.invalid','password':password}).encode())
        with urlopen(request,timeout=20) as response:
            session=json.load(response)
        assert session['user']['id'] in proof['tables']['auth_user_ids']
        headers['Authorization']='Bearer '+session['access_token']
        request = Request(settings['API_URL']+'/rest/v1/locations?select=id',headers=headers)
        for attempt in range(10):
            try:
                with urlopen(request,timeout=15) as response: sites=json.load(response)
                break
            except OSError:
                if attempt==9: raise
                time.sleep(1)
        assert len(sites)==expected_sites
    print('Recovered encrypted backup in a separate Supabase stack. Both restored accounts signed in and retained their location permissions.')


def main():
    stage = sys.argv[1]
    settings = json.loads(Path(os.environ['MJ_LOCAL_STATUS']).read_text())
    pg = urlsplit(settings['DB_URL'])
    if pg.hostname != '127.0.0.1' or urlsplit(settings['API_URL']).hostname != '127.0.0.1':
        raise RuntimeError('Synthetic loopback stacks required')
    container, = run('docker','ps','--filter','publish='+str(pg.port),'--format','{{.ID}}',capture_output=True,text=True).stdout.splitlines()
    env = {**os.environ,'PGUSER':unquote(pg.username),'PGDATABASE':pg.path.lstrip('/'),'PGPASSWORD':unquote(pg.password or ''),'MJ_DB_CONTAINER':container}
    work = Path(os.environ['MJ_REHEARSAL_DIR'])
    with psycopg.connect(settings['DB_URL'],autocommit=True) as db:
        if stage=='backup': backup(work,db,env)
        elif stage=='restore': restore(work,db,settings,env)
        else: raise ValueError('Expected backup or restore')
if __name__=='__main__':
    main()
