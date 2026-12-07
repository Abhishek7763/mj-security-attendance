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
        browser.close()
        print('Guard profile Chromium compression and privacy checks passed',result)
finally:
    server.shutdown()
