"""Build 53 focused synthetic public viewer browser checks."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
ROOT = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(ROOT)))
Thread(target=server.serve_forever, daemon=True).start()
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"), args=["--no-sandbox"])
        context = browser.new_context(viewport={"width":390,"height":850}, service_workers="block")
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("https://esm.sh/@supabase/supabase-js@*",lambda route: route.fulfill(path=ROOT/"tests/browser-client.js",content_type="application/javascript",headers={"access-control-allow-origin":"*"}))
        page.goto(f"http://127.0.0.1:{server.server_port}/")
        p = page.locator
        expect(p("#companyChoices .company-choice")).to_have_count(2)
        expect(p("#companyDirectoryTitle")).to_contain_text("Attendance Management System")
        expect(p(".portal-footer")).to_contain_text("Abhishek Kumar")
        expect(p(".portal-hero-note")).to_contain_text("No login required")
        # Final Design V1.0: production login visual layout and cancel flow.
        # Authentication itself is covered by tests/browser.py using synthetic data.
        for width in [320, 360, 390, 430, 768, 1280, 1440]:
            page.set_viewport_size({"width":width,"height":650})
            p("#admin").click()
            expect(p("#login")).to_be_visible()
            expect(p("#app")).to_be_hidden()
            expect(p("#login h1")).to_have_text("Welcome Back")
            expect(p("#email")).to_be_visible()
            expect(p("#password")).to_be_visible()
            expect(p("#signIn")).to_be_enabled()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), f"login overflow at {width}"
            assert p("#login").evaluate("e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1}")
            p("#password").fill("synthetic-only")
            p("#togglePassword").click()
            expect(p("#password")).to_have_attribute("type","text")
            p("#togglePassword").click()
            expect(p("#password")).to_have_attribute("type","password")
            page.evaluate("document.documentElement.dataset.theme='dark'")
            expect(p("#login")).to_be_visible()
            assert p("#login").evaluate("e=>getComputedStyle(e).backgroundColor") != "rgb(255, 255, 255)"
            page.evaluate("document.documentElement.dataset.theme='light'")
            p("#cancelLogin").click()
            expect(p("#login")).to_be_hidden()
            expect(p("#password")).to_have_value("")
            expect(p("#companyDirectory")).to_be_visible()
            expect(p("#companyChoices .company-choice")).to_have_count(2)

        for width in [320,360,390,650,768,1280,1440]:
            page.set_viewport_size({"width":width,"height":650})
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), f"homepage overflow at {width}: " + str(page.evaluate("Array.from(document.querySelectorAll(\'#companyDirectory *,header *\')).filter(e=>{const r=e.getBoundingClientRect();return r.width&& (r.right>innerWidth+1||r.left< -1)}).slice(0,12).map(e=>[e.tagName,e.id,e.className,e.getBoundingClientRect().right,e.getBoundingClientRect().left])"))
            expect(p("#companySearch")).to_be_visible()
            expect(p("#companyChoices .company-choice").first).to_be_visible()
            expect(p(".portal-footer")).to_be_visible()
            assert p(".portal-footer").evaluate("e=>e.getBoundingClientRect().bottom<=document.documentElement.scrollHeight+1")
        page.evaluate("document.documentElement.dataset.theme='dark'")
        expect(p("#companyChoices .company-choice").first).to_be_visible()
        page.evaluate("document.documentElement.dataset.theme='light'")
        page.set_viewport_size({"width":390,"height":850})
        expect(p("#portalSliderControls")).to_be_hidden()
        expect(p("#portalCompanyCount")).to_have_text("2 locations")
        assert p("#companyChoices").evaluate("e=>getComputedStyle(e).display") == "grid"
        expect(p("#portalHelpTitle")).to_be_visible()
        expect(p("#portalDate")).to_have_text(page.evaluate("new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date())"))
        p("#portalMenu summary").click()
        p("#portalTheme").select_option("dark")
        assert page.evaluate("document.documentElement.dataset.theme") == "dark"
        p("#portalTheme").select_option("light")
        p("#portalMenu summary").click()
        p("#companyChoices .portal-favourite").last.click()
        expect(p("#companyChoices .company-choice").first).to_contain_text("Site B")
        expect(p("#companyChoices .portal-favourite").first).to_have_attribute("aria-pressed","true")
        page.reload()
        expect(p("#companyChoices .company-choice").first).to_contain_text("Site B")
        p("#companyChoices .portal-favourite").first.click()
        expect(p("#companyChoices .company-choice").first).to_contain_text("Site A")
        page.mouse.move(0,0)
        p("#portalSwipeMode").click()
        expect(p("#portalSliderControls")).to_be_visible()
        expect(p("#portalSlideCount")).to_have_text("1 / 2")
        # No real user identities or attendance used. Wait for native auto-swipe.
        page.mouse.move(0, 0)
        expect(p("#portalSlideCount")).to_have_text("2 / 2", timeout=8000)
        p("#portalAuto").click()
        expect(p("#portalAuto")).to_have_text("Resume auto swipe")
        p("#portalPrev").click()
        expect(p("#portalSlideCount")).to_have_text("1 / 2")
        p("#portalNext").click()
        expect(p("#portalSlideCount")).to_have_text("2 / 2")
        page.emulate_media(reduced_motion="reduce")
        expect(p("#portalAuto")).to_be_hidden()
        assert p(".portal-intro").evaluate("e=>getComputedStyle(e).animationName") == "none"
        page.emulate_media(reduced_motion="no-preference")
        p("#companySearch").fill("Site B")
        expect(p("#portalSliderControls")).to_be_hidden()
        expect(p("#companyChoices .company-choice")).to_have_count(1)
        p("#companySearch").fill("")
        assert p("#companyChoices").evaluate("e=>getComputedStyle(e).display") == "grid"
        p("#companyChoices .company-choice").first.click()
        expect(p("#grid tbody tr")).to_have_count(3)
        expect(p(".portal-footer")).to_be_hidden()
        p("#changePublicCompany").click()
        expect(p("#portalRecent")).to_be_visible()
        expect(p("#portalRecentName")).to_contain_text("Site A")
        # Two published locations and a recent location fit the normal mobile viewport.
        page.set_viewport_size({"width":390,"height":650})
        page.evaluate("window.scrollTo(0,0)")
        assert p(".portal-footer").evaluate("e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1}"), "developer credit below fold at 390x650"
        page.set_viewport_size({"width":390,"height":850})

        p("#portalRecentOpen").click()
        expect(p("#grid tbody tr")).to_have_count(3)
        assert [int(x) for x in p("#stats b").all_text_contents()] == [3,1,1,2]
        assert [int(x) for x in p("#grid tfoot td.strength").all_text_contents()[3:5]] == [1,1]
        # Register readability: weekday follows the actual date; both shifts and footer identify today.
        assert p("#grid th[data-date]").evaluate_all("""nodes=>nodes.every(n=>n.dataset.weekday===['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(n.dataset.date+'T12:00:00').getDay()])""")
        expect(p("#grid thead th.today[data-date]")).to_have_count(1)
        expect(p("#grid tbody td.slot[data-today=true]")).to_have_count(6)
        expect(p("#grid tfoot td[data-today=true]")).to_have_count(2)
        expect(p("#grid thead th[data-shift=day_status]").first).to_have_attribute("title","Day shift")
        expect(p("#grid thead th[data-shift=night_status]").first).to_have_attribute("title","Night shift")
        expect(p(".register-footer .legend")).to_contain_text("Not marked")
        for width in [320,390,1280]:
            page.set_viewport_size({"width":width,"height":850})
            for theme in ["light","dark"]:
                page.evaluate("(theme)=>document.documentElement.dataset.theme=theme",theme)
                assert p("#grid tbody td.slot.p").first.evaluate("e=>getComputedStyle(e).fontWeight") == "750"
                assert p("#grid tbody td.slot.o").first.evaluate("e=>getComputedStyle(e).backgroundColor") != p("#grid tbody td.slot.p").first.evaluate("e=>getComputedStyle(e).backgroundColor")
                assert p("#grid tbody tr td.name").first.evaluate("e=>getComputedStyle(e).position") == "sticky"
                assert p("#grid thead th[data-date]").first.evaluate("e=>getComputedStyle(e).position") == "sticky"
                assert p("#grid tbody td.slot[data-today=true][data-shift=night_status]").first.evaluate("e=>getComputedStyle(e).borderRightColor") == ("rgb(119, 181, 247)" if theme=="dark" else "rgb(67, 132, 209)")
        page.evaluate("document.documentElement.dataset.theme='light'")
        page.set_viewport_size({"width":390,"height":850})
        # Today navigation respects the actual frozen width and does not refetch the current month.
        page.emulate_media(reduced_motion="reduce")
        for width in [320,390,1280]:
            page.set_viewport_size({"width":width,"height":850})
            page.evaluate("""()=>{const z=document.querySelector('#zoom');z.value='100';z.dispatchEvent(new Event('input'));document.querySelector('#grid').scrollLeft=0}""")
            assert p("#grid tbody td.name .guard-link").first.evaluate("e=>getComputedStyle(e).whiteSpace")=="normal"
            expect(p("#grid tbody td.name .guard-link").first).to_have_attribute("title",p("#grid tbody td.name .guard-link").first.inner_text())
            page.evaluate("window.beforeTodayReads=fixture.reads")
            p("#viewerCurrent" if width<=600 else "#today").click()
            expect(p("#grid th.today[data-date]")).to_have_count(1)
            assert page.evaluate("fixture.reads===window.beforeTodayReads")
            assert p("#grid th.today[data-date]").evaluate("""e=>{const r=e.getBoundingClientRect(),g=e.closest('#grid'),b=g.getBoundingClientRect(),n=g.querySelector('thead th.name').getBoundingClientRect();return r.right>n.right&&r.left<b.right}"""),width
        page.set_viewport_size({"width":390,"height":850})
        p("#weekView").select_option("1")
        p("#viewerCurrent").click()
        expect(p("#grid th.today[data-date]")).to_have_count(1)
        p("#weekView").select_option("0")
        p("#registerView").click()
        p("#viewerCurrent").click()
        assert not p("#grid").evaluate("e=>e.classList.contains('summary-view')")
        page.emulate_media(reduced_motion="no-preference")
        # Single-day layout, daily totals, filtering and no network reload.
        page.evaluate("window.beforeDayReads=fixture.reads")
        p("#weekView").select_option("day")
        expect(p("#singleDayTools")).to_be_visible()
        month=p("#month").input_value()
        p("#readDay").fill(month+"-01")
        expect(p("#grid th[data-date]")).to_have_count(1)
        expect(p("#grid th[data-date]")).to_have_attribute("data-date",month+"-01")
        expect(p("#readDayCount")).to_have_text("1")
        expect(p("#readNightCount")).to_have_text("1")
        expect(p("#readOTCount")).to_have_text("1")
        expect(p("#readPendingCount")).to_have_text("2")
        expect(p("#grid tbody td.ft2").first).to_have_text("24")
        expect(p("#grid tfoot td.ft2")).to_have_text("24")
        expect(p(".single-day-note")).to_contain_text("Hours footer is daily")
        zoom_before=p("#zoom").input_value()
        p("#viewerFit").click()
        assert p("#zoom").input_value()==zoom_before
        for width in [320,390,1280]:
            page.set_viewport_size({"width":width,"height":850})
            assert p("#grid").evaluate("e=>e.scrollWidth<=e.clientWidth+2"),width
        p("#attendanceFilter").select_option("ot")
        expect(p("#grid tbody tr")).to_have_count(1)
        p("#attendanceFilter").select_option("day")
        expect(p("#grid tbody tr")).to_have_count(1)
        p("#attendanceFilter").select_option("night")
        expect(p("#grid tbody tr")).to_have_count(1)
        p("#attendanceFilter").select_option("missing")
        expect(p("#grid tbody tr")).to_have_count(2)
        p("#attendanceFilter").select_option("all")
        p("#readNextDay").click()
        expect(p("#readPendingCount")).to_have_text("3")
        p("#readPrevDay").click()
        expect(p("#readOTCount")).to_have_text("1")
        assert page.evaluate("fixture.reads===window.beforeDayReads")
        p("#grid tbody td.slot.p").first.click()
        expect(p("#cellDialog")).to_be_visible()
        p("#cellClose").click()
        expect(p("#grid tbody td.read-cross")).to_have_count(6)
        expect(p("#grid thead th.read-cross")).to_have_count(3)
        assert p("#grid tbody td.slot.read-cross:not(.selected-cell)").first.evaluate("e=>getComputedStyle(e).boxShadow")=="none"
        assert p("#grid tbody td.slot.read-cross:not(.selected-cell)").first.evaluate("e=>getComputedStyle(e).outlineStyle")=="none"
        assert p("#grid tbody td.slot.selected-cell").evaluate("e=>getComputedStyle(e).outlineWidth")=="1px"
        # A no-op render must not rewrite selected-date cells or lose their highlight.
        mutations=page.evaluate("""async()=>{const cells=[...document.querySelectorAll('#grid tbody td.slot')],changes=[];const observer=new MutationObserver(m=>changes.push(...m.map(x=>[x.target.dataset.day,x.oldValue,x.target.className])));for(const cell of cells)observer.observe(cell,{attributes:true,attributeOldValue:true,attributeFilter:['class']});document.querySelector('#search').dispatchEvent(new Event('input'));await Promise.resolve();observer.disconnect();return changes}""")
        assert not mutations,mutations
        p("#weekView").select_option("0")
        expect(p("#singleDayTools")).to_be_hidden()
        page.set_viewport_size({"width":390,"height":850})
        expect(p("#viewerSearchLine #search")).to_be_visible()
        p("#search").fill("Supervisor")
        expect(p("#grid tbody tr")).to_have_count(1)
        p("#search").fill("")
        p("#search").press("Escape")
        expect(p("#grid tbody tr")).to_have_count(3)
        page.evaluate("window.beforeCell=document.querySelector(\'#grid tbody tr td.slot\');window.fixture.firstDay=\'A\';document.querySelector(\'#refresh\').click()")
        expect(p("#grid tbody tr td.slot").first).to_have_text("A")
        assert page.evaluate("beforeCell===document.querySelector(\'#grid tbody tr td.slot\')")
        page.evaluate("fixture.firstDay=\'P\';fixture.failPublicOnce=true;document.querySelector(\'#refresh\').click()")
        expect(p("#grid tbody tr td.slot").first).to_have_text("P")
        p("#search").fill("Traning")
        expect(p("#grid tbody tr")).to_have_count(3)
        p("#search").fill("MJ-00000000")
        expect(p("#grid tbody tr")).to_have_count(1)
        p("#search").press("Escape")
        p("#grid .guard-link").first.click()
        expect(p("#report .mj-personal-today")).to_be_visible()
        expect(p("#report .mj-profile-body")).to_be_visible()
        assert page.evaluate("fixture.profileReads")==1
        # Keep one profile request across an in-dialog attendance rerender.
        page.evaluate("document.querySelector(\'#search\').dispatchEvent(new Event(\'input\'))")
        expect(p("#report .mj-profile-body")).to_be_visible()
        assert page.evaluate("fixture.profileReads")==1
        for width in [320,360,390,1280]:
            page.set_viewport_size({"width":width,"height":650})
            assert p("#report").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
            p("#report").evaluate("e=>e.scrollTop=e.scrollHeight")
            assert p("#closeReport").evaluate("e=>{const r=e.getBoundingClientRect(),d=e.closest(\'dialog\').getBoundingClientRect();return r.top>=d.top-1&&r.bottom<=d.bottom+1}")
        page.set_viewport_size({"width":390,"height":850})
        p("#remember").click()
        p("#closeReport").click()
        expect(p("#grid tbody tr.selected-row")).to_have_count(1)
        expect(p("#grid tbody tr.my-guard-row")).to_have_count(1)
        assert p("#grid tbody tr.selected-row td.name").evaluate("e=>getComputedStyle(e).borderBottomColor")=="rgb(103, 149, 210)"
        page.evaluate("fixture.profileFail=true")
        p("#viewerPersonalButton").click()
        expect(p("#report .mj-profile-error")).to_be_visible()
        page.evaluate("fixture.profileFail=false")
        p("#report .mj-profile-error button").click()
        expect(p("#report .mj-profile-body")).to_be_visible()
        p("#closeReport").click()
        expect(p("#report .mj-guard-profile")).to_have_count(0)
        # Zoom must preserve the actual table, not just its contents.
        page.evaluate("window.beforeZoom=document.querySelector('#grid table')")
        p("#viewerFit").click()
        assert page.evaluate("window.beforeZoom===document.querySelector('#grid table')")
        assert 40 <= int(p("#zoom").input_value()) <= 100
        p("#viewerFocus").click()
        expect(p("#viewerFocusExit")).to_be_visible()
        expect(p("#focusSearch")).to_be_visible()
        expect(p("#focusToday")).to_be_visible()
        assert p("#grid").evaluate("e=>e.getBoundingClientRect().top>=document.querySelector('#registerFocusTools').getBoundingClientRect().bottom-1")
        p("#focusSearch").fill("Supervisor")
        expect(p("#grid tbody tr")).to_have_count(1)
        p("#focusSearch").fill("MJ-00000000")
        expect(p("#grid tbody tr")).to_have_count(1)
        p("#viewerFocusExit").click()
        expect(p("#viewerFocusExit")).to_be_hidden()
        context.set_offline(True)
        expect(p("#connection")).to_contain_text("last synced")
        p("#viewerPersonalButton").click()
        expect(p("#report .mj-snapshot")).to_be_visible()
        p("#closeReport").click()
        context.set_offline(False)
        expect(p("#connection")).to_be_hidden(timeout=20000)
        # Clear the previous employee-ID filter before checking the complete register.
        p('#search').fill('')
        expect(p('#grid tbody tr')).to_have_count(3)
        # Start a delayed public request, then switch month; old request must abort.
        page.evaluate("fixture.delay['2024-02']=1000;const m=document.querySelector('#month');m.value='2024-02';m.dispatchEvent(new Event('change'))")
        page.wait_for_timeout(100)
        page.evaluate("const m=document.querySelector('#month');m.value='2025-04';m.dispatchEvent(new Event('change'))")
        expect(p("#grid th[data-date]").first).to_have_attribute("data-date","2025-04-01")
        expect(p("#grid tbody tr")).to_have_count(3)
        assert page.evaluate("(fixture.aborts||0)>0")
        assert not errors, errors
        browser.close()
        print("Build 53 synthetic viewer browser checks passed")
finally:
    server.shutdown()
