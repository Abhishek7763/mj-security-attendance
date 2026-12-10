"""Same-runner comparison with Build 57. Synthetic data, no live API traffic."""
import json
import os
import statistics
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def measure(browser,root):
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
    Thread(target=server.serve_forever,daemon=True).start()
    context=browser.new_context(viewport={'width':390,'height':850},service_workers='block',reduced_motion='reduce')
    try:
        page=context.new_page()
        page.add_init_script('window.fixtureSize=300')
        page.route('https://esm.sh/@supabase/supabase-js@*',lambda r:r.fulfill(path=ROOT/'tests/browser-client.js',content_type='application/javascript',headers={'access-control-allow-origin':'*'}))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        if page.locator('#companyDirectory').count():
            page.locator('#companyChoices .company-choice').first.click()
        expect(page.locator('#grid tbody tr')).to_have_count(300,timeout=30000)
        ready_ms=page.evaluate('Math.round(performance.now())')
        result=page.evaluate("""async()=>{const grid=document.querySelector('#grid'),input=document.querySelector('#search'),first=grid.querySelector('tbody tr td.slot');const samples=[];for(let i=0;i<9;i++){await new Promise(requestAnimationFrame);const t=performance.now();input.dispatchEvent(new Event('input'));grid.getBoundingClientRect();grid.querySelector('tbody tr:last-child').getBoundingClientRect();const elapsed=performance.now()-t;if(i>1)samples.push(elapsed)}return {samples,retained:first===grid.querySelector('tbody tr td.slot'),cells:grid.querySelectorAll('tbody td').length,stats:[...document.querySelectorAll('#stats b')].map(e=>e.textContent)}}""")
        result['synthetic_ready_ms']=ready_ms
        result['median_ms']=round(statistics.median(result['samples']),2)
        result['samples']=[round(n,2) for n in result['samples']]
        assert result['stats']==['300','1','1','2'],result
        return result
    finally:
        context.close()
        server.shutdown()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    baseline=measure(browser,Path(sys.argv[1]))
    previous=measure(browser,Path(sys.argv[2])) if len(sys.argv)>2 else None
    previous75=measure(browser,Path(sys.argv[3])) if len(sys.argv)>3 else None
    candidate=measure(browser,ROOT)
    browser.close()
assert baseline['cells']==candidate['cells'],(baseline,candidate)
assert not baseline['retained'] and candidate['retained'],(baseline,candidate)
print('BUILD58_BENCHMARK '+json.dumps({'baseline57':baseline,'candidate58':candidate,'median_improvement_percent':round(100*(1-candidate['median_ms']/max(.01,baseline['median_ms'])),1)}))
# Catch large regressions, allowing normal runner variance.
assert candidate['median_ms'] < baseline['median_ms']*1.15,(baseline,candidate)

if previous is not None:
    assert previous['cells']==candidate['cells'] and previous['retained'] and candidate['retained'],(previous,candidate)
    print('STABLE72_BENCHMARK '+json.dumps({'previous71':previous,'candidate72':candidate,'median_improvement_percent':round(100*(1-candidate['median_ms']/max(.01,previous['median_ms'])),1)}))
    assert candidate['median_ms'] < max(previous['median_ms']*1.30,previous['median_ms']+10),(previous,candidate)

if previous75 is not None:
    assert previous75['cells']==candidate['cells'] and previous75['retained'] and candidate['retained']
    print('FINAL76_BENCHMARK '+json.dumps({'previous75':previous75,'candidate76':candidate,'median_improvement_percent':round(100*(1-candidate['median_ms']/max(.01,previous75['median_ms'])),1)}))
    assert candidate['median_ms'] < max(previous75['median_ms']*1.25,previous75['median_ms']+5),(previous75,candidate)
