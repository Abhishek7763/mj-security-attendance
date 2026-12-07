"""Synthetic Chromium compression and public rendering; no production data."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
        page=browser.new_page()
        page.route('**/profile-fixture.html',lambda route:route.fulfill(content_type='text/html',body='<main id="host"></main>'))
        page.goto(f'http://127.0.0.1:{server.server_port}/profile-fixture.html')
        result=page.evaluate("""async()=>{const m=await import('./guard-profile.mjs');const c=document.createElement('canvas');c.width=4000;c.height=3000;const ctx=c.getContext('2d');const gradient=ctx.createLinearGradient(0,0,4000,3000);gradient.addColorStop(0,'#ff0000');gradient.addColorStop(1,'#0000ff');ctx.fillStyle=gradient;ctx.fillRect(0,0,4000,3000);const photo=await m.optimize(c);const img=new Image();img.src=photo;await img.decode();const host=document.querySelector('#host'),g={name:'Sample Guard',id:'fixture'};const db={functions:{invoke:async()=>({data:{share_contact:false,share_photo:false,mobile:'+919876543210',email:'private@example.invalid',photo_webp:photo}})}};await m.mountGuardProfile(db,host,g,{publicAllowed:true});const hidden=!host.textContent.includes('9876543210')&&!host.textContent.includes('private@')&&!host.querySelector('img');db.functions.invoke=async()=>({data:{share_contact:true,share_photo:true,mobile:'+919876543210',email:'sample@example.invalid',photo_webp:photo}});await m.mountGuardProfile(db,host,g,{publicAllowed:true});return {size:Math.floor((photo.length-23)*.75),width:img.naturalWidth,height:img.naturalHeight,hidden,visible:!!host.querySelector('a[href^="tel:"]')&&!!host.querySelector('img')}}""")
        assert result['size'] <= 30720 and result['width']<=256 and result['height']<=256,result
        assert result['hidden'] and result['visible'],result
        # Real editor with synthetic storage; never touch live employee data.
        page.evaluate("""async()=>{const m=await import('./guard-profile.mjs');window.saved=[];window.old=null;const db={from(){let action='read',value;const q={select(){return q},eq(){return q},neq(){return q},limit(){return Promise.resolve({data:[]})},maybeSingle(){return Promise.resolve({data:window.old})},insert(v){action='write';value=v;return q},update(v){action='write';value=v;return q},single(){window.saved.push(value);return Promise.resolve({data:{revision:value.revision}})}};return q}};window.openEditor=()=>{m.editGuardProfile(db,{name:'Test Guard',employee_code:'MJ-00000001'}).then(v=>window.editorSaved=v)};window.openEditor()}""")
        dialog=page.locator('.mj-profile-editor')
        dialog.wait_for()
        page.get_by_label('Mobile number').fill('9876543210')
        page.get_by_label('Email / Gmail').fill('bad@')
        dialog.get_by_role('button',name='Save profile').click()
        assert 'valid email' in dialog.locator('.mj-profile-note').inner_text()
        page.get_by_label('Email / Gmail').fill('fixture@example.invalid')
        page.get_by_label('Profile photo').set_input_files({'name':'broken.png','mimeType':'image/png','buffer':b'not a photo'})
        from playwright.sync_api import expect
        expect(dialog.get_by_role('button',name='Save profile')).to_be_disabled()
        expect(dialog.locator('.mj-profile-note')).to_contain_text('Select another photo')
        assert page.evaluate('saved.length')==0
        dialog.get_by_role('button',name='Remove photo').click()
        expect(dialog.get_by_role('button',name='Save profile')).to_be_enabled()
        dialog.get_by_role('button',name='Save profile').click()
        expect(dialog).to_have_count(0)
        assert page.evaluate('saved[0].mobile')=='+919876543210'
        assert page.evaluate('saved[0].share_contact') is False
        assert page.evaluate('saved[0].photo_webp') is None
        assert page.evaluate('editorSaved') is True
        page.evaluate("window.old={...saved[0],share_contact:true};window.openEditor()")
        dialog.wait_for()
        page.get_by_label('Mobile number').fill('9876543211')
        page.once('dialog',lambda d:d.dismiss())
        dialog.get_by_role('button',name='Save profile').click()
        expect(dialog).to_be_visible()
        assert page.evaluate('saved.length')==1
        page.once('dialog',lambda d:d.accept())
        dialog.get_by_role('button',name='Save profile').click()
        expect(dialog).to_have_count(0)
        assert page.evaluate('saved[1].mobile')=='+919876543211'
        assert page.evaluate('saved[1].share_contact') is True
        print('Profile editor validation, invalid image protection, save and renewed consent checks passed')
        browser.close()
        print('Guard profile Chromium compression and privacy checks passed',result)
finally:
    server.shutdown()
