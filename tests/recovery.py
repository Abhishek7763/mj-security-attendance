"""Exercise encryption, remote checksum verification and restore on a disposable loopback cluster."""
import os
from pathlib import Path
import subprocess
import tempfile
from uuid import uuid4
from psycopg import sql
from postgres import ROOT, PORT, USER, connect, exercise

def command(args, **kwargs):
    return subprocess.run(args,check=True,**kwargs)

def snapshot(name):
    with connect(name) as c:
        names = c.execute("select schemaname,tablename from pg_tables where schemaname in ('auth','public') order by 1,2").fetchall()
        tables = {}
        for schema,table in names:
            query = sql.SQL("select to_jsonb(t)::text from {}.{} t order by 1").format(sql.Identifier(schema),sql.Identifier(table))
            tables[(schema,table)] = c.execute(query).fetchall()
        return tables

def run(source,target,work):
    exercise(source)
    original = snapshot(source)
    key = work/'identity'
    command(['age-keygen','-o',key],capture_output=True)
    recipient = command(['age-keygen','-y',key],capture_output=True,text=True).stdout.strip()
    config = work/'settings'
    config.mkdir()
    (config/'settings.txt').write_text('training settings only')
    vault = work/'vault'
    vault.mkdir()
    rclone = work/'rclone.conf'
    rclone.write_text(f'[training]\ntype = alias\nremote = {vault}\n')
    env = {**os.environ,'PGHOST':'127.0.0.1','PGPORT':str(PORT),'PGUSER':USER,'PGDATABASE':source,
           'MJ_BACKUP_REMOTE':'training:sets','RCLONE_CONFIG':str(rclone),'MJ_RECOVERY_CONFIG':str(config),'MJ_AGE_RECIPIENT':recipient}
    script = ['bash',str(ROOT/'ops/backup/backup.sh')]
    command(script,env=env)
    sets = list((vault/'sets').glob('*/COMPLETE'))
    assert len(sets) == 1
    backup = sets[0].parent
    files = [p.name for p in backup.iterdir()]
    assert sorted(files) == sorted(['COMPLETE','SHA256SUMS','database.dump.age','roles.sql.age','configuration.tgz.age'])
    command(['sha256sum','--check','SHA256SUMS'],cwd=backup)
    dump = work/'staging.dump'
    command(['age','--decrypt','-i',key,'-o',dump,backup/'database.dump.age'])
    command(['pg_restore','--single-transaction','--exit-on-error','--dbname',target,dump],env=env)
    assert snapshot(target) == original
    roles = command(['age','-d','-i',key,backup/'roles.sql.age'],capture_output=True).stdout
    assert b'authenticated' in roles
    archive = command(['age','-d','-i',key,backup/'configuration.tgz.age'],capture_output=True).stdout
    assert command(['tar','-xzO','./settings.txt'],input=archive,capture_output=True).stdout == b'training settings only'
    with connect(target) as c:
        assert c.execute("select bool_and(relrowsecurity) from pg_class where relname in ('guards','attendance','month_locks')").fetchone()==(True,)
        assert c.execute("select count(*) from pg_constraint where contype='f' and not convalidated").fetchone()==(0,)
        assert c.execute("select has_function_privilege('anon','save_attendance_changes(uuid,jsonb)','execute')").fetchone()==(False,)
    failed = subprocess.run(script,env={**env,'PGDATABASE':'invalid_'+uuid4().hex},capture_output=True)
    assert failed.returncode != 0 and list((vault/'sets').glob('*/COMPLETE')) == sets
    print('Encrypted recovery passed: checksums, roles, configuration, exact contents of all synthetic tables in a separate database, constraints, RLS, RPC grants and failure marker.')

def main():
    source,target = ['mj_restore_'+uuid4().hex for _ in range(2)]
    with connect('postgres') as root:
        for role in ['authenticated','anon','service_role']:
            if not root.execute('select 1 from pg_roles where rolname=%s',(role,)).fetchone():
                root.execute(sql.SQL('create role {}').format(sql.Identifier(role)))
        for name in [source,target]: root.execute(sql.SQL('create database {}').format(sql.Identifier(name)))
        try:
            with tempfile.TemporaryDirectory() as temp:
                run(source,target,Path(temp))
        finally:
            for name in [source,target]: root.execute(sql.SQL('drop database {}').format(sql.Identifier(name)))
if __name__ == '__main__':
    main()
