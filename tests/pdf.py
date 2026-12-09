"""Generate downloads via both UI buttons and inspect every page (Playwright + PyMuPDF)."""
import os
import tempfile
from datetime import date
from threading import Thread
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer
import fitz
from playwright.sync_api import sync_playwright, expect
from browser import ROOT, QuietHandler

def verify(page, folder, month, length, personal):
    button = '#personalPdf' if personal else '#registerPdf'
    if personal:
        page.locator('#grid .guard-link').first.click()
    else:
        page.locator('#more summary').click()
    with page.expect_download(timeout=60000) as download:
        page.locator(button).click()
    path = folder / download.value.suggested_filename
    download.value.save_as(path)
    if personal: page.locator('#closeReport').click()
    elif page.locator('#more').get_attribute('open') is not None: page.locator('#more summary').click()
    with fitz.open(path) as doc:
        assert len(doc) == 1 if personal else len(doc) >= 2
        for i, pg in enumerate(doc):
            rect, text = pg.rect, pg.get_text()
            assert (round(rect.width),round(rect.height)) == ((595,842) if personal else (842,595))
            period=date.fromisoformat(month+'-01').strftime('%B %Y')
            assert f'Page {i+1} of {len(doc)}' in text, (month,personal,i,text[:500])
            assert ('MONTHLY TOTAL' if personal else 'Page totals') in text, (month,personal,i,text[-500:])
            assert 'MJ Security Services' in text and period in text and pg.get_images(), (month,personal,i,text[:500])
            assert ('Date' if personal else 'Guard name') in text
            if personal:
                last=date.fromisoformat(month+'-'+str(length))
                assert last.strftime('%d %b') in text, (month,personal,text)
            else:
                assert str(length) in text.splitlines()
            assert pg.get_fonts() and all(doc.extract_font(f[0])[3] for f in pg.get_fonts())
            for word in pg.get_text('words'):
                assert rect.contains(fitz.Rect(word[:4])), (month,i,word)
        text = ''.join(p.get_text() for p in doc)
        if not personal:
            assert 'A Training 48' in text and 'Family Name' in text
    print(month,'personal' if personal else 'register','verified')

def main():
    server = ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(ROOT)))
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
            page = browser.new_page(service_workers='block')
            page.add_init_script('window.fixtureSize = 48')
            page.route('https://esm.sh/@supabase/supabase-js@*',lambda r:r.fulfill(path=ROOT/'tests/browser-client.js',content_type='application/javascript',headers={'access-control-allow-origin':'*'}))
            if os.getenv('PDFMAKE_BUILD'):
                page.route('https://cdn.jsdelivr.net/npm/pdfmake@0.3.15/build/*',lambda r:r.fulfill(path=Path(os.environ['PDFMAKE_BUILD'])/r.request.url.rsplit('/',1)[1],content_type='application/javascript',headers={'access-control-allow-origin':'*'}))
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            page.locator('#companyChoices .company-choice').first.click()
            for month,length in [('2023-02',28),('2024-02',29),('2025-04',30),('2025-05',31)]:
                page.locator('#month').evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))}",month)
                expect(page.locator('#grid tbody tr')).to_have_count(48)
                for personal in [False,True]:
                    verify(page,Path(folder),month,length,personal)
            browser.close()
    finally:
        server.shutdown()
if __name__ == '__main__':
    main()
