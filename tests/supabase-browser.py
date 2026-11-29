"""Live Auth, PostgREST and Realtime regression on a fresh, loopback-only Supabase CLI stack."""
import json
import os
import re
import secrets
import time
from functools import partial
from pathlib import Path
from threading import Thread
from http.server import ThreadingHTTPServer
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from uuid import uuid4

import psycopg
from playwright.sync_api import sync_playwright, expect
from browser import ROOT, QuietHandler
from postgres import install_app_schema


def create_account(api, service_key, email, password):
    data = json.dumps(dict(email=email, password=password, email_confirm=True)).encode()
    request = Request(api+'/auth/v1/admin/users', data=data, headers={
        'Content-Type':'application/json','apikey':service_key,'Authorization':'Bearer '+service_key})
    with urlopen(request, timeout=15) as response:
        return json.load(response)['id']


def seed(db, api, service_key, password):
    assert db.execute("select to_regclass('public.attendance')").fetchone() == (None,), 'Fresh test stack required'
    install_app_schema(db)
    db.execute("alter table public.locations add column if not exists public_attendance boolean default false")
    db.execute((ROOT/'database/service-grants.sql').read_text())
    db.execute('alter publication supabase_realtime add table public.attendance,public.month_locks')
    company, shared, restricted, guard = (uuid4() for _ in range(4))
    db.execute("insert into companies(id,name) values (%s,'Training company')",(company,))
    for site, name in [(shared,'Shared site'),(restricted,'Restricted site')]:
        db.execute('insert into locations(id,name,company_id) values (%s,%s,%s)',(site,name,company))
    db.execute("insert into guards(id,location_id,name,joined_on) values (%s,%s,'Training guard','2020-01-01')",(guard,shared))
    for name, sites in [('qa_first',[shared,restricted]),('qa_second',[shared])]:
        account = create_account(api,service_key,name+'@mj-security.invalid',password)
        db.execute("insert into profiles(id,role,active) values (%s,'location_admin',true)",(account,))
        for site in sites:
            db.execute('insert into location_memberships(user_id,location_id) values (%s,%s)',(account,site))
    db.execute("notify pgrst, 'reload schema'")
    return str(shared)


def browser_context(browser, api, anon_key, url, sdk, account, password, shared):
    ctx = browser.new_context(service_workers='block')
    page = ctx.new_page()
    page.set_default_timeout(20000)
    state = {'joined':False,'changes':0,'conflicts':0}
    def received(frame):
        if isinstance(frame,bytes):
            frame = frame.decode(errors='ignore')
        if shared in frame and 'phx_reply' in frame and 'postgres_changes' in frame:
            state['joined'] = True
        if 'postgres_changes' in frame and 'phx_reply' not in frame:
            state['changes'] += 1
    page.on('websocket',lambda ws:ws.on('framereceived',received))
    def dialog(box):
        if 'Another admin changed' in box.message:
            state['conflicts'] += 1
        box.accept()
    page.on('dialog',dialog)
    source = (ROOT/'app.js').read_text()
    source,num = re.subn(r"^import \{createClient\} from '[^']+';", "import {createClient} from './qa-sdk.js';",source,count=1)
    assert num == 1
    source,num = re.subn(r"^const client=createClient\([^\n]*?\);",f'const client=createClient({json.dumps(api)},{json.dumps(anon_key)});',source,count=1,flags=re.M)
    assert num == 1
    def route(request):
        parts = urlsplit(request.request.url)
        if parts.hostname != '127.0.0.1':
            return request.abort()
        if parts.path == '/app.js':
            return request.fulfill(body=source,content_type='application/javascript')
        if parts.path == '/qa-sdk.js':
            return request.fulfill(body=sdk,content_type='application/javascript')
        return request.continue_()
    ctx.route('**/*',route)
    # Prove timely updates come from Realtime. Leave all SDK heartbeat timers intact.
    page.add_init_script("""const original = window.setInterval;
      window.setInterval = function(fn,...args) {
        return typeof fn === 'function' && fn.name === 'safeRefresh' ? 0 : original.call(this,fn,...args);
      };""")
    page.goto(url)
    page.locator('#admin').click()
    page.locator('#email').fill(account)
    page.locator('#password').fill(password)
    page.locator('#signIn').click()
    if account == 'qa_first':
        expect(page.locator('#adminSites button')).to_have_count(2)
        page.locator('#adminSites button').filter(has_text='Shared site').click()
    expect(page.locator('#siteName')).to_contain_text('Shared site')
    expect(page.locator('#grid tbody tr')).to_have_count(1)
    deadline = time.monotonic()+20
    while not state['joined'] and time.monotonic()<deadline: page.wait_for_timeout(100)
    assert state['joined'], 'Location-filtered Realtime channel did not join'
    return page,state



def verify_viewer_link(db, settings, site, password):
    api, key = settings['API_URL'], settings['ANON_KEY']
    def post(path, body, token, expected=200):
        req = Request(api+path, data=json.dumps(body).encode(), headers={
            'Content-Type':'application/json', 'apikey':key, 'Authorization':'Bearer '+token})
        try:
            response = urlopen(req, timeout=60)
        except HTTPError as error:
            response = error
        with response:
            assert response.status == expected, (path, body.get('action'), response.status, expected)
            return json.load(response)

    viewer = '/functions/v1/view-attendance'
    email = 'qa_viewer_owner@mj-security.invalid'
    owner = create_account(api, settings['SERVICE_ROLE_KEY'], email, password)
    db.execute("insert into profiles(id,role,active) values (%s,'super_admin',true)", (owner,))
    session = post('/auth/v1/token?grant_type=password', {'email':email,'password':password}, key)
    admin = session['access_token']
    pin = str(100000 + secrets.randbelow(900000))
    replacement_pin = str(int(pin) + 1) if pin != '999999' else '100000'
    def rotate(value):
        return post(viewer, {'action':'rotate','site':site,'pin':value}, admin)['token']
    def read(token, supplied_pin, expected=200):
        return post(viewer, {'action':'read','token':token,'pin':supplied_pin,'month':'2026-11'},key,expected)

    first = rotate(pin)
    assert read(first,'').get('pinRequired')
    assert read(first,replacement_pin).get('denied')
    assert read(first,pin)['site']['name'] == 'Shared site'
    second = rotate(replacement_pin)
    assert first != second
    read(first,pin,404)
    assert read(second,pin).get('denied')
    assert read(second,replacement_pin)['site']['name'] == 'Shared site'
    post(viewer, {'action':'revoke','site':site}, admin)
    read(second,replacement_pin,404)
    print('Private viewer Edge HTTP checks passed: PIN prompt, scoped read, rotation and revocation.')


def main():
    settings = json.loads(Path(os.environ['MJ_LOCAL_STATUS']).read_text())
    api, dsn = settings['API_URL'],settings['DB_URL']
    if urlsplit(api).hostname != '127.0.0.1' or urlsplit(dsn).hostname != '127.0.0.1':
        raise RuntimeError('This test requires an isolated loopback Supabase stack')
    password = secrets.token_urlsafe(28)
    if proof := os.environ.get('MJ_REHEARSAL_PASSWORD'):
        Path(proof).write_text(password)
        Path(proof).chmod(0o600)
    sdk = Path(os.environ['MJ_LOCAL_SDK']).read_text()+'\nexport const createClient = supabase.createClient;\n'
    with psycopg.connect(dsn,autocommit=True) as db:
        shared = seed(db,api,settings['SERVICE_ROLE_KEY'],password)
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(ROOT)))
        Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch(args=['--no-sandbox'])
                args=(browser,api,settings['ANON_KEY'],f'http://127.0.0.1:{server.server_port}/',sdk)
                first,_=browser_context(*args,'qa_first',password,shared)
                second,events=browser_context(*args,'qa_second',password,shared)
                for page in [first,second]: page.locator('#grid tbody .slot').first.click()
                first.get_by_role('button',name='Day duty',exact=True).click()
                expect(first.locator('#cellDialog')).not_to_be_visible()
                second.get_by_role('button',name='Absent',exact=True).click()
                expect(second.locator('#cellBody')).to_contain_text('Save failed')
                assert events['conflicts']==1
                second.locator('#cellClose').click()
                second.locator('#more summary').click()
                second.locator('#refresh').click()
                expect(second.locator('#stats b').nth(1)).to_have_text('1')
                prior=events['changes']
                first.locator('#grid tbody .slot').first.click()
                first.get_by_role('button',name='Day duty + Night OT',exact=True).click()
                expect(second.locator('#stats b').nth(2)).to_have_text('1',timeout=12000)
                assert events['changes']>prior, 'Expected an actual Postgres Changes event'
                second.locator('#backSites').click()
                expect(second.locator('#adminSites button')).to_have_count(1)
                second.locator('#logout').click()
                expect(second.locator('#admin')).to_be_visible()
                assert db.execute("select day_status,night_status from attendance").fetchall()==[('P','P')]
                browser.close()
                print('Two real Auth logins, scoped locations, stale editor conflict, live WebSocket updates with polling disabled, logout and persisted shift values passed.')
            verify_viewer_link(db, settings, shared, password)
        finally:
            server.shutdown()

if __name__=='__main__':
    main()
