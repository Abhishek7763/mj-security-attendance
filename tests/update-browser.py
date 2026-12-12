"""Real Chromium update lifecycle, using synthetic deployment versions and no live data."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),args=["--no-sandbox"])
        page=browser.new_page(service_workers="block")
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.route("https://esm.sh/@supabase/supabase-js@*",lambda r:r.fulfill(path=ROOT/"tests/browser-client.js",content_type="application/javascript",headers={"access-control-allow-origin":"*"}))
        import re
        original=(ROOT/"index.html").read_text()
        base=f"http://127.0.0.1:{server.server_port}"
        state={"served":"20261212-87","latest":"20261212-88","fresh":True}
        navigations=[]
        def serve(route):
            query=parse_qs(urlparse(route.request.url).query)
            check="_check" in query
            if not check:
                navigations.append(query)
                if "_fresh" in query and state["fresh"]:state["served"]=state["latest"]
            version=state["latest"] if check else state["served"]
            body=re.sub(r'app\.js\?v=\d{8}-\d+', 'app.js?v='+version,original)
            route.fulfill(content_type="text/html",body=body,headers={"cache-control":"no-store"})
        page.route(re.compile(re.escape(base)+r"/(?:index\.html)?(?:\?.*)?$"),serve)
        page.goto(base+"/")
        expect(page.locator("#updateNotice")).to_be_visible()
        # A normal refresh of stale HTML self-corrects once, without another click.
        page.reload()
        expect(page.locator('script[type="module"][src="./app.js?v=20261212-88"]')).to_have_count(1)
        expect(page.locator("#companyChoices .company-choice")).to_have_count(2)
        expect(page.locator("#updateNotice")).to_be_hidden()
        expect(page).not_to_have_url(re.compile(r"[?&]_update="))
        page.reload()
        expect(page.locator("#companyChoices .company-choice")).to_have_count(2)
        expect(page.locator("#updateNotice")).to_be_hidden()
        # Future release: notice returns; clicking update really loads it.
        state["latest"]="20261212-89"
        page.reload()
        expect(page.locator("#updateNotice")).to_be_visible()
        page.locator("#applyUpdate").click()
        expect(page.locator('script[type="module"][src="./app.js?v=20261212-89"]')).to_have_count(1)
        expect(page.locator("#companyChoices .company-choice")).to_have_count(2)
        expect(page.locator("#updateNotice")).to_be_hidden()
        # Simulated stale CDN: bounded retries, then explicit retry message, never loop.
        state["latest"]="20261212-90";state["fresh"]=False
        page.reload()
        expect(page.locator("#updateNotice")).to_be_visible()
        count=len(navigations)
        page.locator("#applyUpdate").click()
        expect(page.locator("#updateMessage")).to_contain_text("Update could not load")
        assert len(navigations)-count<=2
        state["fresh"]=True
        page.locator("#applyUpdate").click()
        expect(page.locator('script[type="module"][src="./app.js?v=20261212-90"]')).to_have_count(1)
        expect(page.locator("#companyChoices .company-choice")).to_have_count(2)
        expect(page.locator("#updateNotice")).to_be_hidden()
        assert not errors,errors
        browser.close()
        print("Chromium update, refresh, subsequent release, and bounded stale-cache recovery passed.")
finally:
    server.shutdown()
