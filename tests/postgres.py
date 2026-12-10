"""Synthetic integration test on a disposable loopback PostgreSQL cluster (see workflow)."""
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path
from threading import Barrier
from uuid import uuid4
import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
PORT = int(os.getenv("MJ_TEST_PGPORT", "55471"))
USER = os.getenv("MJ_TEST_PGUSER","training")

def connect(db):
    return psycopg.connect(host="127.0.0.1",port=PORT,user=USER,dbname=db,client_encoding="UTF8",autocommit=True)

def change(guard,day,mark,old=None):
    return dict(guard_id=str(guard),duty_date=day,expected=dict(day_status=old,night_status=None,ot_shift="night"),
                day_status=mark,night_status=None,ot_shift="night")

def save(conn,site,*changes):
    conn.execute("select save_attendance_changes(%s,%s)",(site,Jsonb(list(changes))))

def rejected(code,operation):
    try: operation()
    except psycopg.Error as error:
        assert error.sqlstate == code,(error.sqlstate,str(error))
    else: raise AssertionError("Expected rejection "+code)

def as_admin(db,user):
    c = connect(db)
    c.execute("set role authenticated")
    c.execute("select set_config('request.jwt.claim.sub',%s,false)",(str(user),))
    c.execute("set statement_timeout='5s'")
    return c

def exercise(db):
    with connect(db) as root:
        root.execute((ROOT/'tests/postgres-base.sql').read_text())
        for name in ['phase1-multilocation','phase1-audit-location','phase5-guards','phase6-viewer','phase7-reports','phase8-integrity','admin-permissions','overtime-direction']:
            root.execute((ROOT/'database'/f'{name}.sql').read_text())
        root.execute("create trigger month_guard before insert or update on attendance for each row execute function enforce_month_lock()")
        root.execute("create trigger attendance_audit after insert or update on attendance for each row execute function private.log_attendance()")
        for path in sorted((ROOT/'supabase/migrations').glob('*.sql')): root.execute(path.read_text())
        a,b,ua,ub,co,ga,gb = (uuid4() for _ in range(7))
        root.execute("insert into companies(id,name) values(%s,'Training')",(co,))
        for site,user,guard in [(a,ua,ga),(b,ub,gb)]:
            root.execute("insert into locations(id,company_id,name) values(%s,%s,%s)",(site,co,'Site '+str(site)))
            root.execute("insert into auth.users values(%s)",(user,))
            root.execute("insert into profiles(id,role) values(%s,'location_admin')",(user,))
            root.execute("insert into location_memberships(user_id,location_id) values(%s,%s)",(user,site))
            root.execute("insert into guards(id,name,joined_on,location_id) values(%s,'Test guard','2025-01-01',%s)",(guard,site))
        with as_admin(db,ua) as one, as_admin(db,ub) as two:
            assert one.execute("select id from guards").fetchall()==[(ga,)]
            assert two.execute("select id from guards").fetchall()==[(gb,)]
            # Build 55 contact profiles: synthetic data only.
            code = one.execute("select employee_code from guards where id=%s",(ga,)).fetchone()[0]
            one.execute("insert into guard_contact_profiles(employee_code,mobile,email) values(%s,%s,%s)",(code,'+919876543210','test@example.invalid'))
            assert one.execute("select mobile,share_contact,share_photo from guard_contact_profiles").fetchall()==[('+919876543210',False,False)]
            assert two.execute("select mobile from guard_contact_profiles").fetchall()==[]
            assert two.execute("update guard_contact_profiles set mobile='+919111111111' where employee_code=%s",(code,)).rowcount==0
            rejected('42501',lambda:two.execute("insert into guard_contact_profiles(employee_code) values(%s)",(code,)))
            rejected('42501',lambda:one.execute("update guard_contact_profiles set employee_code='MJ-99999999' where employee_code=%s",(code,)))
            with connect(db) as anon:
                anon.execute("set role anon")
                rejected('42501',lambda:anon.execute("select * from guard_contact_profiles"))
            root.execute("update location_memberships set can_guards=false where user_id=%s",(ua,))
            assert one.execute("select mobile from guard_contact_profiles").fetchall()==[]
            root.execute("update location_memberships set can_guards=true where user_id=%s",(ua,))
            rejected('42501',lambda:save(two,a,change(ga,'2025-02-01','P')))
            rejected('P0001',lambda:save(one,a,change(gb,'2025-02-01','P')))
            rejected('P0001',lambda:save(one,a,change(ga,'2024-12-01','P')))
            root.execute("update location_memberships set can_attendance=false where user_id=%s",(ua,))
            rejected('42501',lambda:save(one,a,change(ga,'2025-02-01','P')))
            root.execute("update location_memberships set can_attendance=true where user_id=%s",(ua,))
            root.execute("insert into month_locks values('2025-03-01',true,%s)",(a,))
            rejected('P0001',lambda:save(one,a,change(ga,'2025-03-01','P')))
            root.execute("insert into location_memberships(user_id,location_id) values(%s,%s)",(ub,a))
            for day,old in [('2025-02-02',None),('2025-02-03','A')]:
                if old: save(one,a,change(ga,day,old))
                barrier = Barrier(2)
                def worker(connection,new):
                    barrier.wait(timeout=5)
                    try:
                        save(connection,a,change(ga,day,new,old))
                        return "ok"
                    except psycopg.Error as e: return e.sqlstate
                with ThreadPoolExecutor(2) as pool:
                    futures=[pool.submit(worker,one,'P'),pool.submit(worker,two,'A' if old is None else None)]
                    assert sorted(f.result() for f in futures)==['40001','ok']
            save(one,a,change(ga,'2025-02-05','P'))
            rejected('40001',lambda:save(two,a,change(ga,'2025-02-04','A'),change(ga,'2025-02-05','A')))
            assert root.execute("select count(*) from attendance where duty_date='2025-02-04'").fetchone()==(0,)
            save(one,a,change(ga,'2025-02-05',None,'P'))
            assert one.execute("select day_status from attendance where duty_date='2025-02-05'").fetchone()==(None,)
            assert root.execute("select count(*) from audit_logs").fetchone()[0] >= 5
        with connect(db) as anon:
            anon.execute("set role anon")
            rejected('42501',lambda:anon.execute("select 1 from attendance"))
            rejected('42501',lambda:save(anon,a,change(ga,'2025-02-01','P')))
        root.execute("insert into viewer_links(location_id,token_hash) values(%s,'fixture')",(a,))
        for _ in range(5):
            assert not root.execute("select viewer_pin_attempt('fixture',false)").fetchone()[0]
        assert not root.execute("select viewer_pin_attempt('fixture',true)").fetchone()[0]
        # Company deletion: archived unused only; history and other companies remain intact.
        owner,empty,empty_site = (uuid4() for _ in range(3))
        root.execute("insert into auth.users values(%s)",(owner,))
        root.execute("insert into profiles(id,role) values(%s,'super_admin')",(owner,))
        root.execute("insert into companies(id,name,active) values(%s,'Unused',true)",(empty,))
        root.execute("insert into locations(id,company_id,name) values(%s,%s,'Empty site')",(empty_site,empty))
        rejected('P0001',lambda:root.execute("select mj_delete_empty_company(%s,%s,'Unused')",(owner,empty)))
        root.execute("update companies set active=false where id=%s",(empty,))
        rejected('42501',lambda:root.execute("select mj_delete_empty_company(%s,%s,'Unused')",(ua,empty)))
        rejected('P0001',lambda:root.execute("select mj_delete_empty_company(%s,%s,'Wrong name')",(owner,empty)))
        with as_admin(db,owner) as session:
            rejected('42501',lambda:session.execute("select mj_delete_empty_company(%s,%s,'Unused')",(owner,empty)))
        with connect(db) as anon:
            anon.execute("set role anon")
            rejected('42501',lambda:anon.execute("select mj_delete_empty_company(%s,%s,'Unused')",(owner,empty)))
        root.execute("update companies set active=false where id=%s",(co,))
        rejected('P0001',lambda:root.execute("select mj_delete_empty_company(%s,%s,'Training')",(owner,co)))
        assert root.execute("select count(*) from guards where location_id=%s",(a,)).fetchone()==(1,)
        root.execute("select mj_delete_empty_company(%s,%s,'Unused')",(owner,empty))
        assert root.execute("select count(*) from companies where id=%s",(empty,)).fetchone()==(0,)
        assert root.execute("select count(*) from locations where id=%s",(empty_site,)).fetchone()==(0,)
        assert root.execute("select count(*) from companies where id=%s",(co,)).fetchone()==(1,)
        print('PostgreSQL passed: separate-site access, permissions, assignment dates, month lock, two concurrent insert/update races, bulk rollback, undo, audit, anon denial and PIN lockout.')

def main():
    database = 'mj_fixture_' + uuid4().hex
    with connect('postgres') as control:
        for role in ['authenticated','anon','service_role']:
            if not control.execute("select 1 from pg_roles where rolname=%s",(role,)).fetchone():
                control.execute(sql.SQL('create role {}').format(sql.Identifier(role)))
        control.execute(sql.SQL('create database {}').format(sql.Identifier(database)))
        try: exercise(database)
        finally: control.execute(sql.SQL('drop database {}').format(sql.Identifier(database)))

if __name__ == '__main__':
    main()
