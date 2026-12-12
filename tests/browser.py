"""Run with Playwright Chromium. All app backend traffic is replaced by a synthetic fixture."""
import os
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

def run(page):
    p = page.locator
    p("#companyChoices .company-choice").first.click()
    expect(p("#status")).to_contain_text(re.compile("Attendance updated|Last synced"))
    # Admin search accepts employee code and rank as well as name.
    p("#search").fill("MJ-00000000")
    expect(p("#grid tbody tr")).to_have_count(1)
    p("#search").fill("Supervisor")
    expect(p("#grid tbody tr")).to_have_count(1)
    p("#search").fill("")
    assert page.evaluate("fixture.channels.length") == 0
    current = page.evaluate("new Date().toLocaleDateString('sv-SE').slice(0,7)")
    previous = "2027-02" if current != "2027-02" else "2027-01"
    expect(p("#month")).to_have_value(current)
    p("#month").evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))}",previous)
    expect(p("#grid th[data-date]").first).to_have_attribute("data-date",previous+"-01")
    page.evaluate("value => localStorage.setItem('mj-month',value)",previous)
    page.reload()
    p("#companyChoices .company-choice").first.click()
    expect(p("#month")).to_have_value(current)
    expect(p("#status")).to_contain_text(re.compile("Attendance updated|Last synced"))
    assert page.evaluate("localStorage.getItem('mj-month')") is None
    for width in [320,360,390,430,1280]:
        page.set_viewport_size({"width": width, "height": 850})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"overflow at {width}"
        assert p("#grid").bounding_box()["height"] > 50
        if width < 600:
            assert page.evaluate("grid.getBoundingClientRect().bottom <= document.querySelector('.register-footer').getBoundingClientRect().top + 1")
    p("#weekView").select_option("2")
    assert p("#grid th[data-date]").count() == 7
    p("#today").click()
    expect(p("#grid th.today[data-date]")).to_have_count(1)
    p("#registerView").click()
    expect(p("#grid")).to_have_class(re.compile('summary-view'))
    p("#registerView").click()
    p("#more summary").click()
    p("#theme").select_option("dark")
    expect(p("html")).to_have_attribute("data-theme","dark")
    p("#more summary").click()
    p("#weekView").select_option("0")
    p("#attendanceFilter").select_option("ot")
    expect(p("#grid tbody tr")).to_have_count(1)
    p("#grid .guard-link").first.click()
    p("#shareWhatsApp").click()
    assert "Duty%3A%201" in page.evaluate("fixture.shared")
    p("#report .calendar-day").first.click()
    expect(p("#dayDetail")).to_contain_text("Overtime")
    p("#remember").click()
    p("#closeReport").click()
    p("#myAttendance").click()
    expect(p("#report")).to_be_visible()
    p("#closeReport").click()
    p("#attendanceFilter").select_option("all")
    page.evaluate("fixture.delay['2024-02']=500")
    p("#month").evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))}","2024-02")
    expect(p("#grid tbody tr")).to_have_count(0)
    p("#month").evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))}","2025-04")
    p("#changePublicCompany").click()
    p("#companyChoices .company-choice").filter(has_text="Site B").click()
    expect(p("#grid tbody tr").first).to_contain_text("B Training")
    page.wait_for_timeout(550)
    assert p("#grid th[data-date]").count() == 30
    expect(p("#grid tbody tr").first).to_contain_text("B Training")
    p("#admin").click()
    p("#email").fill("fixture")
    p("#password").fill("synthetic-only")
    p("#signIn").click()
    if p("#adminHome").is_visible(): p("#adminSites button").first.click()
    expect(p("#status")).to_contain_text(re.compile("Attendance updated|Last synced"))
    assert page.evaluate("fixture.channels.map(c=>c.filters.map(f=>f.filter))") == [["location_id=eq.A"] * 4]
    assert page.evaluate("fixture.channels[0].filters.map(f=>f.event)") == ["INSERT","UPDATE","INSERT","UPDATE"]
    p("#dailyEntry").click()
    p("#dailyClassicToggle").click()
    p("#dailyRows .daily-choice").first.click()
    before = page.evaluate("fixture.reads")
    page.evaluate("window.dispatchEvent(new Event('online')); document.dispatchEvent(new Event('visibilitychange')); fixture.channels.forEach(c => c.notify())")
    page.wait_for_timeout(650)
    assert page.evaluate("fixture.reads") == before
    expect(p("#dailySave")).to_be_enabled()
    page.evaluate("document.querySelector('#applyUpdate').click()")
    expect(p("#updateMessage")).to_contain_text("Finish your current edit")
    expect(p("#dailyDialog")).to_be_visible()
    p("#dailyClose").click()
    p("#more summary").click()
    p("#bulkAttendance").click()
    p("#cellBody input[type=date]").nth(1).fill("2025-04-01")
    page.get_by_role("button",name="Preview and save").click()
    expect(p("#status")).to_have_text("Bulk attendance saved")
    if p("#more").get_attribute("open") is not None: p("#more summary").click()
    expect(p("#stats b").nth(1)).to_have_text("3")
    p("#undo").click()
    expect(p("#stats b").nth(1)).to_have_text("0")
    p("#redo").click()
    expect(p("#stats b").nth(1)).to_have_text("3")

    # Production uses the existing Daily attendance entry; missingNotice exists only in staging.
    p("#dailyEntry").click()
    p("#dailyDate").fill("2025-04-01")
    expect(p("#dailyDate")).to_have_value("2025-04-01")
    p("#dailyClose").click()
    p("#grid .guard-link").first.click()
    p("#report .calendar-day").first.click()
    page.on("dialog",lambda dialog: dialog.accept("Check the night shift") if dialog.type == "prompt" else dialog.accept())
    p("#personalActions .personal-more summary").click()
    p("#mistake").click()
    p("#closeReport").click()
    p("#siteReports").click()
    expect(p("#reportCenterBody")).to_contain_text("Check the night shift")
    page.get_by_role("button",name="Resolve",exact=True).click()
    expect(p("#reportCenterBody")).to_contain_text("No pending corrections")
    p("#closeReportCenter").click()
    p("#logout").click()
    expect(p("#companyDirectory")).to_be_visible()
    expect(p("#grid tbody tr")).to_have_count(0)
    p("#admin").click()
    p("#password").fill("synthetic-only")
    p("#signIn").click()
    expect(p("#siteName")).to_contain_text("Site A")
    p("#logout").click()
    expect(p("#companyDirectory")).to_be_visible()
    expect(p("#grid tbody tr")).to_have_count(0)
    page.evaluate("fixture.allowed = [fixture.allowed[1]]")
    p("#admin").click()
    p("#password").fill("synthetic-only")
    p("#signIn").click()
    expect(p("#siteName")).to_contain_text("Site B")
    assert page.evaluate("fixture.channels.map(c=>c.filters.map(f=>f.filter))") == [["location_id=eq.B"] * 4]
    p("#backSites").click()
    assert page.evaluate("fixture.channels.length") == 0
    # Virtual time: real human inactivity policy, no real credentials.
    page.clock.fast_forward(29*60*1000+1000)
    expect(p('#idleWarning')).to_be_visible()
    p('#idleStay').click()
    expect(p('#idleWarning')).to_be_hidden()
    page.clock.fast_forward(30*60*1000+1000)
    expect(p('#login')).to_be_visible()
    expect(p('#loginError')).to_contain_text('Session expired')
    expect(p('#adminHome')).to_be_hidden()
    expect(p('#idleWarning')).to_be_hidden()
    assert page.evaluate("localStorage.getItem('mj-admin-activity-v1-training-account')") == '0'
    p('#cancelLogin').click()
    expect(p('#companyDirectory')).to_be_visible()
    expect(p('#companyChoices .company-choice')).to_have_count(2)
    p('#admin').click()
    p('#password').fill('synthetic-only')
    p('#signIn').click()
    expect(p('#siteName')).to_contain_text('Site B')
    page.emulate_media(reduced_motion="reduce")
    assert page.locator(".loading-shimmer i").first.evaluate("e=>getComputedStyle(e).animationName") == "none"
    assert page.locator(".loading-ring").evaluate("e=>getComputedStyle(e,'::before').animationName") == "none"

def run_staging(page):
    p=page.locator
    expect(p('#adminHome')).to_be_visible()
    page.get_by_role('button',name='Training · Site A',exact=True).click()
    expect(p('#status')).to_contain_text(re.compile('Attendance updated|Last synced'))
    for width in [320,360,390,430,1280]:
        page.set_viewport_size({'width':width,'height':850})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),width
        p('#adminNavDuty').click()
        assert p('#dailyDialog').evaluate('e=>e.scrollWidth<=e.clientWidth'),width
        p('#dailyClose').click()
    p('#adminNavHome').click()
    expect(p('#adminToday')).to_contain_text('Pending')
    p('#homeDuty').click()
    p('#dailyDate').fill(p('#dailyDate').input_value()[:8]+'01')
    row=p('#dailyRows .daily-row').first
    row.get_by_role('button',name='Night',exact=True).click()
    expect(p('#dailyStatus')).to_have_text('All changes saved')
    row.get_by_role('button',name='OT',exact=True).click()
    expect(p('#dailyStatus')).to_have_text('All changes saved')
    expect(row).to_contain_text('Night duty + Day OT')
    p('#dailyUndo').click()
    expect(row).to_contain_text('Night duty')
    p('#dailyPending').check()
    expect(p('#dailyRows .daily-row:visible')).to_have_count(2)
    p('#dailyPending').uncheck()
    p('#dailyAllDay').click()
    expect(p('#dailyStatus')).to_have_text('All changes saved')
    row.get_by_role('button',name='OT',exact=True).click()
    expect(p('#dailyStatus')).to_have_text('All changes saved')
    expect(row).to_contain_text('Day duty + Night OT')
    day=p('#dailyDate').input_value()
    # Use adjacent dates inside the current month; no clock-dependent previous-month fixture.
    p('#dailyDate').fill(day[:8]+'02')
    p('#dailyCopy').click()
    expect(p('#dailyStatus')).to_have_text('All changes saved')
    p('#dailyAuto').uncheck()
    row.get_by_role('button',name='Clear',exact=True).click()
    expect(p('#dailyStatus')).to_contain_text('pending change')
    page.evaluate("fixture.failWrite=true")
    p('#dailySave').click()
    expect(p('#dailyStatus')).to_contain_text('Not saved')
    expect(row).to_contain_text('Not marked')
    page.evaluate("fixture.failWrite=false")
    p('#dailySave').click()
    expect(p('#dailyStatus')).to_have_text('All changes saved')
    p('#dailyClose').click()
    p('#adminNavGuards').click()
    expect(p('#guardManagerBody')).to_contain_text('Page 1 of 1')
    p('#closeGuardManager').click()
    p('#logout').click()
    expect(p('#adminMobileNav')).to_be_hidden()
    print('Staging mobile daily entry passed: viewport fit, OT directions, autosave, undo, pending filter, bulk, copy, failed-save retention and logout (synthetic transport).')


def run_admin_v2(page):
    p=page.locator
    expect(p("#companyDirectory")).to_be_visible()
    p("#admin").click()
    p("#email").fill("fixture")
    p("#password").fill("synthetic-only")
    p("#signIn").click()
    expect(p("#adminHome")).to_be_visible()
    p("#adminSites button").first.click()
    expect(p("#status")).to_contain_text(re.compile("Attendance updated|Last synced"))
    for width in [320,360,390,430,768,1280,1440]:
        page.set_viewport_size({"width":width,"height":650})
        p("#adminNavDuty").click()
        expect(p("#dailySimpleToggle")).to_have_attribute("aria-pressed","true")
        expect(p("#dailyQuickPanel")).to_be_hidden()
        simple_row=p("#dailyRows .daily-row").first
        expect(simple_row.locator(".daily-simple-choice")).to_be_visible()
        expect(simple_row.locator(":scope > .daily-identity")).to_be_visible()
        expect(simple_row.locator(":scope > .daily-controls")).to_be_hidden()
        expect(simple_row.locator(":scope > .daily-quick-apply")).to_be_hidden()
        p("#dailyDialog .daily-options summary").click()
        expect(p("#dailyAuto")).not_to_be_checked()
        p("#dailyDialog .daily-options summary").click()
        assert simple_row.evaluate("""e=>{const r=e.getBoundingClientRect(),n=e.querySelector(':scope > .daily-identity').getBoundingClientRect(),s=e.querySelector('select').getBoundingClientRect();return n.width>90&&s.width>105&&s.left>=n.right-1&&s.right<=r.right+1&&s.height>=44}"""),width
        sizes=p("#dailyDialog").evaluate("""e=>({viewport:innerHeight,dialog:e.clientHeight,roster:e.querySelector('#dailyRows').clientHeight,children:[...e.children].map(x=>[x.id||x.className,Math.round(x.getBoundingClientRect().height),getComputedStyle(x).marginTop,getComputedStyle(x).marginBottom])})""")
        assert sizes["roster"]>=sizes["viewport"]*.50,(width,sizes)
        p("#dailyQuickToggle").click()
        expect(p("#dailyQuickPanel")).to_be_visible()
        expect(simple_row.locator(".daily-simple-choice")).to_be_hidden()
        # Regression: the old row controls were still displayed despite hidden attributes.
        row = p("#dailyRows .daily-row").first
        expect(row.locator(":scope > .daily-controls")).to_be_hidden()
        expect(row.locator(":scope > .daily-identity")).to_be_hidden()
        expect(row.locator(":scope > .daily-select-guard")).to_be_hidden()
        expect(row.locator(":scope > .daily-quick-apply")).to_be_visible()
        expect(p("#dailyBulkActions")).to_be_hidden()
        assert row.locator(".daily-quick-apply").evaluate("e=>e.getBoundingClientRect().width>e.parentElement.clientWidth*.9"),width
        p("#dailyBulkToggle").click()
        expect(p("#dailyBulkActions")).to_be_visible()
        expect(row.locator(":scope > .daily-select-guard")).to_be_visible()
        assert row.evaluate("""e=>{const r=e.getBoundingClientRect(),c=e.querySelector('.daily-select-guard').getBoundingClientRect(),b=e.querySelector('.daily-quick-apply').getBoundingClientRect();return b.width>r.width*.7&&b.left>=c.right-1&&b.right<=r.right+1&&Math.abs(b.top+b.height/2-c.top-c.height/2)<3}"""), f"quick grid broken at {width}"
        assert row.locator(".daily-quick-apply strong").evaluate("e=>e.getBoundingClientRect().width>100"),width
        assert p("#dailyDialog").evaluate("e=>e.scrollWidth<=e.clientWidth+1"),width
        assert p("#dailyRows").evaluate("e=>e.clientHeight>30"),width
        expect(p("#dailySave")).to_be_visible()
        p("#dailyClassicToggle").click()
        expect(p("#dailyQuickPanel")).to_be_hidden()
        expect(row.locator(":scope > .daily-quick-apply")).to_be_hidden()
        expect(row.locator(":scope > .daily-select-guard")).to_be_hidden()
        expect(row.locator(":scope > .daily-identity")).to_be_visible()
        expect(row.locator(":scope > .daily-controls")).to_be_visible()
        expect(p("#dailyRows .daily-choice").first).to_be_visible()
        assert row.locator(".daily-controls").evaluate("e=>e.getBoundingClientRect().width>=150"),width
        p("#dailyQuickToggle").click()
        expect(row.locator(":scope > .daily-controls")).to_be_hidden()
        expect(row.locator(":scope > .daily-quick-apply")).to_be_visible()
        p("#dailyClose").click()
    page.set_viewport_size({"width":390,"height":850})
    p("#dailyEntry").click()
    p("#dailyDate").fill(p("#dailyDate").input_value()[:8]+"01")
    p("#dailyDialog .daily-options summary").click()
    p("#dailyAuto").uncheck()
    p("#dailyDialog .daily-options summary").click()
    rows=p("#dailyRows .daily-row")
    expect(rows).to_have_count(3)
    # Simple default: a duty selector updates only its own guard, never writes until Save.
    first=rows.nth(0).locator(".daily-simple-choice")
    second=rows.nth(1).locator(".daily-simple-choice")
    before_writes=page.evaluate("fixture.writes")
    # Editing one row must not rewrite untouched guard rows.
    page.evaluate("""()=>{window.untouchedDutyMutations=0;window.dutyObserver=new MutationObserver(m=>window.untouchedDutyMutations+=m.length);window.dutyObserver.observe(document.querySelectorAll('#dailyRows .daily-row')[1],{attributes:true,childList:true,subtree:true,characterData:true})}""")
    first.select_option("NO")
    expect(rows.nth(0).locator(":scope > .daily-identity")).to_contain_text("Night duty + Day OT")
    assert page.evaluate("window.untouchedDutyMutations")==0
    page.evaluate("window.dutyObserver.disconnect()")
    expect(second).to_have_value("C")
    second.select_option("DO")
    expect(rows.nth(1).locator(":scope > .daily-identity")).to_contain_text("Day duty + Night OT")
    expect(p("#dailySave")).to_be_enabled()
    page.wait_for_timeout(800)
    assert page.evaluate("fixture.writes")==before_writes
    p("#dailyUndo").click()
    expect(second).to_have_value("C")
    p("#dailyUndo").click()
    expect(first).to_have_value("C")
    p("#dailyQuickToggle").click()
    p("#dailyMode").select_option("NO")
    rows.nth(0).locator(".daily-quick-apply").click()
    expect(rows.nth(0).locator(".daily-mark-status")).to_have_text("Night duty + Day OT")
    p("#dailyBulkToggle").click()
    p("#dailyMode").select_option("DO")
    rows.nth(1).locator(".daily-quick-apply").click()
    expect(rows.nth(1).locator(".daily-mark-status")).to_have_text("Not marked")
    expect(rows.nth(1).locator(".daily-select-guard input")).to_be_checked()
    p("#dailyApplySelected").click()
    expect(rows.nth(1).locator(".daily-mark-status")).to_have_text("Day duty + Night OT")
    p("#dailyUndo").click()
    expect(rows.nth(1).locator(".daily-mark-status")).to_have_text("Not marked")
    p("#dailyMode").select_option("D")
    p("#dailyApplyPending").click()
    expect(rows.nth(0).locator(".daily-mark-status")).to_have_text("Night duty + Day OT")
    expect(rows.nth(1).locator(".daily-mark-status")).to_have_text("Day duty")
    expect(rows.nth(2).locator(".daily-mark-status")).to_have_text("Day duty")
    p("#dailySearch").fill("MJ-00000001")
    expect(p("#dailyRows .daily-row:visible")).to_have_count(1)
    p("#dailySearch").fill("")
    p("#dailyDialog .daily-options summary").click()
    p("#dailyPending").check()
    expect(p("#dailyRows .daily-row:visible")).to_have_count(0)
    p("#dailyPending").uncheck()
    p("#dailyDialog .daily-options summary").click()
    page.evaluate("fixture.failWrite=true")
    p("#dailySave").click()
    expect(p("#dailyStatus")).to_contain_text("Not saved")
    expect(rows.nth(0).locator(".daily-mark-status")).to_have_text("Night duty + Day OT")
    page.evaluate("fixture.failWrite=false")
    p("#dailySave").click()
    expect(p("#dailyStatus")).to_have_text("All changes saved")
    p("#dailyClose").click()
    p("#dailyEntry").click()
    p("#dailyDate").fill(p("#dailyDate").input_value()[:8]+"01")
    expect(rows.nth(0).locator(".daily-simple-choice")).to_have_value("NO")
    p("#dailyQuickToggle").click()
    expect(rows.nth(0).locator(".daily-mark-status")).to_have_text("Night duty + Day OT")
    # Copy must not replace a marked guard unless explicitly opted in.
    p("#dailyDate").fill(p("#dailyDate").input_value()[:8]+"02")
    p("#dailyMode").select_option("A")
    rows.nth(0).locator(".daily-quick-apply").click()
    p("#dailyBulkToggle").click()
    p("#dailyMode").select_option("N")
    page.evaluate("window.confirm=()=>false")
    p("#dailyApplyPending").click()
    expect(rows.nth(1).locator(".daily-mark-status")).to_have_text("Not marked")
    page.evaluate("window.confirm=()=>true")
    p("#dailyDialog .daily-options summary").click()
    p("#dailyCopy").click()
    expect(rows.nth(0).locator(".daily-mark-status")).to_have_text("Absent")
    expect(rows.nth(1).locator(".daily-mark-status")).to_have_text("Day duty")
    expect(rows.nth(2).locator(".daily-mark-status")).to_have_text("Day duty")
    p("#dailyCopyReplace").check()
    p("#dailyCopy").click()
    expect(rows.nth(0).locator(".daily-mark-status")).to_have_text("Night duty + Day OT")
    p("#dailyDialog .daily-options summary").click()
    p("#dailySave").click()
    expect(p("#dailyStatus")).to_have_text("All changes saved")
    p("#dailyClose").click()
    p("#adminNavHome").click()
    expect(p("#adminDashboardTitle")).to_have_text("Admin workspace")
    expect(p("#adminShiftSummary")).to_contain_text("OT")
    p("#adminDashboardClose").click()
    p("#logout").click()
    expect(p("#companyDirectory")).to_be_visible()
    print("Admin V2 synthetic viewport, quick mode, bulk safety, undo, search and failed save recovery passed")

def run_owner(page, url):
    page.goto(url + "/version.json")
    page.set_content('<main id="ownerTest"></main>')
    page.evaluate("""async () => {
      const calls=[];
      const site={id:'site-A',name:'Plant A',company_id:'company-A',active:true,public_attendance:true,day_target:5,night_target:4};
      const admin={id:'admin-A',display_name:'Training Admin',username:'training',active:true,location_memberships:[{location_id:'site-A',active:true,can_attendance:true,can_guards:true,can_corrections:true}]};
      const company={id:'company-A',name:'Training',active:true};window.ownerFixture={calls,company,deleteMode:'error',releaseDelete:null,deleted:false};
      window.confirm=()=>true;
      const db={rpc:async(name,args)=>{if(name!=='mj_set_admin_archive')throw Error('Unexpected RPC');admin.active=!args.p_archive;site.active=!args.p_archive;site.archived_with_admin=args.p_archive;calls.push({action:name,archive:args.p_archive});return {data:{ok:true},error:null}},auth:{getSession:async()=>({data:{session:{access_token:'fixture'}}})},from(table){return {select(){return this},update(v){this.changes=v;return this},eq(){return this},single(){Object.assign(company,this.changes);return Promise.resolve({data:company,error:null})},order(){return Promise.resolve({data:window.ownerFixture.deleted?[]:table==='companies'?[company]:[site],error:null})}}},functions:{invoke:async(_, {body})=>{calls.push({action:body.action,id:body.id,username:body.username});if(body.action==='delete_empty_company'){await new Promise(r=>window.ownerFixture.releaseDelete=r);if(window.ownerFixture.deleteMode==='error')return {data:{error:'Company contains records'},error:null};window.ownerFixture.deleted=true;return {data:{ok:true},error:null}}const data=body.action==='list'?{admins:[admin]}:body.action==='dashboard'?{sites:[{...site,company:'Training',plant:'Plant A',guards:3,day_present:2,night_present:1,overtime:1}],activity:[...Array.from({length:12},(_,i)=>({company:'Training',plant:'Plant A',actor:'Training Admin',operation:'UPDATE',changed_at:'2026-12-10T08:00:00Z'})),{company:'Other company',plant:'Plant B',actor:'Other admin',operation:'INSERT',changed_at:'2026-12-10T08:00:00Z'}]}:body.action==='recovery_list'?{data:[{date:'2026-12-10',raw_bytes:1024}]}:{ok:true};return {data,error:null}}}};
      const {mountOwner}=await import('/owner.js');
      const create=document.createElement;let inputs=0;document.createElement=function(tag,...args){if(tag==='input')inputs++;return create.call(this,tag,...args)};try{await mountOwner(db,document.querySelector('#ownerTest'))}finally{document.createElement=create};window.ownerFixture.initialInputs=inputs;
    }""")
    expect(page.get_by_text('Today’s overview')).to_be_visible()
    assert page.evaluate('ownerFixture.initialInputs')==0, 'Hidden management forms must not be constructed on overview'
    expect(page.get_by_text('Training · Plant A',exact=True)).to_be_visible()
    history=page.locator('.owner-activity')
    assert not history.evaluate("e=>e.open")
    expect(history.locator('.owner-activity-row')).to_have_count(0)
    history.locator('summary').click()
    expect(history.locator('.owner-activity-row')).to_have_count(8)
    history.get_by_role('button',name='Show more').click()
    expect(history.locator('.owner-activity-row')).to_have_count(13)
    history.get_by_label('Filter activity by company').select_option('Other company')
    expect(history.locator('.owner-activity-row')).to_have_count(1)
    history.locator('summary').click()
    expect(history.locator('.owner-activity-row')).to_have_count(0)
    page.get_by_role('button',name='View activity for Training · Plant A').click()
    expect(history.locator('.owner-activity-count')).to_contain_text('Showing 8 of 12')
    expect(history.locator('.owner-activity-row')).to_have_count(8)
    history.locator('summary').click()
    expect(history.locator('.owner-activity-row')).to_have_count(0)
    page.get_by_role('button',name='Admins',exact=True).click()
    page.get_by_text('Manage Admin',exact=True).click()
    page.get_by_text('Replace Admin',exact=True).click()
    replacement=page.locator('details').filter(has=page.locator('summary',has_text='Replace Admin')).last
    replacement.get_by_text('Generate password',exact=True).click()
    assert len(replacement.locator('input[autocomplete="new-password"]').input_value()) >= 12
    replacement.get_by_label('New user ID').fill('new_training')
    replacement.get_by_role('button',name='Save',exact=True).click()
    expect(page.get_by_text('Saved successfully')).to_be_visible()
    assert page.evaluate("ownerFixture.calls.some(c=>c.action==='replace_admin'&&c.username==='new_training')")
    page.get_by_role('button',name='Move to archive').click()
    expect(page.get_by_text('No active admins.')).to_be_visible()
    page.get_by_role('button',name='Archive (1)',exact=True).click()
    expect(page.get_by_text('Archived · login disabled',exact=False)).to_be_visible()
    expect(page.get_by_role('button',name='Restore admin')).to_be_visible()
    page.get_by_role('button',name='Restore admin').click()
    expect(page.get_by_text('Archive is empty.')).to_be_visible()
    page.get_by_role('button',name='Active (1)',exact=True).click()
    expect(page.get_by_role('button',name='Move to archive')).to_be_visible()
    assert page.evaluate("ownerFixture.calls.some(c=>c.action==='mj_set_admin_archive'&&c.archive===true)")
    page.get_by_role('button',name='Manage Data',exact=True).click()
    expect(page.get_by_text('Daily encrypted recovery snapshots')).to_be_visible()
    company=page.locator('.company-management')
    page.evaluate("window.prompt=()=> 'Renamed training'")
    company.get_by_role('button',name='Edit company name').click()
    expect(company.get_by_text('Renamed training',exact=True)).to_be_visible()
    company.get_by_role('button',name='Move to archive').click()
    expect(company).to_have_count(0)
    page.get_by_role('button',name='Archive (1)',exact=True).click()
    expect(company.get_by_text('Archived · hidden from website',exact=False)).to_be_visible()
    company.get_by_text('Permanently delete company',exact=True).click()
    company.get_by_label('Super Admin password').fill('fixture-password')
    with page.expect_download():
        company.get_by_role('button',name='Delete permanently').click()
    expect(company.get_by_role('button',name='Working…')).to_be_disabled()
    page.wait_for_function("!!ownerFixture.releaseDelete")
    page.evaluate("ownerFixture.releaseDelete()")
    expect(company.locator('.owner-action-result')).to_contain_text('Company contains records')
    page.evaluate("ownerFixture.deleteMode='success';ownerFixture.releaseDelete=null")
    company.get_by_label('Super Admin password').fill('fixture-password')
    with page.expect_download():
        company.get_by_role('button',name='Delete permanently').click()
    page.wait_for_function("!!ownerFixture.releaseDelete")
    page.evaluate("ownerFixture.releaseDelete()")
    expect(company).to_have_count(0)
    expect(page.locator('#mj-operation-feedback')).to_contain_text('Deleted successfully')
    print('Synthetic Super Admin dashboard, password generation, replacement and recovery list passed')

def run_owner_requests(page, url):
    page.goto(url + "/version.json")
    page.set_content('<main id="requestTest"></main>')
    page.evaluate("""async () => {
      const sites=[{id:'a',name:'Plant A',company_id:'c1',companies:{name:'Company A'}},{id:'b',name:'Plant B',company_id:'c2',companies:{name:'Company B'}}];
      const expected_state={day_status:null,night_status:null,ot_shift:'night'};
      const rows=[{id:'r1',request_batch:'batch1',location_id:'a',duty_date:'2026-11-15',requested_mark:'night',expected_state,status:'pending',guards:{name:'Training Guard A'}},{id:'r2',request_batch:'batch2',location_id:'b',duty_date:'2026-12-10',requested_mark:'day',expected_state,status:'pending',guards:{name:'Training Guard B'}}];
      const calls=[],reviews=[];window.requestFixture={calls,reviews,rows};window.confirm=()=>true;
      const db={from(table){let result=table==='locations'?[...sites]:[...rows];const q={select(){return q},eq(k,v){result=result.filter(x=>x[k]===v);return q},in(k,v){result=result.filter(x=>v.includes(x[k]));return q},gte(k,v){result=result.filter(x=>x[k]>=v);return q},lte(k,v){result=result.filter(x=>x[k]<=v);return q},order(){return q},range(){return Promise.resolve({data:result,error:null})}};return q},
      rpc:async(name,args)=>{calls.push({name,args});for(const c of args.p_changes){const row=rows.find(x=>x.id===c.id);row.status=args.p_approve?'resolved':'rejected'}return {data:args.p_changes.length,error:null}}};
      const {reports}=await import('/reports.js');await reports(db,document.querySelector('#requestTest'),null,'2026-12',true,async approved=>reviews.push(approved));
    }""")
    expect(page.get_by_label('All months')).to_be_checked()
    expect(page.get_by_text('Duty requests · 2 pending')).to_be_visible()
    old=page.locator('.mj-request-review').filter(has_text='Training Guard A')
    new=page.locator('.mj-request-review').filter(has_text='Training Guard B')
    expect(old.get_by_text('Company A / Plant A',exact=False)).to_be_visible()
    expect(new.get_by_text('Company B / Plant B',exact=False)).to_be_visible()
    old.get_by_role('button',name='Approve 1').click()
    expect(page.get_by_text('Duty requests · 1 pending')).to_be_visible()
    new.get_by_role('button',name='Reject 1').click()
    expect(page.get_by_text('No pending corrections for this selection.')).to_be_visible()
    assert page.evaluate("JSON.stringify(requestFixture.reviews)")== '[true,false]'
    assert page.evaluate("requestFixture.calls.length")==2
    print('Super Admin all-month cross-location inbox and review callbacks passed')

def main():
    httpd = ThreadingHTTPServer(("127.0.0.1",0),partial(QuietHandler,directory=str(ROOT)))
    Thread(target=httpd.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),args=['--no-sandbox'])
            page = browser.new_page(service_workers='block')
            errors = []
            page.on("pageerror",lambda error: errors.append(str(error)))
            page.route("https://esm.sh/@supabase/supabase-js@*",lambda route:route.fulfill(path=ROOT/'tests/browser-client.js',content_type="application/javascript",headers={"access-control-allow-origin":"*"}))
            page.route("**/version.json",lambda r:r.fulfill(json={"version":"fixture-update"}))
            page.route("**/index.html?_check=*",lambda r:r.fulfill(content_type="text/html",body='<script type="module" src="./app.js?v=20991231-99"></script>'))
            page.clock.install()
            page.goto(f"http://127.0.0.1:{httpd.server_port}/")
            run(page)
            page.goto(f"http://127.0.0.1:{httpd.server_port}/staging/")
            expect(page.get_by_text("STAGING — TEST DATA ONLY")).to_be_visible()
            expect(page.locator("#status")).to_contain_text(re.compile("Attendance updated|Last synced"))
            # This handler is installed after the module reads its version.
            expect(page.locator("#updateNotice")).to_be_visible()
            page.goto(f"http://127.0.0.1:{httpd.server_port}/staging/?qa-admin")
            run_staging(page)
            assert not errors, errors
            admin_v2_page=browser.new_page(service_workers='block')
            admin_v2_errors=[]
            admin_v2_page.on("pageerror",lambda error:admin_v2_errors.append(str(error)))
            admin_v2_page.route("https://esm.sh/@supabase/supabase-js@*",lambda route:route.fulfill(path=ROOT/'tests/browser-client.js',content_type="application/javascript",headers={"access-control-allow-origin":"*"}))
            admin_v2_page.goto(f"http://127.0.0.1:{httpd.server_port}/")
            run_admin_v2(admin_v2_page)
            assert not admin_v2_errors, admin_v2_errors
            admin_v2_page.close()
            owner_page=browser.new_page(service_workers='block')
            run_owner(owner_page,f'http://127.0.0.1:{httpd.server_port}')
            owner_page.close()
            request_page=browser.new_page(service_workers='block')
            run_owner_requests(request_page,f'http://127.0.0.1:{httpd.server_port}')
            request_page.close()
            browser.close()
            print("Chromium regression passed at 320, 360, 390, 430 and 1280px with synthetic public and admin data.")
    finally:
        httpd.shutdown()
if __name__ == "__main__":
    main()
