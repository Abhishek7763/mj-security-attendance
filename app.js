import {requestChanges} from './duty-requests.mjs?v=95';
import {feedback,clearFeedback} from './feedback.mjs?v=88';
import {mountSalary} from './salary-profile.mjs?v=20261212-88';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.89.0';
import {describeShift} from './manpower.mjs';
import {matchingGuards,dutyDetails,fitPercent,isNewerBuild,canKeepPublicSnapshot} from './viewer-experience.mjs?v=20261206-54';
const client=createClient('https://crynwkavvdkjlafpssvh.supabase.co','sb_publishable_HvYuo2e7qXrNz-UISmArPA_gx4jMp12');
const $=id=>document.getElementById(id);const viewerControlHomes=new Map();let demoMode=false,autoDemo=true;let guards=[],records=new Map(),role='',busy=false,epoch=0;
let sessionGeneration=0,accountId='',siteId=null,siteLabel='',siteTargets={};const editor=()=>!!siteId&&['owner','super_admin','location_admin'].includes(role);const owner=()=>['owner','super_admin'].includes(role);let locked=false;let selected=null, picks=new Map(), undoStack=[], redoStack=[];let publicLastSync=0,publicStale=false;let loadedMonth='',loadFailed=false,lastSignature='';function resetOpeningMonth(){const month=localToday().slice(0,7),field=$('month');field.defaultValue=month;field.value=month;try{localStorage.removeItem('mj-month');sessionStorage.removeItem('mj-month')}catch{}return month}resetOpeningMonth();
function status(s){const node=$('status');if(s.startsWith('Attendance updated · '))s=s.replace('Attendance updated · ','Last synced · ');else if(s==='Read-only attendance')s+=' · Last synced '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});if(node.textContent!==s)node.textContent=s}function working(v){busy=v;$('grid').setAttribute('aria-busy',String(v));$('status').classList.toggle('busy',v);$('loadingPanel').hidden=!(v&&!guards.length);render()}
function days(){const value=$('month').value;if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(value))return 0;const [y,m]=value.split('-').map(Number);return new Date(y,m,0).getDate()}
function date(d){return $('month').value+'-'+String(d).padStart(2,'0')}
function rec(g,d){return records.get(g.id+'|'+date(d))||{}}
function counts(g){let n=0,o=0;const last=days();for(let d=1;d<=last;d++){const r=rec(g,d),a=r.day_status==='P',b=r.night_status==='P';n+=Number(a||b);o+=Number(a&&b)}return[n,o,n+o]}
function updateStats(values) {
  const stats = $('stats');
  ['Guards','Duty','OT','Total'].forEach((label,index) => {
    let number = stats.children[index]?.querySelector('b');
    if (!number) {
      const cell = el('div',label);
      number = el('b','');
      cell.append(number);
      stats.append(cell);
    }
    const text = String(values[index]);
    if (number.textContent === text) return;
    number.textContent = text;
    if (guards.length<200&&typeof number.animate==='function'&&!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      number.animate([{opacity:0.55},{opacity:1}],{duration:180});
    }
  });
}
function el(tag,txt,cls){const e=document.createElement(tag);e.textContent=txt;if(cls)e.className=cls;return e}
const guardNameOrder=new Intl.Collator('en',{sensitivity:'base',numeric:true});let tableContext='',registerGuards=new Map(),publicReadController=null,profileController=null;
function changeText(node,value){value=String(value);if(node.textContent!==value)node.textContent=value}
function changeClass(node,value){if(node.className!==value)node.className=value}
function bulkPicking(){return editor()&&!demoMode&&$('multi').checked}
function render(){renderAdminSummary();renderViewerHome();guards.sort((a,b)=>guardNameOrder.compare(a.name.trim(),b.name.trim())||String(a.id).localeCompare(String(b.id)));const ds=days(),visibleDays=registerDays(ds),single=singleDayActive(),dateKeys=Array.from({length:ds},(_,i)=>date(i+1)),tot=[0,0,0],edit=editor()&&!busy&&!demoMode&&!locked;const totalsByGuard=new Map(),strength=Array.from({length:ds},()=>[0,0]),monthRecords=new Map();for(const g of guards){let duty=0,ot=0;const prefix=g.id+'|',daily=new Array(ds);for(let i=0;i<ds;i++){const r=records.get(prefix+dateKeys[i]);daily[i]=r;const d=r?.day_status==='P',n=r?.night_status==='P';duty+=Number(d||n);ot+=Number(d&&n);if(!single||activeOnReadDate(g,dateKeys[i])){strength[i][0]+=Number(d);strength[i][1]+=Number(n)}}monthRecords.set(g.id,daily);const values=[duty,ot,duty+ot];totalsByGuard.set(g.id,values);tot[0]+=duty;tot[1]+=ot;tot[2]+=duty+ot}updateStats([guards.length,...tot]);const grid=$('grid'),todayKey=localToday();grid.classList.toggle('single-day-view',single);updateReadingTools(single,visibleDays);const context=JSON.stringify([single,accountId,role,siteId,publicSite,!!viewerToken,demoMode,$('month').value,visibleDays,todayKey]);let t=grid.querySelector('table');const reuse=!!t&&tableContext===context;
if(!reuse){t=el('table','');const h=t.createTHead(),r=h.insertRow(),r2=h.insertRow(),name=el('th','Guard name','name');name.rowSpan=2;const serial=el('th','#','serial');serial.rowSpan=2;const rankHeader=el('th','Rank','guard-rank');rankHeader.rowSpan=2;r.append(serial,rankHeader,name);for(const d of visibleDays){const c=el('th',d);c.colSpan=2;const dateKey=dateKeys[d-1];c.dataset.date=dateKey;c.dataset.day=d;const weekday=new Date(dateKey+'T12:00:00').getDay(),cls=dateKey===todayKey?'today':weekday===0?'sunday':'';c.dataset.weekday=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][weekday];c.title=dateKey+' · '+c.dataset.weekday;c.scope='colgroup';c.className=cls;r.append(c);for(const [shift,label,title] of [['day_status','D','Day shift'],['night_status','N','Night shift']]){const th=el('th',label,cls);th.dataset.day=d;th.dataset.shift=shift;th.dataset.today=String(dateKey===todayKey);th.title=title;th.scope='col';r2.append(th)}}for(const [i,s] of (single?['Duty','OT','Hours']:['Duty','OT','Total']).entries()){const c=el('th',s,'frozen-total ft'+i);c.rowSpan=2;r.append(c)}t.createTBody();const fr=t.createTFoot().insertRow();fr.append(el('td','Σ','serial strength'),el('td','','guard-rank strength'),el('td','Shift strength','name strength'));for(const d of visibleDays)for(const [i,value] of strength[d-1].entries()){const cell=el('td',value,'strength');cell.dataset.day=d;cell.dataset.shift=i===0?'day_status':'night_status';cell.dataset.today=String(dateKeys[d-1]===todayKey);fr.append(cell)}tot.forEach((v,i)=>fr.append(el('td',v,'strength frozen-total ft'+i)))}
const zoom=String(Number($('zoom').value)/100);if(t.style.zoom!==zoom)t.style.zoom=zoom;
const ownGuardId=!editor()&&!demoMode?remembered():null,multiMode=bulkPicking(),crossDay=!multiMode&&selected?.date?.slice(0,7)===$('month').value?Number(selected.date.slice(-2)):0,hasPicks=multiMode&&edit&&picks.size>0,body=t.tBodies[0],oldRows=new Map(Array.from(body.rows,row=>[row.dataset.guard,row])),matchedGuards=searchMatches($('search').value),matches=registerMatcher(visibleDays,matchedGuards);registerGuards=new Map();let cursor=body.firstElementChild,visibleCount=0;
for(const [index,g] of guards.entries()){if(!matches(g))continue;const id=String(g.id);registerGuards.set(id,g);let row=oldRows.get(id);if(row)oldRows.delete(id);else{row=el('tr','');row.dataset.guard=id;const nm=el('td','','name'),nb=el('button',g.name,'guard-link');nb.type='button';nm.append(nb);row.append(el('td',index+1,'serial'),el('td',g.rank||'–','guard-rank'),nm);for(const d of visibleDays)for(const shift of ['day_status','night_status']){const c=el('td','','slot');c.dataset.day=d;c.dataset.shift=shift;c.dataset.today=String(dateKeys[d-1]===todayKey);row.append(c)}for(let i=0;i<3;i++)row.append(el('td','','total frozen-total ft'+i))}
if(row!==cursor)body.insertBefore(row,cursor);cursor=row.nextElementSibling;visibleCount++;row.classList.toggle('selected-row',!multiMode&&selected?.id===g.id);row.classList.toggle('my-guard-row',ownGuardId!==null&&String(g.id)===String(ownGuardId));changeText(row.cells[0],index+1);changeText(row.cells[1],g.rank||'–');changeText(row.cells[2].firstElementChild,g.name);if(row.cells[2].firstElementChild.title!==g.name)row.cells[2].firstElementChild.title=g.name;
let pos=3;const daily=monthRecords.get(g.id);for(const d of visibleDays){const dayKey=dateKeys[d-1],record=daily[d-1],eligible=edit&&dayKey>=g.joined_on&&(!g.left_on||dayKey<=g.left_on);for(const shift of ['day_status','night_status']){const c=row.cells[pos++],v=record?.[shift],ot=v==='P'&&record.day_status==='P'&&record.night_status==='P'&&shift===(record.ot_shift==='day'?'day_status':'night_status');const chosen=!multiMode&&selected?.id===g.id&&selected?.date===dayKey&&selected?.shift===shift,picked=eligible&&hasPicks&&picks.has(g.id+'|'+dayKey+'|'+shift);changeText(c,ot?'O':v||'–');changeClass(c,'slot'+(ot?' o':v?' '+v.toLowerCase():'')+(chosen?' selected-cell':'')+(picked?' picked':'')+(d===crossDay?' read-cross':'') +(!multiMode&&c.classList.contains('mj-hover-column')?' mj-hover-column':''));if(eligible){if(c.tabIndex!==0)c.tabIndex=0}else if(c.hasAttribute('tabindex'))c.removeAttribute('tabindex')}}
for(const v of (single?[0,0,personalDay(g,visibleDays[0]).hours]:totalsByGuard.get(g.id)))changeText(row.cells[pos++],v)}
for(const row of oldRows.values())row.remove();
let footerIndex=3;const footer=t.tFoot.rows[0];for(const d of visibleDays)for(const value of strength[d-1])changeText(footer.cells[footerIndex++],value);for(const value of (single?[0,0,guards.reduce((n,g)=>n+personalDay(g,visibleDays[0]).hours,0)]:tot))changeText(footer.cells[footerIndex++],value);
if(!reuse){const x=grid.scrollLeft,y=grid.scrollTop;grid.replaceChildren(t);grid.scrollLeft=x;grid.scrollTop=y;tableContext=context}
grid.classList.toggle('multi-picking',multiMode);updateReadCross(true);updateEmpty(visibleCount);refreshMissing();updateTabs();updatePersonal(matchedGuards);if($('report').open&&!$('personalActions').hidden&&personal&&personal.month===$('month').value){const pg=guards.find(g=>g.id===personal.g.id);if(pg)openPersonal(pg);else $('report').close();}document.body.classList.toggle('owner-view',editor()&&!demoMode);document.querySelector('.selectionbar').hidden=!editor()||demoMode;$('lockState').hidden=demoMode||!locked;$('lockMonth').hidden=!editor()||!owner()||demoMode;$('lockMonth').disabled=busy;changeText($('lockMonth'),locked?'Unlock month':'Lock month');changeText($('lockState'),demoMode?'Sample':locked?'Finalized':'Open');$('history').hidden=!editor()||demoMode;$('entry').hidden=!editor()||demoMode;changeText($('pickCount'),picks.size+' selected');$('clearPicks').disabled=!picks.size;for(const id of ['applyP','applyA','applyClear','fill'])$(id).disabled=!edit||!multiMode||!picks.size;$('undo').disabled=!edit||!undoStack.length;$('redo').disabled=!edit||!redoStack.length;$('add').hidden=!editor()||demoMode;$('mark').hidden=true;$('add').disabled=!editor()||busy||demoMode;$('mark').disabled=!edit;$('month').disabled=busy;$('refresh').disabled=busy;$('export').disabled=busy}

function handleRegisterClick(event){const cell=event.target.closest('td'),row=cell?.closest('tr[data-guard]');if(!row||!$('grid').contains(row))return;const g=registerGuards.get(row.dataset.guard);if(!g)return;if(event.target.closest('.guard-link')){guardReport(g);return}if(!cell.classList.contains('slot')){if((!editor()||demoMode)&&(cell.classList.contains('serial')||cell.classList.contains('guard-rank')))highlightPublicRow(g,row);return}
const d=Number(cell.dataset.day),shift=cell.dataset.shift,dayKey=date(d),v=rec(g,d)[shift];if(!editor()||demoMode){highlightPublicRow(g,row,dayKey,shift);showCell(g,d);return}
const detail=g.name+' · '+dayKey+' · '+(shift==='day_status'?'Day':'Night')+' · '+(cell.textContent==='O'?'Overtime':v==='P'?'Present':v==='A'?'Absent':'Not marked');
const eligible=!busy&&!locked&&cell.tabIndex===0&&dayKey>=g.joined_on&&(!g.left_on||dayKey<=g.left_on);
if(bulkPicking()){
 if(!eligible)return;
 const key=g.id+'|'+dayKey+'|'+shift,wasPicked=picks.has(key);
 if(wasPicked)picks.delete(key);else picks.set(key,{g,d:dayKey,s:shift});
 selected=null;$('selection').textContent=detail+(wasPicked?' · Deselected':' · Selected');render();return;
}
selected={id:g.id,date:dayKey,shift};for(const c of $('grid').querySelectorAll('.selected-cell,.selected-row'))c.classList.remove('selected-cell','selected-row');cell.classList.add('selected-cell');row.classList.add('selected-row');updateReadCross();$('selection').textContent=detail;
if(eligible)openQuickDay(g,d)}
$('grid').addEventListener('click',handleRegisterClick);
$('grid').addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&event.target.matches('td.slot[tabindex="0"]')){event.preventDefault();event.target.click()}});

async function pages(make){let out=[];for(let i=0;;i+=500){const {data,error}=await make().range(i,i+499);if(error)throw error;out.push(...data);if(data.length<500)return out}}
function sample(){if(viewerToken||role)return;++epoch;publicPending=false;clearPublicRegister();$('loadingPanel').hidden=true;$('status').classList.remove('busy');$('grid').setAttribute('aria-busy','false');picks.clear();demoMode=true;guards=Array.from({length:17},(_,i)=>({id:'demo-'+i,name:'Demo Guard '+String(i+1).padStart(2,'0'),joined_on:date(1)}));records=new Map();for(let i=0;i<guards.length;i++)for(let d=1;d<=Math.min(days(),24);d++){let k=(i*7+d*3)%13;records.set(guards[i].id+'|'+date(d),{day_status:k<7?'P':k===12?'A':null,night_status:k>=7&&k<12||k===2?'P':null})}$('demoNotice').hidden=false;status('Sample attendance only');render()}
async function load({background=false}={}){if(viewerToken&&!role)return viewerLoad();if(!role&&!demoMode)return publicLoad();if(!siteId){if(!role&&(demoMode||autoDemo)&&!viewerToken)sample();else if(!role){guards=[];records.clear();render();status('Location access required')}return;}const requested=$('month').value;if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(requested)){++epoch;guards=[];records.clear();working(false);status('Choose a valid month');return}if(demoMode){sample();return;}const scope=siteId;const token=++epoch;const quiet=background&&loadedMonth===requested&&!loadFailed;if(!quiet){if(loadedMonth!==requested){guards=[];records=new Map();locked=false;}working(true)}else{busy=true;$('status').classList.add('busy')}if(!quiet)status('Loading attendance…');try{const [g,a,l]=await Promise.all([pages(()=>client.from('guards').select('*').eq('location_id',scope).order('id')),pages(()=>client.from('attendance').select('*').eq('location_id',scope).gte('duty_date',date(1)).lte('duty_date',date(days())).order('guard_id').order('duty_date')),client.from('month_locks').select('locked').eq('location_id',scope).eq('month_start',date(1)).maybeSingle()]);if(l.error)throw l.error;if(token!==epoch)return;locked=!!l.data?.locked;const signature=JSON.stringify([g,a,locked,requested]);const unchanged=quiet&&signature===lastSignature;lastSignature=signature;loadedMonth=requested;loadFailed=false;if(unchanged){busy=false;$('status').classList.remove('busy');status('Attendance updated · '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}));return}guards=g.filter(x=>x.joined_on<=date(days())&&(!x.left_on||x.left_on>=date(1)));records=new Map(a.map(x=>[x.guard_id+'|'+x.duty_date,x]));if(!guards.length&&autoDemo&&!role){sample()}else status('Attendance updated · '+new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}));}catch(e){if(token===epoch){loadFailed=true;guards=[];records.clear();picks.clear();undoStack=[];redoStack=[];status(navigator.onLine?'Unable to refresh. Please try again.':'No internet connection. Please reconnect.')}}finally{if(token===epoch&&busy)working(false)}}
$('auth').onsubmit=async e=>{e.preventDefault();const b=$('signIn');b.disabled=true;b.textContent='Signing in…';$('loginError').textContent='';try{let email=$('email').value.trim().toLowerCase();if(!email.includes('@'))email+='@mj-security.invalid';const {error}=await client.auth.signInWithPassword({email,password:$('password').value});if(error)throw error;$('password').value='';await start({freshLogin:true})}catch(e){$('login').hidden=false;$('app').hidden=true;$('loginError').textContent=e.message||'Unable to sign in';console.error('Sign in or dashboard failed',e)}finally{b.disabled=false;b.textContent='Sign in'}};
async function start({freshLogin=false}={}){stopIdleTimer();publicReadController?.abort();profileController?.abort();pendingPublicList=null;const generation=++sessionGeneration;stopSync();accountId='';++epoch;publicPending=false;busy=false;loadedMonth='';clearPublicRegister();$('loadingPanel').hidden=true;$('status').classList.remove('busy');$('grid').setAttribute('aria-busy','false');siteId=null;siteLabel='';$('siteBar').hidden=true;const {data:{user},error}=await client.auth.getUser();if(generation!==sessionGeneration)return;$('adminHome').hidden=true;$('ownerRequests').hidden=true;$('ownerConsole').hidden=true;$('ownerConsole').replaceChildren();if(error||!user||viewerToken){role='';demoMode=false;autoDemo=false;publicSite='';showCompanyDirectory(!viewerToken);$('viewerTitle').textContent='';$('role').textContent='VIEW ONLY';$('login').hidden=true;$('app').hidden=false;$('admin').hidden=!!viewerToken;$('logout').hidden=true;await load();return;}if(!freshLogin&&idleExpired(user.id)){await idleLogout(user.id);return}const p=await client.from('profiles').select('role,active').eq('id',user.id).maybeSingle();if(generation!==sessionGeneration)return;if(p.error||!p.data?.active||!['owner','super_admin','location_admin'].includes(p.data.role)){await client.auth.signOut();await start();$('login').hidden=false;$('app').hidden=true;$('loginError').textContent='Account inactive or archived. Contact your Super Admin.';return}++epoch;demoMode=false;guards=[];records.clear();role=p.data.role;accountId=user.id;beginIdle(user.id,freshLogin);showCompanyDirectory(false);$('publicCompanySwitch').hidden=true;$('publicCompany').hidden=true;$('admin').hidden=true;$('logout').hidden=false;$('role').textContent=role.toUpperCase();$('login').hidden=true;$('app').hidden=true;$('adminHome').hidden=false;$('adminTitle').textContent=role==='location_admin'?'Location Admin':'Super Admin';$('adminEmail').textContent=role==='location_admin'?'Manage guards and daily attendance':'Manage your admin accounts';$('ownerReports').hidden=owner();$('ownerRequests').hidden=!owner();if(owner()){refreshOwnerRequests(); $('adminSites').replaceChildren();$('ownerConsole').hidden=false;try{const {mountOwner}=await import('./owner.js?v=20261212-95');await mountOwner(client,$('ownerConsole'));}catch(e){$('ownerConsole').replaceChildren(el('p','Dashboard failed to load. Please refresh.'),Object.assign(el('button','Retry dashboard'),{onclick:()=>start()}));}}const {data,error:siteError}=await client.from('locations').select('id,name,day_target,night_target,companies!inner(name,active)').eq('active',true).eq('companies.active',true).order('name');if(generation!==sessionGeneration)return;$('adminSites').replaceChildren(...(siteError?[el('p','Unable to load locations. Sign out and try again.')]:data.length?data.map(s=>{const b=el('button',(s.companies?.name||'Company')+' · '+s.name,'site-choice');b.onclick=()=>openSite(s);return b}):[el('p','No locations assigned yet.')]));
if (!siteError) {
  const remembered = data.find(site => site.id === getPref('mj-location-'+user.id));
  if (!owner() && (remembered || data.length === 1)) await openSite(remembered || data[0]);
  if (owner() && remembered) {
    const button = el('button','Open last location · '+remembered.name,'site-choice');
    button.onclick = () => openSite(remembered);
    $('adminSites').prepend(button);
  }
}
}
$('logout').onclick=async()=>{stopIdleTimer();stopSync();++sessionGeneration;++epoch;accountId='';await client.auth.signOut();role='';siteId=null;autoDemo=true;demoMode=false;personal=null;picks.clear();undoStack=[];redoStack=[];guards=[];records.clear();$('app').hidden=false;$('login').hidden=true;await start()};
$('add').onclick=async()=>{if(busy||!editor())return;const name=prompt('Guard full name');if(!name?.trim())return;const joined_on=prompt('Joining date (YYYY-MM-DD)',date(1));if(!joined_on||!/^\d{4}-\d{2}-\d{2}$/.test(joined_on))return;working(true);const pending=feedback('Registering guard…','pending');try{const {error}=await client.from('guards').insert({name:name.trim(),joined_on,location_id:siteId});if(error)throw error;await load();feedback(loadFailed?'Guard registered, but refresh failed.':'Guard registered successfully',loadFailed?'warning':'success')}catch(e){status(e.message);feedback(e.message||'Guard not saved','error')}finally{clearFeedback(pending);if(busy)working(false)}};
$('month').onchange=()=>{picks.clear();selected=null;load()};$('refresh').onclick=()=>{if(!busy&&!publicPending)load()};$('search').oninput=()=>render();let zoomSaveTimer;$('zoom').oninput=()=>{const value=$('zoom').value;$('pct').textContent=value+'%';$('viewerZoomSlider').value=value;$('viewerZoomValue').textContent=value+'%';const table=$('grid').querySelector('table');if(table)table.style.zoom=Number(value)/100;const key=document.body.classList.contains('viewer-home-mode')&&matchMedia('(max-width:600px)').matches?'mj-viewer-mobile-zoom':'mj-zoom';clearTimeout(zoomSaveTimer);zoomSaveTimer=setTimeout(()=>savePref(key,value),150);updateFocusTools()};$('full').onclick=()=>toggleViewerFocus();
$('export').onclick=()=>{const q=v=>{let s=String(v??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};const head=['Guard'];for(let d=1;d<=days();d++)head.push(d+' Day',d+' Night');head.push('Duty','OT','Total');const rows=[head,...guards.map(g=>{const a=[g.name];for(let d=1;d<=days();d++){const r=rec(g,d);a.push(shiftMark(r,'day'),shiftMark(r,'night'))}return a.concat(counts(g))})];const url=URL.createObjectURL(new Blob([rows.map(r=>r.map(q).join(',')).join('\n')],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download=(demoMode?'DEMO-':'MJ-')+$('month').value+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('demo').onclick=()=>{if(!busy&&!role)sample()};$('live').onclick=()=>{autoDemo=false;demoMode=false;$('demoNotice').hidden=true;load()};
function localToday(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function updateTabs(){const [y,m]=$('month').value.split('-').map(Number);if(!y||!m)return;const tabs=$('tabs'),key=y+'-'+m+'-'+busy;if(tabs.dataset.renderKey===key)return;tabs.dataset.renderKey=key;tabs.replaceChildren(...[-2,-1,0,1].map(n=>{const d=new Date(y,m-1+n,1),v=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'),b=el('button',d.toLocaleDateString('en',{month:'short',year:'numeric'}),n===0?'active-tab':'');b.disabled=busy;b.onclick=()=>{$('month').value=v;selected=null;picks.clear();$('selection').textContent='Select an attendance cell';load()};return b}))}
async function jumpToday(){
 if(busy||publicPending)return;
 const today=localToday(),field=$('month'),week=$('weekView'),changed=field.value!==today.slice(0,7),newWeek=singleDayActive()?'day':week&&week.value!=='0'?String(Math.ceil(Number(today.slice(-2))/7)):'0',weekChanged=week&&week.value!==newWeek;const dayChanged=singleDayActive()&&$('readDay').value!==today;if(singleDayActive())$('readDay').value=today;
 if($('grid').classList.contains('summary-view'))$('registerView').click();
 if(weekChanged)week.value=newWeek;
 if(changed){field.value=today.slice(0,7);picks.clear();selected=null;await load()}
 else if(weekChanged||dayChanged)render();
 if(field.value===today.slice(0,7))scrollToday()
}
function scrollToday(){const g=$('grid'),c=g.querySelector('th[data-date="'+localToday()+'"]'),name=g.querySelector('thead th.name');if(!c||g.classList.contains('summary-view'))return;const bounds=g.getBoundingClientRect(),left=name?Math.max(bounds.left,name.getBoundingClientRect().right):bounds.left;g.scrollTo({left:Math.max(0,g.scrollLeft+c.getBoundingClientRect().left-left-2),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
$('today').onclick=jumpToday;
try{const z=Number(localStorage.getItem('mj-zoom'));if(z>=40&&z<=150){$('zoom').value=z;$('pct').textContent=z+'%'}}catch{}
$('admin').onclick=()=>{exitViewerFocus();$('login').hidden=false;$('app').hidden=true;$('loginError').textContent='';$('email').focus()};$('cancelLogin').onclick=()=>{$('login').hidden=true;$('app').hidden=false;$('password').value='';if(idleSignedOut){idleSignedOut=false;publicLoad()}};$('togglePassword').onclick=()=>{const p=$('password');p.type=p.type==='password'?'text':'password';$('togglePassword').textContent=p.type==='password'?'Show':'Hide'};
setInterval(safeRefresh,30000);

function highlightPublicRow(g,row,dayKey=null,shift=null){selected={id:g.id,date:dayKey,shift};for(const r of $('grid').querySelectorAll('.selected-row,.selected-cell'))r.classList.remove('selected-row','selected-cell');row?.classList.add('selected-row');if(dayKey&&row)row.querySelector('td.slot[data-day="'+Number(dayKey.slice(-2))+'"][data-shift="'+shift+'"]')?.classList.add('selected-cell');updateReadCross()}
function guardReport(g){if(!editor()||demoMode){const row=Array.from($('grid').querySelectorAll('tbody tr')).find(r=>r.dataset.guard===String(g.id));highlightPublicRow(g,row)}openPersonal(g)}
$('closeReport').onclick=()=>$('report').close();$('report').addEventListener('close',()=>{if($('report').open)return;profileController?.abort();profileController=null;$('reportBody').querySelector('.mj-guard-profile')?.remove();$('report').classList.remove('guard-personal-report')});
function attendanceState(row) {
  return {day_status:row?.day_status ?? null,night_status:row?.night_status ?? null,ot_shift:row?.ot_shift || 'night'};
}
async function writeRows(rows, originals) {
  if (busy || !editor() || demoMode || locked || rows.some(r => r.location_id !== siteId)) return false;
  const scope = siteId, account = accountId, month = $('month').value;
  const sameScope = () => scope === siteId && account === accountId && month === $('month').value;
  const changes = rows.map((r,i) => ({guard_id:r.guard_id,duty_date:r.duty_date,...attendanceState(r),expected:attendanceState(originals[i])}));
  working(true);
  status('Saving attendance…');
  const pending=feedback('Saving attendance…','pending');
  idleWriteCount++;
  try {
    const {error} = await client.rpc('save_attendance_changes',{p_location:scope,p_changes:changes});
    if (error) throw error;
    if (!sameScope()) return false;
    for (const r of rows) records.set(r.guard_id+'|'+r.duty_date,r);
    await load();
    if (!sameScope()) return false;
    savedFeedback();feedback(loadFailed?'Attendance saved, but refresh failed.':'Attendance saved successfully',loadFailed?'warning':'success');
    return true;
  } catch (error) {
    if (!sameScope()) return false;
    const message = error.code === '40001' ? 'Another admin changed this attendance. Close the editor, refresh and review before saving.' :
      error.code === 'PGRST202' ? 'Safe saving is awaiting a database update. Please contact your administrator.' :
      error.message || 'Unable to save attendance.';
    status(message);feedback(message,'error');
    if (error.code === '40001') alert(message);
    return false;
  } finally { clearFeedback(pending);idleWriteCount=Math.max(0,idleWriteCount-1);if (sameScope()) working(false); }
}
async function apply(value,fill=false){if(busy||!bulkPicking()||locked||!picks.size)return;let targets=[...picks.values()];if(fill){if(targets.length!==1){status('Select one cell to fill the same shift down');return}const p=targets[0];targets=guards.filter(g=>g.name.toLowerCase().includes($('search').value.toLowerCase())&&g.joined_on<=p.d&&(!g.left_on||g.left_on>=p.d)).map(g=>({g,d:p.d,s:p.s}));value=records.get(p.g.id+'|'+p.d)?.[p.s]??null}if(targets.length>1&&!confirm('Update '+targets.length+' selected shifts?'))return;const before=new Map(),after=new Map();for(const {g,d,s} of targets){if(d.slice(0,7)!==$('month').value||d<g.joined_on||(g.left_on&&d>g.left_on))continue;const key=g.id+'|'+d,r=records.get(key)||{};if(!before.has(key)){const base={location_id:siteId,guard_id:g.id,duty_date:d,day_status:r.day_status??null,night_status:r.night_status??null,ot_shift:r.ot_shift||'night'};before.set(key,base);after.set(key,{...base})}const next=after.get(key);if(value==='P'&&next[s]!=='P'&&next[s==='day_status'?'night_status':'day_status']==='P')next.ot_shift=s==='day_status'?'day':'night';next[s]=value}if(!after.size)return;const action={before:[...before.values()],after:[...after.values()]};if(await writeRows(action.after,action.before)){undoStack.push(action);redoStack=[];picks.clear();render();status('Attendance saved')}}
async function history(from,to,key){if(!from.length||busy||!editor()||demoMode)return;const action=from[from.length-1];if(action[key].some(r=>r.duty_date.slice(0,7)!==$('month').value)){status('Open the original month to undo or redo');return}if(await writeRows(action[key],action[key === 'before' ? 'after' : 'before'])){from.pop();to.push(action);picks.clear();render();status('Attendance saved')}}
$('applyP').onclick=()=>apply('P');$('applyA').onclick=()=>apply('A');$('applyClear').onclick=()=>apply(null);$('fill').onclick=()=>apply(null,true);$('undo').onclick=()=>history(undoStack,redoStack,'before');$('redo').onclick=()=>history(redoStack,undoStack,'after');$('clearPicks').onclick=()=>{picks.clear();selected=null;$('selection').textContent=bulkPicking()?'Tap Day or Night cells to select shifts':'Select an attendance cell';render()};
$('multi').addEventListener('change',()=>{selected=null;if(!bulkPicking())picks.clear();$('selection').textContent=bulkPicking()?'Tap Day or Night cells to select shifts':'Select an attendance cell';render()});

$('lockMonth').onclick=async()=>{if(busy||demoMode||!editor()||!owner())return;if(!confirm((locked?'Unlock ':'Lock ')+$('month').value+'?'))return;const label=locked?'Month unlocked':'Month locked';working(true);const pending=feedback('Updating month lock…','pending');try{const {error}=await client.from('month_locks').upsert({location_id:siteId,month_start:date(1),locked:!locked},{onConflict:'location_id,month_start'});if(error)throw error;await load();feedback(loadFailed?label+', but refresh failed.':label,loadFailed?'warning':'success')}catch(e){status(e.message);feedback(e.message||'Month lock failed','error')}finally{clearFeedback(pending);working(false)}};
$('history').onclick=async()=>{if(!editor()||demoMode)return;const {data,error}=await client.from('audit_logs').select('changed_at,operation,before_data,after_data').eq('location_id',siteId).order('changed_at',{ascending:false}).limit(50);if(error){status(error.message);return}$('personalActions').hidden=true;$('reportName').textContent='Recent attendance changes';$('reportBody').replaceChildren(...(data.length?data.map(x=>el('p',new Date(x.changed_at).toLocaleString()+' · '+x.operation+' · '+JSON.stringify(x.after_data??x.before_data))):[el('p','No changes yet')]));$('report').showModal()};
let subscription = null, syncTimer;
function stopSync() {
  clearTimeout(syncTimer);
  const previous = subscription;
  subscription = null;
  if (previous) client.removeChannel(previous).catch(() => {});
}
function startSync(scope) {
  stopSync();
  if (!accountId || !editor() || siteId !== scope) return;
  const channel = client.channel('register:'+accountId+':'+scope);
  subscription = channel;
  const refresh = () => {
    if (subscription !== channel) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { if (subscription === channel) safeRefresh(); },500);
  };
  for (const table of ['attendance','month_locks']) {
    for (const event of ['INSERT','UPDATE']) {
      channel.on('postgres_changes',{event,schema:'public',table,filter:'location_id=eq.'+scope},refresh);
    }
  }
  channel.subscribe();
}
function printRegister(){if(!guards.length||busy){status('Load attendance before printing');return}const old=document.getElementById('printRegister');if(old)old.remove();const root=el('section','','print-register');root.id='printRegister';const month=$('month').value;const title=new Date(month+'-01T12:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'});const totals=guards.reduce((a,g)=>counts(g).map((v,i)=>a[i]+v),[0,0,0]);const perPage=16;for(let start=0;start<guards.length;start+=perPage){const page=el('article','','print-page');const header=el('div','','print-heading');const logo=el('img');logo.src='./mj-security-logo.webp';logo.alt='MJ Security Services';const heading=el('div');heading.append(el('h1','MJ Security Services'),el('h2','Monthly Attendance Register'),el('p',(demoMode?'SAMPLE REPORT · ':'')+(siteLabel||$('viewerTitle').textContent||'Published attendance')+' | '+title));header.append(logo,heading);page.append(header,el('p','Guards: '+guards.length+'     |     Duty: '+totals[0]+'     |     OT: '+totals[1]+'     |     Total shifts: '+totals[2]+'     |     Hours: '+totals[2]*12,'print-summary'));const t=el('table'),cg=el('colgroup');for(const w of [3,20,...Array(days()*2).fill(69/(days()*2)),...Array(3).fill(8/3)]){const c=el('col');c.style.width=w+'%';cg.append(c)}t.append(cg);const head=t.createTHead(),r=head.insertRow(),sub=head.insertRow();for(const x of ['#','Guard name']){const c=el('th',x);c.rowSpan=2;r.append(c)}for(let d=1;d<=days();d++){const c=el('th',d);c.colSpan=2;r.append(c);sub.append(el('th','D'),el('th','N'))}for(const x of ['Duty','OT','Total']){const c=el('th',x);c.rowSpan=2;r.append(c)}const b=t.createTBody();for(const [i,g] of guards.slice(start,start+perPage).entries()){const row=b.insertRow();row.append(el('td',start+i+1),el('td',g.name,'print-name'));for(let d=1;d<=days();d++)for(const sh of ['day','night']){const v=shiftMark(rec(g,d),sh)||'–';row.append(el('td',v,'print-mark '+v.toLowerCase()))}for(const v of counts(g))row.append(el('td',v,'print-total'))}const tf=t.createTFoot(),tr=tf.insertRow(),label=el('td','Page totals');label.colSpan=2;tr.append(label);const group=guards.slice(start,start+perPage);for(let d=1;d<=days();d++)for(const sh of ['day_status','night_status'])tr.append(el('td',group.filter(g=>rec(g,d)[sh]==='P').length,'print-total'));for(const v of group.reduce((a,g)=>counts(g).map((v,i)=>a[i]+v),[0,0,0]))tr.append(el('td',v,'print-total'));page.append(t,el('p','P = Present   |   O = Overtime   |   A = Absent   |   – = Not marked   |   D = Day   |   N = Night','print-legend'));const foot=el('div','','print-signatures');foot.append(el('span','Prepared by: __________________'),el('span','Verified by: __________________'),el('span','Authorized signatory: __________________'));page.append(foot,el('p','Generated: '+new Date().toLocaleString('en-IN')+'  |  Page '+(Math.floor(start/perPage)+1)+' of '+Math.ceil(guards.length/perPage),'print-meta'));root.append(page)}document.body.append(root);document.body.classList.add('printing-register');const cleanup=()=>{document.body.classList.remove('printing-register');root.remove()};window.addEventListener('afterprint',cleanup,{once:true});const img=root.querySelector('img');const ready=img?.decode?img.decode().catch(()=>{}):Promise.resolve();ready.then(()=>window.print()).catch(cleanup)}
$('print').onclick=()=>{$('more').open=false;printRegister()};
const viewToggle=$('registerView');if(viewToggle)viewToggle.onclick=()=>{const summary=$('grid').classList.toggle('summary-view');if(summary&&singleDayActive()){$('weekView').value='0';render()}viewToggle.textContent=summary?'Monthly register':'Duty summary';viewToggle.setAttribute('aria-pressed',String(summary));$('grid').scrollLeft=0;updateFocusTools();};


$('more').addEventListener('click',e=>{if(e.target.closest('button'))$('more').open=false});document.addEventListener('pointerdown',e=>{if(!$('more').contains(e.target))$('more').open=false});document.addEventListener('keydown',e=>{if(e.key==='Escape')$('more').open=false});
let personal=null;
function remembered(){try{return localStorage.getItem('mj-personal-id')}catch{return null}}
function updatePersonal(matchedGuards=null){
 const q=$('search').value.trim(),matches=matchedGuards||searchMatches(q),rememberedId=remembered();
 const suggestions=$('guardSuggestions'),names=matches.slice(0,50).map(g=>g.name);
 if(names.length!==suggestions.options.length||names.some((n,i)=>suggestions.options[i].value!==n))suggestions.replaceChildren(...names.map(n=>new Option(n,n)));
 const g=q&&matches.length===1?matches[0]:!q&&!demoMode?guards.find(x=>x.id===rememberedId):null;
 const box=$('personalSummary');box.hidden=!g||editor();
 if(!box.hidden){
  const [n,o,t]=counts(g),today=localToday(),month=$('month').value,label=month===today.slice(0,7)?'Today: '+personalDay(g,Number(today.slice(-2))).label:'';
  const key=JSON.stringify([siteId,publicSite,month,g.id,g.name,n,o,t,label]);
  if(box.dataset.summaryKey!==key){
   const b=el('button','View my attendance','personal-open');b.onclick=()=>{const fresh=guards.find(x=>x.id===g.id);if(fresh)openPersonal(fresh)};
   box.replaceChildren(el('strong',g.name),el('span',n+' Duty · '+o+' OT · '+t+' Total'),b);
   if(label)box.insertBefore(el('span',label,'mj-today-inline'),b);
   box.dataset.summaryKey=key;
  }
 }else if(box.dataset.summaryKey){box.replaceChildren();delete box.dataset.summaryKey}
 $('myAttendance').hidden=editor()||demoMode||!guards.some(g=>g.id===rememberedId)
}
function personalDay(g,d){const k=date(d);return dutyDetails(rec(g,d),(!g.joined_on||k>=g.joined_on)&&(!g.left_on||k<=g.left_on))}
function openPersonal(g){const report=$('report'),profileKey=JSON.stringify([accountId,role,siteId,publicSite,!!viewerToken,g.id,!!publicStale,navigator.onLine]);const existing=report.open&&$('reportBody').querySelector('.mj-guard-profile');const salaryKey=JSON.stringify([profileKey,$('month').value]);const previousSalary=report.open?$('reportBody').querySelector('.mj-salary-card'):null;const savedSalary=previousSalary?.dataset?.salaryKey===salaryKey?previousSalary:null;const reuse=existing?.dataset?.profileKey===profileKey?existing:null;report.classList.add('guard-personal-report');const [n,o,t]=counts(g),month=$('month').value;const selectedDay=personal?.g.id===g.id&&personal.month===month?personal.day:null;personal={g,month,n,o,t,demo:demoMode,day:selectedDay};$('reportName').textContent=g.name;$('personalActions').hidden=false;$('remember').hidden=demoMode;$('mistake').hidden=demoMode||(!editor()&&!canRequestDuty());$('remember').textContent=remembered()===g.id?'Forget saved name':'Remember my name';const summary=el('div','','personal-totals');for(const [k,v] of [['Duty',n],['Overtime',o],['Total',t],['Hours',t*12]]){const b=el('div','');b.append(el('strong',v),el('small',k));summary.append(b)}const cal=el('div','','personal-calendar');const salaryToday=localToday();let salaryDuty=0,salaryOT=0;for(const day of ['Su','Mo','Tu','We','Th','Fr','Sa'])cal.append(el('small',day));const offset=new Date(month+'-01T12:00:00').getDay();for(let i=0;i<offset;i++)cal.append(el('span',''));for(let d=1;d<=days();d++){const r=rec(g,d),p=r.day_status==='P',q=r.night_status==='P',label=p&&q?'OT':p||q?'P':r.day_status==='A'||r.night_status==='A'?'A':'–';if(date(d)<=salaryToday){salaryDuty+=Number(p||q);salaryOT+=Number(p&&q)}const cell=el('button','','calendar-day '+(label==='OT'?'o':label==='P'?'p':label==='A'?'a':''));cell.append(el('strong',d),el('small',label));if(date(d)===localToday())cell.classList.add('profile-today');cell.dataset.day=d;cell.onclick=()=>{personal.day=d;for(const x of cal.querySelectorAll('button'))x.setAttribute('aria-pressed',String(x===cell));$('dayDetail').textContent=date(d)+' · Day: '+shiftLabel(r,'day')+' · Night: '+shiftLabel(r,'night')};cal.append(cell)}const detail=el('p','Select a date to see both shifts');detail.id='dayDetail';$('reportBody').replaceChildren(el('p',(demoMode?'Sample · ':'')+new Date(month+'-01T12:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'}),'mj-profile-month'),summary,cal,el('p','P = Present · OT = Overtime · A = Absent · – = Not marked','profile-legend'),detail);const identity=el('p',[g.rank,g.employee_code].filter(Boolean).join(' · '),'mj-personal-identity');if(identity.textContent)$('reportBody').prepend(identity);if(month===localToday().slice(0,7)){const today=personalDay(g,Number(localToday().slice(-2)));const card=el('div','','mj-personal-today');card.append(el('small','Today · '+localToday()),el('strong',today.label),el('span',today.hours+' hours marked'));summary.after(card)}if(publicStale&&!role&&!viewerToken)$('reportBody').prepend(el('p','Offline snapshot · last synced '+new Date(publicLastSync).toLocaleString(),'mj-snapshot'));if(editor()&&!demoMode&&!locked){const scope=siteId,account=accountId,chosen=new Set();const panel=el('div','','daily-controls'),hint=el('p','Select one or more dates to edit attendance'),multi=el('button','Multi-select: Off','daily-choice'),save=el('button','Edit selected dates','daily-choice');let multiple=false;save.disabled=true;const eligible=d=>{const day=date(d);return (!g.joined_on||g.joined_on<=day)&&(!g.left_on||g.left_on>=day)};const sync=()=>{save.disabled=!chosen.size;save.textContent='Edit '+chosen.size+' selected date'+(chosen.size===1?'':'s');for(const x of cal.querySelectorAll('button'))x.setAttribute('aria-pressed',String(chosen.has(Number(x.dataset.day))))};multi.onclick=()=>{multiple=!multiple;multi.textContent='Multi-select: '+(multiple?'On':'Off');if(!multiple){chosen.clear();if(personal.day&&eligible(personal.day))chosen.add(personal.day)}sync()};for(const cell of cal.querySelectorAll('button')){const d=Number(cell.dataset.day),previous=cell.onclick;cell.onclick=()=>{previous();if(!eligible(d)){hint.textContent='Outside guard employment dates';return}if(!multiple)chosen.clear();if(multiple&&chosen.has(d))chosen.delete(d);else chosen.add(d);hint.textContent='Select dates, then edit duty or overtime';sync()}}save.onclick=()=>{if(!editor()||locked||busy||demoMode||scope!==siteId||account!==accountId||month!==$('month').value||!chosen.size)return;const selected=[...chosen].filter(eligible);if(!selected.length)return;const body=$('cellBody');$('cellName').textContent=g.name;body.replaceChildren(el('p',selected.map(d=>date(d)).join(', ')));const controls=el('div','','daily-controls');const before=selected.map(d=>{const old=rec(g,d);return {location_id:scope,guard_id:g.id,duty_date:date(d),day_status:old.day_status??null,night_status:old.night_status??null,ot_shift:old.ot_shift||'night'}});for(const [label,ds,ns,ot='night'] of [['Day duty','P',null],['Night duty',null,'P'],['Day duty + Night OT','P','P','night'],['Night duty + Day OT','P','P','day'],['Absent','A','A'],['Clear attendance',null,null]]){const button=el('button',label,'daily-choice');button.type='button';button.onclick=async()=>{if(!editor()||locked||busy||demoMode||scope!==siteId||account!==accountId||month!==$('month').value)return;if(selected.length>1&&!confirm('Update '+selected.length+' dates?'))return;for(const x of controls.children)x.disabled=true;const after=before.map(r=>({...r,day_status:ds,night_status:ns,ot_shift:ot}));if(await writeRows(after,before)){undoStack.push({before,after});redoStack=[];render();$('cellDialog').close();const fresh=guards.find(x=>x.id===g.id);if(fresh&&$('report').open)openPersonal(fresh);status('Attendance saved')}else{for(const x of controls.children)x.disabled=false;body.append(el('p','Save failed. Close and review before retrying.'))}};controls.append(button)}body.append(controls);$('cellDialog').showModal()};panel.append(multi,save);detail.after(hint,panel)}else if(editor()&&locked){detail.after(el('p','Month locked · Read only'))} const initialDay=selectedDay||(month===localToday().slice(0,7)?Number(localToday().slice(-2)):null);if(initialDay)cal.querySelector('[data-day="'+initialDay+'"]')?.click();if(canRequestDuty()){const request=el('button','Edit monthly attendance · Request','mj-request-entry mj-request-primary');request.type='button';request.onclick=()=>openGuardRequest(g);detail.after(request)}if(!$('report').open)$('report').showModal();try{if(!demoMode){const salary=savedSalary||el('section','','mj-salary-card');salary.dataset.salaryKey=salaryKey;$('reportBody').append(salary);if(savedSalary){salary.updateSalaryCounts?.(salaryDuty,salaryOT)}else{const scope=siteId||publicSite||g.location_id||null,account=accountId;const current=()=>report.open&&salary.isConnected&&salary.dataset.salaryKey===salaryKey&&personal?.g.id===g.id&&personal?.month===month&&account===accountId&&(siteId||publicSite||g.location_id||null)===scope;mountSalary(client,salary,{guard:g,month,scope,admin:editor(),duty:salaryDuty,ot:salaryOT,current}).catch(()=>{if(current())salary.textContent='Salary estimate unavailable. Reopen profile to retry.'})}}}catch(error){console.warn('Salary card unavailable',error);}if(!demoMode){const host=reuse||el('section','','mj-guard-profile');host.dataset.profileKey=profileKey;const monthLabel=$('reportBody').querySelector('.mj-profile-month');monthLabel.before(host);if(!reuse){profileController?.abort();const controller=new AbortController();profileController=controller;const scope=siteId,account=accountId,guard=g.id;const current=()=>!controller.signal.aborted&&host.isConnected&&$('report').open&&personal?.g.id===guard&&scope===siteId&&account===accountId&&host.dataset.profileKey===profileKey;import('./guard-profile.mjs?v=20261212-88').then(m=>{if(current())return m.mountGuardProfile(client,host,g,{admin:editor(),publicAllowed:!viewerToken&&!role&&!publicStale&&navigator.onLine,current,signal:controller.signal})}).catch(()=>{if(current())host.textContent='Profile temporarily unavailable. Close and reopen to retry.'})}}}
$('remember').onclick=()=>{if(!personal||personal.demo)return;try{if(remembered()===personal.g.id)localStorage.removeItem('mj-personal-id');else localStorage.setItem('mj-personal-id',personal.g.id);$('remember').textContent=remembered()===personal.g.id?'Forget saved name':'Remember my name';feedback(remembered()===personal.g.id?'Name remembered':'Saved name removed');const ownId=!editor()?remembered():null;for(const row of $('grid').querySelectorAll('tbody tr[data-guard]'))row.classList.toggle('my-guard-row',ownId!==null&&row.dataset.guard===String(ownId));updatePersonal();renderViewerHome()}catch{status('This browser cannot save your name');feedback('This browser cannot save your name','error')}};
$('myAttendance').onclick=()=>{const g=guards.find(g=>g.id===remembered());if(g)openPersonal(g)};
async function shareText(text){try{if(navigator.share){await navigator.share({text});return}if(navigator.clipboard){await navigator.clipboard.writeText(text);alert('Copied. You can paste it into a message.');return}}catch(e){if(e.name==='AbortError')return}prompt('Copy this message',text)}
$('sharePersonal').onclick=()=>{if(!personal)return;const {g,month,n,o,t,demo}=personal;shareText((demo?'SAMPLE DATA\n':'')+'MJ Security Services\n'+g.name+' · '+month+'\nDuty: '+n+' | OT: '+o+' | Total: '+t+' | Hours: '+t*12)};
$('mistake').onclick = async () => {
  if (!personal || personal.demo) return;
  if(!editor()){openGuardRequest(personal.g);return}
  if (!personal.day) {alert('Select the date that needs a correction.');return;}
  const {g,month,day} = personal;
  const dutyDate = date(day);
  const issue = prompt('Describe the shift and correction needed for '+dutyDate);
  if (!issue?.trim()) return;
  if (!editor()) {
    await shareText(['Attendance correction request','MJ Security Services',g.name,dutyDate,issue.trim()].join('\n'));
    return;
  }
  if (issue.trim().length > 1000) {alert('Use 1–1000 characters.');return;}
  const scope = siteId;
  const button = $('mistake');
  button.disabled = true;const pending=feedback('Submitting correction…','pending');
  try {
    const {error} = await client.from('correction_requests').insert({location_id:scope,guard_id:g.id,duty_date:dutyDate,message:issue.trim()});
    if (error) throw error;
    if (scope === siteId && month === $('month').value) feedback('Correction added to the location inbox.');
  } catch {feedback('Unable to submit the correction. Check access and try again.','error');}
  finally {clearFeedback(pending);button.disabled = false;}
};
function moveMonth(n){if(busy)return;const [y,m]=$('month').value.split('-').map(Number),d=new Date(y,m-1+n,1);$('month').value=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');picks.clear();selected=null;load()}
$('prevMonth').onclick=()=>moveMonth(-1);$('nextMonth').onclick=()=>moveMonth(1);
function connection(){const node=$('connection');const cached=!!publicLoadedKey&&!role&&!viewerToken&&!demoMode&&!!publicLastSync;if(cached&&!navigator.onLine)publicStale=true;node.hidden=navigator.onLine&&!publicStale;node.textContent=cached&&(publicStale||!navigator.onLine)?'Offline / stale · read-only · last synced '+new Date(publicLastSync).toLocaleString():'Internet disconnected. Reconnect to refresh attendance.';}
let experienceTimer;
function experienceFeedback(message,kind='info'){const node=$('experienceFeedback');if(!node)return;clearTimeout(experienceTimer);node.textContent=message;node.dataset.kind=kind;node.hidden=false;experienceTimer=setTimeout(()=>{node.hidden=true},3500)}
window.addEventListener('offline',()=>experienceFeedback('Connection lost. Check your internet.','warning'));
window.addEventListener('online',()=>experienceFeedback('Connection restored.','info'));
window.addEventListener('online',connection);window.addEventListener('offline',()=>{connection();if(publicStale&&$('report').open&&personal&&!$('personalActions').hidden)openPersonal(personal.g)});$('connection').hidden=navigator.onLine;

function savePref(k,v){try{localStorage.setItem(k,v);return true}catch{return false}}
function getPref(k){try{return localStorage.getItem(k)}catch{return null}}
function updateEmpty(matchCount){$('emptyState').hidden=busy||matchCount>0;changeText($('emptyText'),loadFailed?'Could not load records. Check your connection.':guards.length?'No guards match the current search and filters.':'No records available for this month.');changeText($('emptyRetry'),guards.length&&!loadFailed?'Clear filters':'Try again')}
$('emptyRetry').onclick=()=>{if(guards.length&&!loadFailed){$('search').value='';$('attendanceFilter').value='all';render()}else load()};
function shiftMark(r,s){return r.day_status==='P'&&r.night_status==='P'&&(r.ot_shift||'night')===s?'O':r[s+'_status']}function shiftLabel(r,s){return ({P:'Present',O:'Overtime',A:'Absent'})[shiftMark(r,s)]||'Not marked'}function canRequestDuty(){return !role&&!demoMode&&!viewerToken&&!publicStale&&!!publicSite}
function openGuardRequest(g,onlyDay=null){if(!canRequestDuty()){feedback('Open the live public attendance register to request a correction.','warning');return}const site=publicSite,month=$('month').value,today=localToday(),dates=[];for(let d=1;d<=days();d++){const key=date(d);if((onlyDay===null||d===onlyDay)&&key<=today&&(!g.joined_on||key>=g.joined_on)&&(!g.left_on||key<=g.left_on))dates.push({date:key,state:rec(g,d)})}requestChanges(client,{guard:g,site,month,dates,single:onlyDay!==null,current:()=>canRequestDuty()&&site===publicSite&&month===$('month').value})}
function showCell(g,d){const r=rec(g,d),details=personalDay(g,d);$('cellName').textContent=g.name;const b=$('cellBody');b.replaceChildren(el('p',date(d)+(demoMode?' · Sample':'')+(publicStale&&!role&&!viewerToken?' · Offline snapshot':'')),...[[ 'Day shift',shiftLabel(r,'day')],['Night shift',shiftLabel(r,'night')],['Status',details.label],['Duty',String(details.duty)],['Overtime',String(details.ot)],['Working hours',details.hours+' hrs']].map(([k,v])=>{const row=el('div','','cell-detail');row.append(el('span',k),el('strong',v));return row}));if(canRequestDuty()&&date(d)<=localToday()&&(!g.joined_on||date(d)>=g.joined_on)&&(!g.left_on||date(d)<=g.left_on)){const request=el('button','Request duty / correction','mj-request-primary mj-request-entry');request.type='button';request.onclick=()=>{$('cellDialog').close();openGuardRequest(g,d)};b.append(request)}$('cellDialog').showModal()}
$('cellClose').onclick=()=>$('cellDialog').close();
$('navRegister').onclick=()=>{$('more').open=false;$('grid').scrollIntoView({block:'nearest'})};
$('navPersonal').onclick=()=>{const g=guards.find(x=>x.id===remembered());if(g)openPersonal(g);else{$('search').focus();status('Find your name to view personal attendance')}};
$('navMore').onclick=()=>{$('more').open=!$('more').open};
const themeMedia=matchMedia('(prefers-color-scheme: dark)');
function applyDisplay(){document.documentElement.dataset.theme=$('theme').value==='system'?(themeMedia.matches?'dark':'light'):$('theme').value;document.documentElement.dataset.density=$('density').value}
$('theme').value=['light','dark','system'].includes(getPref('mj-theme'))?getPref('mj-theme'):'light';$('density').value=getPref('mj-density')==='comfortable'?'comfortable':'compact';
$('theme').onchange=()=>{const saved=savePref('mj-theme',$('theme').value);applyDisplay();feedback(saved?'Theme saved':'Theme applied for this session',saved?'success':'warning')};$('density').onchange=()=>{const saved=savePref('mj-density',$('density').value);applyDisplay();feedback(saved?'Display preference saved':'Display preference applied for this session',saved?'success':'warning')};themeMedia.addEventListener('change',applyDisplay);applyDisplay();
let installPrompt=null;
const portalInstallButtons=[...document.querySelectorAll('.js-install-app')];
const appIsInstalled=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const hideInstallButtons=()=>portalInstallButtons.forEach(button=>button.hidden=true);
if(appIsInstalled())hideInstallButtons();
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
async function promptAppInstall(){
 if(installPrompt){
  const promptEvent=installPrompt;installPrompt=null;
  await promptEvent.prompt();
  const choice=await promptEvent.userChoice;
  if(choice?.outcome==='accepted')hideInstallButtons();
  return;
 }
 alert('Install karne ke liye browser ke ⋮ menu me “Install app” ya “Add to Home screen” chunein, agar option available ho.');
}
$('install').onclick=promptAppInstall;
portalInstallButtons.forEach(button=>button.addEventListener('click',promptAppInstall));
window.addEventListener('appinstalled',hideInstallButtons);
async function openSite(s){if(busy)return;++epoch;siteId=s.id;if(accountId)savePref('mj-location-'+accountId,s.id);siteTargets=s;siteLabel=(s.companies?.name||'Company')+' · '+s.name;guards=[];records.clear();picks.clear();undoStack=[];redoStack=[];selected=null;personal=null;loadedMonth='';lastSignature='';locked=false;demoMode=false;autoDemo=false;$('demoNotice').hidden=true;$('siteName').textContent=siteLabel;$('shareSite').hidden=!owner();$('revokeShare').hidden=!owner();$('siteBar').hidden=false;$('adminHome').hidden=true;$('app').hidden=false;$('search').value='';startSync(s.id);await load()}

let dailyScope=null,dailyDraft=new Map();
function openBulk(){if(!editor()||busy||locked||demoMode)return;const scope=siteId,month=$('month').value,body=$('cellBody');$('cellName').textContent='Bulk attendance';body.replaceChildren();const from=el('input'),to=el('input'),shift=el('select'),skip=el('input'),list=el('div'),all=el('button','Select / deselect all'),save=el('button','Preview and save');from.type=to.type='date';from.min=to.min=date(1);from.max=to.max=date(days());from.value=date(1);to.value=localToday().slice(0,7)===month?localToday():date(days());for(const [v,t] of [['day_status','Day shift'],['night_status','Night shift']]){const o=el('option',t);o.value=v;shift.append(o)}skip.type='checkbox';skip.checked=true;const label=(t,x)=>{const l=el('label',t+' ');l.append(x);return l};const checks=guards.map(g=>{const c=el('input');c.type='checkbox';c.checked=true;list.append(label(g.name,c),el('br'));return [g,c]});all.onclick=()=>{const next=checks.some(([,c])=>!c.checked);checks.forEach(([,c])=>c.checked=next)};list.style.maxHeight='180px';list.style.overflow='auto';body.append(label('From',from),label('To',to),label('Shift',shift),label('Skip already marked dates',skip),all,list,save);save.onclick=async()=>{if(scope!==siteId||month!==$('month').value||busy||locked)return;if(!from.value||!to.value||from.value>to.value||from.value<date(1)||to.value>date(days())){alert('Choose a valid range in this month');return}const before=[],after=[];for(const [g,c] of checks){if(!c.checked)continue;for(let i=1;i<=days();i++){const d=date(i);if(d<from.value||d>to.value||d<g.joined_on||(g.left_on&&d>g.left_on))continue;const r=records.get(g.id+'|'+d)||{},k=shift.value;if((skip.checked&&(r.day_status||r.night_status))||r[k]==='P')continue;const base={location_id:scope,guard_id:g.id,duty_date:d,day_status:r.day_status??null,night_status:r.night_status??null,ot_shift:r.ot_shift||'night'};before.push(base);after.push({...base,[k]:'P',ot_shift:k==='day_status'?'day':'night'})}}if(!after.length){alert('No eligible changes');return}if(!confirm('Save '+after.length+' shifts?'))return;save.disabled=true;try{if(await writeRows(after,before)){undoStack.push({before,after});redoStack=[];$('cellDialog').close();render();status('Bulk attendance saved')}}finally{save.disabled=false}};$('cellDialog').showModal()}
$('bulkAttendance').onclick=openBulk;
function openQuickDay(g,d){if(!editor()||busy||locked)return;const scope=siteId,day=date(d),old=rec(g,d),body=$('cellBody');$('cellName').textContent=g.name;body.replaceChildren(el('p',day));const controls=el('div','','daily-controls');for(const [label,ds,ns,ot='night'] of [['Day duty','P',null],['Night duty',null,'P'],['Day duty + Night OT','P','P','night'],['Night duty + Day OT','P','P','day'],['Absent','A','A'],['Clear',null,null]]){const b=el('button',label,'daily-choice');b.type='button';b.setAttribute('aria-pressed',String((old.day_status??null)===ds&&(old.night_status??null)===ns&&(!(ds==='P'&&ns==='P')||(old.ot_shift||'night')===ot)));b.onclick=async()=>{if(scope!==siteId||day.slice(0,7)!==$('month').value||busy)return;for(const x of controls.children)x.disabled=true;const before={location_id:scope,guard_id:g.id,duty_date:day,day_status:old.day_status??null,night_status:old.night_status??null,ot_shift:old.ot_shift||'night'},after={location_id:scope,guard_id:g.id,duty_date:day,day_status:ds,night_status:ns,ot_shift:ot};const ok=await writeRows([after],[before]);if(ok){undoStack.push({before:[before],after:[after]});redoStack=[];render();$('cellDialog').close();status('Attendance saved')}else{for(const x of controls.children)x.disabled=false;body.append(el('p','Save failed. Check connection or permissions.'))}};controls.append(b)}body.append(controls);$('cellDialog').showModal()}
function dirtyDaily(){return [...dailyDraft.values()].filter(({v,old})=>v.day_status!==(old.day_status??null)||v.night_status!==(old.night_status??null)||v.ot_shift!==(old.ot_shift||'night'))}
let dailyTimer,dailySaving=false;
let dailyQuick=false,dailyLayout='simple',dailySelected=new Set(),dailyHistory=[],dailyCopying=false;
const dailyModeNames={D:'Day duty',N:'Night duty',DO:'Day duty + Night OT',NO:'Night duty + Day OT',A:'Absent',C:'Clear attendance'};
function dailyMark(v){const d=v.day_status==='P',n=v.night_status==='P';return d&&n?(v.ot_shift==='day'?'NO':'DO'):d?'D':n?'N':v.day_status==='A'||v.night_status==='A'?'A':'C'}
function setDailyMark(v,mode){if(!Object.hasOwn(dailyModeNames,mode))return false;v.day_status=['D','DO','NO'].includes(mode)?'P':mode==='A'?'A':null;v.night_status=['N','DO','NO'].includes(mode)?'P':mode==='A'?'A':null;v.ot_shift=mode==='NO'?'day':'night';return true}
function dailyCanEdit(){return $('dailyDialog').open&&editor()&&!demoMode&&!locked&&!busy&&!dailySaving&&!dailyCopying&&dailyScope===siteId&&$('dailyDate').value.slice(0,7)===$('month').value}
const dailyPendingItem=x=>!x.v.day_status&&!x.v.night_status;
function dailyControlState(){
 const selected=[...dailySelected].filter(id=>dailyDraft.has(id)&&!dailyDraft.get(id).row.hidden).length,can=dailyCanEdit(),mode=$('dailyMode').value;
 changeText($('dailyApplySelected'),'Apply selected ('+selected+')');$('dailyApplySelected').disabled=!can||!selected;
 $('dailyApplyPending').disabled=!can||mode==='C'||![...dailyDraft.values()].some(dailyPendingItem);
 $('dailyUndo').disabled=!can||(!dailyHistory.length&&!undoStack.length);
 for(const id of ['dailySimpleToggle','dailyQuickToggle','dailyClassicToggle','dailyBulkToggle','dailyMode','dailyAllDay','dailyAllNight','dailyCopy','dailyCopyReplace'])$(id).disabled=dailySaving||dailyCopying;
 for(const control of $('dailyRows').querySelectorAll('button,input,select'))if(control.disabled===can)control.disabled=!can;
}
function dailyFeedback(){const n=dirtyDaily().length;let day=0,night=0,ot=0,absent=0,pending=0;for(const {v} of dailyDraft.values()){const d=v.day_status==='P',t=v.night_status==='P';day+=Number(d);night+=Number(t);ot+=Number(d&&t);absent+=Number(!d&&!t&&(v.day_status==='A'||v.night_status==='A'));pending+=Number(!v.day_status&&!v.night_status)}$('dailyLive').textContent='Day shift '+day+' · Night shift '+night+' · OT '+ot+' · Absent '+absent+' · Pending '+pending;$('dailySave').disabled=dailySaving||dailyCopying||!n;$('dailyStatus').textContent=dailySaving?'Saving…':n?n+' pending change'+(n===1?'':'s')+(navigator.onLine?'':' · Offline'):'All changes saved';$('dailyStatus').dataset.state=n?'dirty':'saved';dailyControlState()}
function queueDaily(){clearTimeout(dailyTimer);dailyFeedback();if($('dailyAuto').checked&&navigator.onLine&&dirtyDaily().length)dailyTimer=setTimeout(()=>saveDaily(false),700)}
function dailyRefreshRows(items=dailyDraft.values(),refreshControls=true){for(const x of items)x.update();const empty=$('dailyRows').querySelector('.daily-empty');if(empty)empty.hidden=[...dailyDraft.values()].some(x=>!x.row.hidden);if(refreshControls)dailyControlState()}
function refreshEditedDailyRows(snapshot){const affected=new Set(snapshot.map(({x})=>x));for(const id of dailySelected){const item=dailyDraft.get(id);if(item)affected.add(item)}dailySelected.clear();dailyRefreshRows(affected,false);queueDaily()}
function dailyEdit(items,edit){if(!dailyCanEdit())return;const snapshot=[];for(const x of items){if(dailyDraft.get(x.v.guard_id)!==x)continue;const old={...x.v};if(edit(x.v)===false)continue;if(['day_status','night_status','ot_shift'].some(k=>old[k]!==x.v[k]))snapshot.push({x,old})}if(!snapshot.length)return;dailyHistory.push(snapshot);if(dailyHistory.length>100)dailyHistory.shift();refreshEditedDailyRows(snapshot)}
function setDailyLayout(mode){dailyLayout=mode;dailyQuick=mode==='quick'||mode==='bulk';dailySelected.clear();$('dailyDialog').classList.toggle('daily-quick-mode',dailyQuick);$('dailyDialog').classList.toggle('daily-bulk-mode',mode==='bulk');$('dailyDialog').classList.toggle('daily-simple-mode',mode==='simple');for(const [id,m] of [['dailySimpleToggle','simple'],['dailyQuickToggle','quick'],['dailyClassicToggle','classic'],['dailyBulkToggle','bulk']])$(id).setAttribute('aria-pressed',String(mode===m));$('dailyQuickPanel').hidden=!dailyQuick;$('dailyBulkActions').hidden=mode!=='bulk';$('dailyModeHint').textContent=mode==='bulk'?'Choose duty, select guards':'Choose duty, tap names';$('dailySimpleHint').hidden=true;$('dailyClassicHint').hidden=mode!=='classic';$('dailyColumnActions').textContent=mode==='bulk'?'Select':mode==='quick'?'Tap to apply':mode==='simple'?'Duty type':'Day · Night · OT · A · Clear';dailyRefreshRows()}
function bulkDaily(items,mode,scope){if(!dailyCanEdit()||!items.length||!Object.hasOwn(dailyModeNames,mode))return;const replace=items.filter(x=>{if(dailyPendingItem(x))return false;const next={...x.v};setDailyMark(next,mode);return ['day_status','night_status','ot_shift'].some(k=>next[k]!==x.v[k])}).length;if(!confirm(dailyModeNames[mode]+' · '+$('dailyDate').value+' · '+siteLabel+'\nApply to '+items.length+' '+scope+' guard(s)? '+(replace?replace+' existing mark(s) will change.':'No different existing marks will be replaced.')))return;dailyEdit(items,v=>setDailyMark(v,mode))}
function renderDaily(){
 clearTimeout(dailyTimer);const d=$('dailyDate').value,root=$('dailyRows');root.replaceChildren();dailyDraft=new Map();dailySelected.clear();dailyHistory=[];
 if(!d||d.slice(0,7)!==$('month').value){$('dailyStatus').textContent='Choose a date in the open register month.';return}
 for(const g of [...guards].sort((a,b)=>guardNameOrder.compare(a.name.trim(),b.name.trim())||String(a.id).localeCompare(String(b.id)))){if(g.joined_on>d||(g.left_on&&g.left_on<d))continue;
 const old={...(records.get(g.id+'|'+d)||{})},v={location_id:siteId,guard_id:g.id,duty_date:d,day_status:old.day_status??null,night_status:old.night_status??null,ot_shift:old.ot_shift||'night'};
 const row=el('article','','daily-row'),title=el('strong',g.name),total=el('small','','daily-current-status'),meta=el('small',[g.rank,g.employee_code].filter(Boolean).join(' · '),'daily-guard-meta'),controls=el('div','','daily-controls');const item={v,old,row,update:null};dailyDraft.set(g.id,item);
 const selection=el('label','','daily-select-guard'),check=el('input','');check.type='checkbox';check.setAttribute('aria-label','Select '+g.name);selection.append(check);
 const quick=el('button','','daily-quick-apply');quick.type='button';const qi=el('span','','daily-identity'),qt=el('strong',g.name),qm=el('small',meta.textContent,'daily-guard-meta'),qs=el('small','','daily-mark-status');qi.append(qt,qm,qs);const arrow=el('span','→','daily-apply-arrow');arrow.setAttribute('aria-hidden','true');quick.append(qi,arrow);
 const selectGuard=on=>{if(!dailyCanEdit())return;if(on)dailySelected.add(g.id);else dailySelected.delete(g.id);item.update();dailyControlState()};check.onchange=()=>selectGuard(check.checked);quick.onclick=()=>{if(dailyLayout==='bulk')selectGuard(!dailySelected.has(g.id));else if(dailyLayout==='quick')dailyEdit([item],x=>setDailyMark(x,$('dailyMode').value))};
 const buttons=[];const identity=el('div','','daily-identity');identity.append(title,meta,total);
 const simple=el('select','','daily-simple-choice');simple.setAttribute('aria-label','Duty for '+g.name);for(const [value,label] of [['C','Not marked'],['D','Day · दिन'],['N','Night · रात'],['DO','Day + OT'],['NO','Night + OT'],['A','Absent · अनुपस्थित']]){const opt=el('option',label);opt.value=value;simple.append(opt)}simple.onchange=()=>{dailyEdit([item],x=>setDailyMark(x,simple.value));item.update()};
 item.update=()=>{const m=dailyMark(v),label=m==='C'?'Not marked':dailyModeNames[m];total.textContent=label;total.dataset.mark=m;qs.textContent=label;quick.dataset.mark=m;quick.setAttribute('aria-label',g.name+' — '+label+(dailyLayout==='bulk'?'. Select guard':'. Apply '+dailyModeNames[$('dailyMode').value]));if(dailyLayout==='bulk')quick.setAttribute('aria-pressed',String(dailySelected.has(g.id)));else quick.removeAttribute('aria-pressed');arrow.textContent=dailyLayout==='bulk'?(dailySelected.has(g.id)?'✓':'○'):'→';const q=$('dailySearch').value.trim().toLowerCase();row.hidden=($('dailyPending').checked&&!dailyPendingItem(item))||![g.name,g.employee_code,g.rank].some(x=>String(x||'').toLowerCase().includes(q));selection.hidden=dailyLayout!=='bulk';quick.hidden=!dailyQuick;identity.hidden=dailyQuick;controls.hidden=dailyLayout!=='classic';simple.hidden=dailyLayout!=='simple';simple.value=m;simple.dataset.mark=m;check.checked=dailySelected.has(g.id);for(const [b,match] of buttons)b.setAttribute('aria-pressed',String(match()))};
 const duty=()=>dailyMark(v)==='NO'||dailyMark(v)==='N'?'N':dailyMark(v)==='DO'||dailyMark(v)==='D'?'D':'',hasOT=()=>['DO','NO'].includes(dailyMark(v));
 for(const [label,description,action,match] of [
 ['D','Day duty',x=>setDailyMark(x,hasOT()?'DO':'D'),()=>duty()==='D'],
 ['N','Night duty',x=>setDailyMark(x,hasOT()?'NO':'N'),()=>duty()==='N'],
 ['OT','Toggle opposite shift overtime',x=>{const base=duty();if(!base){$('dailyStatus').textContent='Select Day or Night duty first for '+g.name;return false}return setDailyMark(x,hasOT()?base:base+'O')},hasOT],
 ['A','Absent',x=>setDailyMark(x,'A'),()=>v.day_status==='A'&&v.night_status==='A'],
 ['×','Clear attendance',x=>setDailyMark(x,'C'),()=>dailyPendingItem(item)]
 ]){const b=el('button',label,'daily-choice');b.type='button';b.title=description;b.setAttribute('aria-label',g.name+' — '+description);b.dataset.shift=label==='OT'?'ot':label==='A'?'absent':label==='×'?'clear':'duty';b.onclick=()=>dailyEdit([item],action);buttons.push([b,match]);controls.append(b)}
 row.append(identity,controls,selection,quick,simple);root.append(row);item.update()}
 root.append(el('p',dailyDraft.size?'No matching guards.':'No eligible guards for this date.','daily-empty'));setDailyLayout(dailyLayout);dailyFeedback()
}
async function saveDaily(close=false){
 clearTimeout(dailyTimer);if(dailySaving||dailyCopying||dailyScope!==siteId||busy||locked||!editor()||demoMode||!$('dailyDialog').open)return false;
 const changed=dirtyDaily();if(!changed.length)return true;
 if(changed.some(({v})=>v.location_id!==siteId||v.duty_date!==$('dailyDate').value||![null,'P','A'].includes(v.day_status)||![null,'P','A'].includes(v.night_status)||!['day','night'].includes(v.ot_shift))){$('dailyStatus').textContent='Invalid attendance draft. Review the selected date and marks.';return false}
 if(!navigator.onLine){dailyFeedback();feedback('Offline — changes not saved yet.','warning');return false}
 const before=changed.map(({v,old})=>({...v,day_status:old.day_status??null,night_status:old.night_status??null,ot_shift:old.ot_shift||'night'})),after=changed.map(({v})=>({...v}));
 dailySaving=true;dailyFeedback();$('dailyDate').disabled=true;for(const b of $('dailyRows').querySelectorAll('button,input,select'))b.disabled=true;
 try{if(await writeRows(after,before)){undoStack.push({before,after});redoStack=[];changed.forEach((item,i)=>item.old={...after[i]});dailyHistory=[];render();dailyFeedback();if(close)$('dailyDialog').close();return true}
 $('dailyStatus').textContent='Not saved. Changes remain here. Review the register message, then retry or close and refresh.';return false;
 }finally{dailySaving=false;$('dailyDate').disabled=false;for(const b of $('dailyRows').querySelectorAll('button,input,select'))b.disabled=false;$('dailySave').disabled=!dirtyDaily().length;dailyControlState();if(!dirtyDaily().length)dailyFeedback();}
}
function openDaily(day){if(!editor()||busy||locked||demoMode)return;dailyScope=siteId;dailyCopying=false;$('dailyDate').disabled=false;$('dailyLocation').textContent=siteLabel;$('dailySearch').value='';$('dailyPending').checked=false;$('dailyCopyReplace').checked=false;$('dailyDate').min=date(1);$('dailyDate').max=date(days());$('dailyDate').value=day;dailyLayout='simple';dailyQuick=false;$('dailyDialog').querySelector('.daily-options').open=false;$('dailyMode').value='D';$('dailyDialog').showModal();renderDaily()}
$('dailyEntry').onclick=()=>openDaily(localToday().slice(0,7)===$('month').value?localToday():date(1));
$('dailyDate').onchange=()=>{if(dailySaving||dailyCopying)return;if(dirtyDaily().length&&!confirm('Discard pending changes?')){$('dailyDate').value=[...dailyDraft.values()][0]?.v.duty_date||date(1);return}renderDaily()};
function closeDaily(event){if(dailySaving||dailyCopying){event?.preventDefault();return}if(dirtyDaily().length&&!confirm('Discard pending changes?')){event?.preventDefault();return}clearTimeout(dailyTimer);$('dailyDialog').close()}
$('dailyClose').onclick=closeDaily;$('dailyDialog').addEventListener('cancel',event=>{event.preventDefault();closeDaily(event)});$('dailyDialog').addEventListener('close',()=>clearTimeout(dailyTimer));
$('dailySave').onclick=()=>saveDaily(false);$('dailyAuto').onchange=queueDaily;$('dailyPending').onchange=$('dailySearch').oninput=()=>{dailySelected.clear();dailyRefreshRows()};$('dailyDialog').addEventListener('click',event=>{const menu=$('dailyDialog').querySelector('.daily-options');if(menu.open&&!menu.contains(event.target))menu.open=false});for(const [id,mode] of [['dailySimpleToggle','simple'],['dailyQuickToggle','quick'],['dailyClassicToggle','classic'],['dailyBulkToggle','bulk']])$(id).onclick=()=>{setDailyLayout(mode);$('dailyDialog').querySelector('.daily-options').open=false};$('dailyMode').onchange=()=>dailyRefreshRows();$('dailyApplyPending').onclick=()=>{const mode=$('dailyMode').value;if(dailyLayout==='bulk'&&mode!=='C')bulkDaily([...dailyDraft.values()].filter(dailyPendingItem),mode,'pending')};$('dailyApplySelected').onclick=()=>{if(dailyLayout==='bulk')bulkDaily([...dailySelected].map(id=>dailyDraft.get(id)).filter(x=>x&&!x.row.hidden),$('dailyMode').value,'selected')};for(const [id,delta] of [['dailyPrev',-1],['dailyNext',1],['dailyToday',0]])$(id).onclick=()=>{if(dailySaving||dailyCopying||busy)return;const field=$('dailyDate'),old=field.value,d=new Date(old+'T12:00:00');d.setDate(d.getDate()+delta);const target=delta?d.toLocaleDateString('sv-SE'):localToday();if(target<field.min||target>field.max){$('dailyStatus').textContent='Choose the corresponding register month first.';return}if(dirtyDaily().length&&!confirm('Discard pending changes?'))return;field.value=target;renderDaily()};
for(const [id,mode] of [['dailyAllDay','D'],['dailyAllNight','N']])$(id).onclick=()=>bulkDaily([...dailyDraft.values()],mode,'eligible');
$('dailyCopy').onclick=async()=>{if(!dailyCanEdit())return;const scope=siteId,account=accountId,generation=sessionGeneration,draft=dailyDraft,d=$('dailyDate').value,prev=new Date(d+'T12:00:00');prev.setDate(prev.getDate()-1);const yesterday=prev.toLocaleDateString('sv-SE');clearTimeout(dailyTimer);dailyCopying=true;$('dailyDate').disabled=true;dailyControlState();$('dailySave').disabled=true;$('dailyStatus').textContent='Reading previous day…';try{const rows=await pages(()=>client.from('attendance').select('*').eq('location_id',scope).eq('duty_date',yesterday).order('guard_id'));if(scope!==siteId||account!==accountId||generation!==sessionGeneration||draft!==dailyDraft||d!==$('dailyDate').value||!$('dailyDialog').open)return;dailyCopying=false;const replace=$('dailyCopyReplace').checked,eligible=rows.filter(x=>dailyDraft.has(x.guard_id)&&(x.day_status||x.night_status)&&(replace||dailyPendingItem(dailyDraft.get(x.guard_id))));if(!eligible.length){$('dailyStatus').textContent='No previous-day marks for eligible '+(replace?'':'pending ')+'guards.';return}const overwritten=eligible.filter(x=>!dailyPendingItem(dailyDraft.get(x.guard_id))).length;if(!confirm('Copy '+eligible.length+' guard(s) from '+yesterday+' to '+d+'? '+overwritten+' existing marks will be replaced.'))return;const byId=new Map(eligible.map(x=>[x.guard_id,x]));dailyEdit(eligible.map(x=>dailyDraft.get(x.guard_id)),v=>{const r=byId.get(v.guard_id);Object.assign(v,{day_status:r.day_status??null,night_status:r.night_status??null,ot_shift:r.ot_shift||'night'})})}catch{if(scope===siteId&&account===accountId&&generation===sessionGeneration&&draft===dailyDraft)$('dailyStatus').textContent='Unable to copy. Check connection and retry.'}finally{if(scope===siteId&&account===accountId&&generation===sessionGeneration&&draft===dailyDraft){dailyCopying=false;$('dailyDate').disabled=false;dailyControlState();$('dailySave').disabled=!dirtyDaily().length;if($('dailyAuto').checked&&navigator.onLine&&dirtyDaily().length){clearTimeout(dailyTimer);dailyTimer=setTimeout(()=>saveDaily(false),700)}}}};
$('dailyUndo').onclick=async()=>{if(!dailyCanEdit())return;const snapshot=dailyHistory.pop();if(snapshot){for(const {x,old} of snapshot)Object.assign(x.v,old);refreshEditedDailyRows(snapshot);return}if(dirtyDaily().length){$('dailyStatus').textContent='Pending changes are retained. Save or close to discard.';return}const last=undoStack[undoStack.length-1];if(!last||last.before.some(x=>x.location_id!==siteId||x.duty_date!==$('dailyDate').value)){$('dailyStatus').textContent='No saved action to undo for this date.';return}await history(undoStack,redoStack,'before');renderDaily()};

$('backSites').onclick=()=>{if(busy)return;stopSync();++epoch;siteId=null;guards=[];records.clear();picks.clear();undoStack=[];redoStack=[];selected=null;personal=null;render();$('siteBar').hidden=true;$('app').hidden=true;$('adminHome').hidden=false;if(owner())refreshOwnerRequests()};
$('manageGuards').onclick=async()=>{if(!editor()||busy)return;const scope=siteId;$('guardManager').showModal();try{const {manageGuards}=await import('./guards.js?v=20261212-88');if(scope!==siteId)return;await manageGuards(client,$('guardManagerBody'),scope,owner(),Object.assign(async()=>{if(scope===siteId)await load()},{monthStart:date(1)}))}catch(e){$('guardManagerBody').textContent=e.message}};$('closeGuardManager').onclick=()=>$('guardManager').close();const viewerToken=new URLSearchParams(location.hash.slice(1)).get('view');let viewerPin='';let publicSite='',publicLoadedKey='',publicSignature='';let publicPending = false;

function clearPublicRegister() {
  profileController?.abort();exitViewerFocus();publicStale=false;publicLastSync=0;
  publicLoadedKey = '';
  publicSignature = '';
  personal = null;
  selected = null;
  guards = [];
  records.clear();
  $('viewerTitle').textContent = '';
  for (const id of ['report', 'cellDialog']) if ($(id).open) $(id).close();
  render();
}

function showCompanyDirectory(show){$('app').classList.toggle('company-directory-mode',show);$('companyDirectory').hidden=!show;if(show)$('publicCompanySwitch').hidden=true;}
// Browser-only preferences; never authorize or cache attendance.
let directorySites=[],directorySignature='',directoryMessage='';
let portalFavourites=[];try{const stored=JSON.parse(getPref('mj-portal-favourites')||'[]');if(Array.isArray(stored))portalFavourites=[...new Set(stored.filter(x=>typeof x==='string'))].slice(0,100)}catch{}
let portalRecent=getPref('mj-portal-recent')||'';
function rememberPortalSite(id){if(portalRecent!==id){portalRecent=id;savePref('mj-portal-recent',id);directorySignature=''}}
function openPortalSite(s){publicSite=s.id;$('search').value='';$('attendanceFilter').value='all';$('weekView').value='0';showCompanyDirectory(false);$('publicCompanySwitch').hidden=false;$('publicCompanyName').textContent=s.companies.name+' · '+s.name;publicLoad()}
function renderCompanyDirectory(sites,message=''){
 directorySites=sites;directoryMessage=message;
 const signature=JSON.stringify([sites,message,$('companySearch').value,portalFavourites,portalRecent]);if(signature===directorySignature)return;directorySignature=signature;
 const list=$('companyChoices'),recent=$('portalRecent'),term=$('companySearch').value.trim().toLowerCase();
 $('companyDirectoryStatus').textContent=message||(!sites.length?'No published attendance yet.':'Select your company to view attendance.');
 const previous=sites.find(s=>s.id===portalRecent);recent.hidden=!!term||!previous;
 if(previous){$('portalRecentName').textContent=previous.companies.name+' · '+previous.name;$('portalRecentOpen').onclick=()=>openPortalSite(previous)}else{$('portalRecentName').textContent='';$('portalRecentOpen').onclick=null}
 const sorted=sites.filter(s=>(s.companies.name+' '+s.name).toLowerCase().includes(term)).sort((a,b)=>Number(portalFavourites.includes(b.id))-Number(portalFavourites.includes(a.id))||guardNameOrder.compare(a.companies.name,b.companies.name)||guardNameOrder.compare(a.name,b.name));
 if(term&&!sorted.length){list.replaceChildren(el('p','No matching company or plant.'));return}
 list.replaceChildren(...sorted.map(s=>{
  const card=el('div','','portal-company-card');card.dataset.site=s.id;
  const btn=el('button','','company-choice');btn.type='button';
  const logo=el('span','','company-choice-icon');logo.textContent=s.companies.name.trim().slice(0,3).toUpperCase();
  const label=el('span','','company-choice-label');label.append(el('strong',s.companies.name),el('small',s.name));
  const action=el('span','View attendance register','portal-card-action');action.append(el('span','→','portal-card-arrow'));
  btn.append(logo,label,action);btn.onclick=()=>openPortalSite(s);
  const fav=el('button',portalFavourites.includes(s.id)?'★':'☆','portal-favourite');fav.type='button';fav.setAttribute('aria-pressed',String(portalFavourites.includes(s.id)));fav.setAttribute('aria-label',(portalFavourites.includes(s.id)?'Remove favourite: ':'Add favourite: ')+s.companies.name+' · '+s.name);fav.title=fav.getAttribute('aria-label');
  fav.onclick=()=>{const exists=portalFavourites.includes(s.id);portalFavourites=exists?portalFavourites.filter(id=>id!==s.id):[s.id,...portalFavourites].slice(0,100);savePref('mj-portal-favourites',JSON.stringify(portalFavourites));renderCompanyDirectory(directorySites,directoryMessage);const replacement=Array.from(list.children).find(x=>x.dataset.site===s.id)?.querySelector('.portal-favourite');replacement?.focus({preventScroll:true})};
  card.append(btn,fav);return card
 }));
}
$('companySearch').oninput=()=>renderCompanyDirectory(directorySites,directoryMessage);$('companyDirectoryRetry').onclick=()=>publicLoad();
$('changePublicCompany').onclick=()=>{publicReadController?.abort();++epoch;publicSite='';clearPublicRegister();$('publicCompany').hidden=true;showCompanyDirectory(true);publicLoad()};
let pendingPublicList=null;
function publicList(){if(!pendingPublicList){const request=client.functions.invoke('view-attendance',{body:{action:'public_list'}});pendingPublicList=request;const clear=()=>{if(pendingPublicList===request)pendingPublicList=null};request.then(clear,clear)}return pendingPublicList}
async function publicLoad() {
  publicReadController?.abort();const controller=new AbortController();publicReadController=controller;
  const token = ++epoch;
  const month = $('month').value;
  const initialSite = publicSite;
  const current = () => token === epoch && !role && !demoMode && month === $('month').value;
  const keyFor = site => site + '|' + month;
  const loading = () => {
    clearPublicRegister();
    $('loadingPanel').hidden = false;
    $('emptyState').hidden = true;
    status('Loading attendance…');
  };
  publicPending = true;
  if (publicLoadedKey !== keyFor(initialSite)) loading();
  $('grid').setAttribute('aria-busy', 'true');
  $('status').classList.add('busy');
  try {
    if(!navigator.onLine&&canKeepPublicSnapshot({role,viewerToken,demoMode,loadedKey:publicLoadedKey,site:initialSite,month,offline:true})){publicStale=true;connection();status('Offline · showing last loaded attendance');return;}
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      clearPublicRegister();
      status('Choose a valid month');
      return;
    }
    const {data, error} = await publicList();
    if (!current()) return;
    if (error) throw error;
    const sites = data.sites;
    const site = sites.find(s => s.id === initialSite);
    const select = $('publicCompany');
    const options = sites.map(s => [s.id,s.companies.name + ' · ' + s.name]);
    if(JSON.stringify(Array.from(select.options,o=>[o.value,o.textContent]))!==JSON.stringify(options)) select.replaceChildren(...options.map(([id,label])=>new Option(label,id)));
    select.hidden = true;
    publicSite = select.value = site?.id || '';
    if (!site) {
      clearPublicRegister();
      showCompanyDirectory(true);
      renderCompanyDirectory(sites);
      $('companyDirectoryRetry').hidden=sites.length>0;
      status('Choose a company');
      return;
    }
    showCompanyDirectory(false);
    $('publicCompanySwitch').hidden=false;
    $('publicCompanyName').textContent=site.companies.name+' · '+site.name;
    const key = keyFor(site.id);
    if (publicLoadedKey && publicLoadedKey !== key) loading();
    const readOptions={body:{action:'public_read',site:site.id,month},signal:controller.signal};let result=await client.functions.invoke('view-attendance',readOptions);
    if(result.error?.name==='FunctionsFetchError'&&current()&&navigator.onLine&&!controller.signal.aborted){await new Promise(resolve=>setTimeout(resolve,250));if(!current()||controller.signal.aborted)return;result=await client.functions.invoke('view-attendance',readOptions)}
    if (!current() || publicSite !== site.id) return;
    if (result.error) throw result.error;
    const value = result.data;
    publicLastSync=Date.now();const wasStale=publicStale;publicStale=false;loadFailed=false;connection();
    const signature = JSON.stringify(value);
    if (key !== publicLoadedKey || signature !== publicSignature || wasStale) {
      guards = value.guards;
      records = new Map(value.attendance.map(r => [r.guard_id + '|' + r.duty_date, r]));
      $('viewerTitle').textContent = value.site.companies.name;
      publicLoadedKey = key;
      publicSignature = signature;
      loadFailed = false;
      render();
    }
    rememberPortalSite(site.id);
    status('Attendance updated · ' + new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}));
  } catch (error) {
    if (!current()) return;
    if (canKeepPublicSnapshot({role,viewerToken,demoMode,loadedKey:publicLoadedKey,site:publicSite,month,offline:!navigator.onLine,fetchFailure:error?.name==='FunctionsFetchError'})) {
      publicStale=true;connection();status('Offline or refresh failed · Showing last loaded attendance');
    } else {
      loadFailed = true;
      clearPublicRegister();
      status('Unable to load published attendance');
      if(!publicSite){showCompanyDirectory(true);renderCompanyDirectory([],'Unable to load companies. Check your connection.');$('companyDirectoryRetry').hidden=false;}
    }
  } finally {
    if(publicReadController===controller)publicReadController=null;
    if (token === epoch) {
      publicPending = false;
      if(!$('grid').querySelector('tbody tr'))updateEmpty(0);
      connection();
      $('loadingPanel').hidden = true;
      $('grid').setAttribute('aria-busy', 'false');
      $('status').classList.remove('busy');
    }
  }
}
$('publicCompany').onchange=()=>{publicSite=$('publicCompany').value;publicLoad()};async function viewerLoad(){const token=++epoch;demoMode=false;autoDemo=false;guards=[];records.clear();$('viewerTitle').textContent='';working(true);try{const {data,error}=await client.functions.invoke('view-attendance',{body:{action:'read',token:viewerToken,pin:viewerPin,month:$('month').value}});if(token!==epoch)return;if(error||data?.error)throw Error('Link unavailable');if(data.pinRequired){viewerPin='';$('viewerGate').hidden=false;$('viewerError').textContent=data.denied?'Incorrect PIN or temporarily blocked.':'Enter your location PIN.';status('PIN required');return}$('viewerGate').hidden=true;$('viewerTitle').textContent=data.site.companies.name+' · '+data.site.name;guards=data.guards;records=new Map(data.attendance.map(x=>[x.guard_id+'|'+x.duty_date,x]));status('Read-only attendance')}catch{if(token!==epoch)return;viewerPin='';$('viewerTitle').textContent='';status('Attendance link unavailable. Contact your administrator.')}finally{if(token===epoch)working(false)}}$('viewerUnlock').onclick=()=>{viewerPin=$('viewerPin').value;$('viewerPin').value='';viewerLoad()};$('shareSite').onclick=async()=>{if(!owner()||!siteId)return;const scope=siteId;const pin=prompt('Optional access PIN (6–12 digits). Leave blank for link-only access.');if(pin===null)return;if(!confirm('Create a new link? Previous link will stop working.'))return;const b=$('shareSite');if(b.disabled)return;b.disabled=true;const pending=feedback('Creating viewer link…','pending');try{const {data,error}=await client.functions.invoke('view-attendance',{body:{action:'rotate',site:scope,pin}});if(error||!data?.token)throw Error('Unable to create link');if(scope!==siteId)return;const url=new URL(location.href);url.hash='view='+data.token;const d=$('shareDialog');$('shareUrl').value=url.href;$('shareQR').replaceChildren();d.showModal();try{const QR=await import('https://esm.sh/qrcode@1.5.4');const canvas=document.createElement('canvas');await QR.default.toCanvas(canvas,url.href,{width:220});$('shareQR').append(canvas)}catch{$('shareQR').textContent='QR unavailable; copy the link instead.'}feedback('Viewer link created')}catch(e){feedback(e.message||'Unable to create link','error')}finally{clearFeedback(pending);b.disabled=false}};$('copyShare').onclick=async()=>{try{await navigator.clipboard.writeText($('shareUrl').value);feedback('Link copied')}catch{$('shareUrl').select()}};$('revokeShare').onclick=async()=>{if(!owner()||!siteId||!confirm('Disable current viewer link?'))return;const b=$('revokeShare');if(b.disabled)return;b.disabled=true;const pending=feedback('Disabling link…','pending');try{const {data,error}=await client.functions.invoke('view-attendance',{body:{action:'revoke',site:siteId}});if(error||data?.error)throw Error('Unable to disable link');feedback('Viewer link disabled')}catch(e){feedback(e.message||'Unable to disable link','error')}finally{clearFeedback(pending);b.disabled=false}};$('closeShare').onclick=()=>$('shareDialog').close();
let ownerRequestGeneration=0;
async function refreshOwnerRequests(){
 if(!owner()||!accountId)return;
 const generation=++ownerRequestGeneration,account=accountId,button=$('ownerRequests'),label=$('ownerRequestCount');
 try{
  const {count,error}=await client.from('correction_requests').select('id',{count:'exact',head:true}).eq('status','pending');
  if(generation!==ownerRequestGeneration||account!==accountId||!owner())return;
  label.textContent=error||!Number.isInteger(count)?'Open inbox':count+' pending';
  button.dataset.pending=String(!error&&Number.isInteger(count)&&count>0);
 }catch{if(generation===ownerRequestGeneration&&account===accountId&&owner()){label.textContent='Open inbox';button.dataset.pending='false'}}
}
async function openReports(scope,inboxOnly=false){
 if(!role||(!scope&&inboxOnly&&!owner()))return;
 const d=$('reportCenter'),body=$('reportCenterBody'),generation=sessionGeneration,account=accountId;
 $('reportCenterTitle').textContent=inboxOnly?'Duty Requests':'MJ Security Services — Reports';
 body.textContent='Loading…';if(!d.open)d.showModal();
 try{
  const {reports}=await import('./reports.js?v=20261212-95');
  if(!d.open||generation!==sessionGeneration||account!==accountId)return;
  await reports(client,body,scope,$('month').value,inboxOnly,async approved=>{
   if(generation!==sessionGeneration||account!==accountId)return;
   if(owner())refreshOwnerRequests();
   if(approved&&editor()&&siteId&&(!scope||siteId===scope))await load();
  });
 }catch(e){if(d.open&&generation===sessionGeneration)body.textContent=e.message||'Unable to load requests'}
}
$('ownerReports').onclick=()=>openReports(null);
$('ownerRequests').onclick=()=>{if(owner())openReports(null,true)};
$('siteReports').onclick=()=>{if(editor())openReports(siteId)};
$('siteRequests').onclick=()=>{if(editor())openReports(siteId,true)};
$('closeReportCenter').onclick=()=>$('reportCenter').close();
$('reportCenter').addEventListener('close',()=>{if(owner())refreshOwnerRequests()});
// Local admin inactivity guard. Not a server-side token lifetime policy.
const ADMIN_IDLE_MS=30*60*1000, ADMIN_WARN_MS=60*1000;
let idleTimer=0,idleLast=0,idlePersisted=0,idleLocking=false,idleSignedOut=false,idleSavingSince=0,idleWriteCount=0;
const idleKey=id=>'mj-admin-activity-v1-'+id;
function idleStored(id){const raw=getPref(idleKey(id));if(raw===null)return null;const n=Number(raw);return Number.isFinite(n)&&n>=0?n:0}
function idleExpired(id){const n=idleStored(id);return n!==null&&(n===0||n>Date.now()+60000||Date.now()-n>=ADMIN_IDLE_MS)}
function hideIdleWarning(){const d=$('idleWarning');if(d.open)d.close()}
function stopIdleTimer(){clearTimeout(idleTimer);idleTimer=0;hideIdleWarning()}
function beginIdle(id,fresh){idleLocking=false;idleSignedOut=false;idleSavingSince=0;const saved=idleStored(id);idleLast=fresh||saved===null?Date.now():saved;idlePersisted=idleLast;savePref(idleKey(id),String(idleLast));scheduleIdle()}
function currentIdle(){const shared=idleStored(accountId);return shared===0?0:Math.max(idleLast,shared||0)}
function scheduleIdle(){clearTimeout(idleTimer);if(!accountId||!role||idleLocking)return;const left=ADMIN_IDLE_MS-(Date.now()-currentIdle());idleTimer=setTimeout(checkIdle,Math.max(0,left>ADMIN_WARN_MS?left-ADMIN_WARN_MS:Math.min(left,1000)))}
function checkIdle(){if(!accountId||!role||idleLocking)return;const left=ADMIN_IDLE_MS-(Date.now()-currentIdle());if(left<=0){
 // Allow only a short grace for a write already underway, not background reads.
 if((dailySaving||idleWriteCount>0)&&(!idleSavingSince||Date.now()-idleSavingSince<30000)){idleSavingSince ||= Date.now();idleTimer=setTimeout(checkIdle,500);return}
 void idleLogout(accountId);return
 }if(left<=ADMIN_WARN_MS){const d=$('idleWarning');$('idleCountdown').textContent=Math.ceil(left/1000)+' seconds';$('idleDraftNotice').hidden=!($('dailyDialog').open&&dirtyDaily().length);if(!document.hidden&&!d.open)d.showModal()}else hideIdleWarning();scheduleIdle()}
function idleActivity(e){if(!e.isTrusted||!accountId||!role||idleLocking)return;if($('idleWarning').open&&e.target instanceof Node&&$('idleWarning').contains(e.target))return;if(Date.now()-currentIdle()>=ADMIN_IDLE_MS){e.preventDefault();e.stopImmediatePropagation();checkIdle();return}idleLast=Date.now();idleSavingSince=0;if(idleLast-idlePersisted>=5000||$('idleWarning').open){idlePersisted=idleLast;savePref(idleKey(accountId),String(idleLast))}hideIdleWarning();scheduleIdle()}
async function idleLogout(id){if(idleLocking)return;idleLocking=true;stopIdleTimer();savePref(idleKey(id),'0');const discarded=$('dailyDialog').open&&dirtyDaily().length>0;
 stopSync();clearTimeout(dailyTimer);++sessionGeneration;++epoch;publicReadController?.abort();profileController?.abort();accountId='';role='';siteId=null;publicSite='';busy=false;publicPending=false;demoMode=false;autoDemo=false;personal=null;picks.clear();undoStack=[];redoStack=[];dailyDraft.clear();dailyScope=null;dailyCopying=false;dailySelected.clear();dailyHistory=[];
 for(const d of document.querySelectorAll('dialog[open]'))d.close();$('dailyRows').replaceChildren();$('ownerConsole').replaceChildren();$('ownerConsole').hidden=true;$('adminHome').hidden=true;$('siteBar').hidden=true;$('app').hidden=true;$('admin').hidden=false;$('logout').hidden=true;$('role').textContent='VIEW ONLY';clearPublicRegister();showCompanyDirectory(true);
 idleSignedOut=true;$('login').hidden=false;$('password').value='';$('signIn').disabled=true;$('loginError').textContent='Session expired after 30 minutes of inactivity. Sign in again.'+(discarded?' Unsaved daily entries were not committed; review attendance before entering them again.':'');
 try{const result=await client.auth.signOut({scope:'local'});if(result?.error)throw result.error}catch{$('loginError').textContent+=' Sign-out could not reach the server; reconnect before signing in.'}finally{$('signIn').disabled=false;idleLocking=false}
}
for(const type of ['pointerdown','keydown','input','wheel','touchstart'])document.addEventListener(type,idleActivity,{capture:true,passive:false});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkIdle()});window.addEventListener('focus',checkIdle);window.addEventListener('pageshow',checkIdle);
window.addEventListener('pagehide',()=>{if(accountId&&role&&!idleLocking&&currentIdle()>0)savePref(idleKey(accountId),String(currentIdle()))});
window.addEventListener('storage',e=>{if(accountId&&e.key===idleKey(accountId)){if(e.newValue==='0'){void idleLogout(accountId);return}checkIdle()}});
$('idleStay').onclick=()=>{if(accountId&&role&&!idleLocking&&Date.now()-currentIdle()<ADMIN_IDLE_MS){idleLast=Date.now();idlePersisted=idleLast;savePref(idleKey(accountId),String(idleLast));hideIdleWarning();scheduleIdle()}};
$('idleWarning').addEventListener('cancel',e=>{e.preventDefault();if(accountId&&role&&Date.now()-currentIdle()<ADMIN_IDLE_MS){idleLast=Date.now();idlePersisted=idleLast;savePref(idleKey(accountId),String(idleLast));hideIdleWarning();scheduleIdle()}});

client.auth.onAuthStateChange((event,session) => {
  if (accountId && (event === 'SIGNED_OUT' || (session && session.user.id !== accountId))) {
    stopIdleTimer();
    stopSync();
    ++sessionGeneration;
    ++epoch;
    role = '';
    accountId = '';
    siteId = null;
    picks.clear();
    undoStack = [];
    redoStack = [];
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    clearPublicRegister();
    $('adminHome').hidden = true;
    $('ownerConsole').replaceChildren();
    setTimeout(() => start().catch(() => status('Refresh to reconnect')),0);
  }
});
window.addEventListener('pageshow',()=>{const previous=$('month').value;const current=resetOpeningMonth();if(previous!==current){selected=null;picks.clear();if(!$('app').hidden)load();}});
start().catch(e=>{console.error('Startup failed',e);$('login').hidden=false;$('loginError').textContent='Dashboard could not load: '+e.message});


function refreshMissing(){
 const panel=$('missingNotice');if(!panel)return;
 panel.hidden=!editor()||demoMode||busy||loadFailed||loadedMonth!==$('month').value;
 if(panel.hidden)return;
 const today = localToday();
 const missingDates = [];
 let missing = 0, partial = 0;
 const lastDay=days();
 for (let d = 1; d <= lastDay; d++) {
   const day = date(d);
   if (day >= today) break;
   let count = 0;
   for (const g of guards) {
     if (day < g.joined_on || (g.left_on && day > g.left_on)) continue;
     const a = records.get(g.id+'|'+day)||{};
     if (!a.day_status && !a.night_status) {missing++; count++;}
     else if (!a.day_status || !a.night_status) {partial++; count++;}
   }
   if (count) missingDates.push([day,count]);
 }
 const shiftSummaries=[];
 if (today.slice(0,7) === $('month').value) {
   const active = guards.filter(g => g.joined_on <= today && (!g.left_on || g.left_on >= today));
   for (const [label,key,target] of [['Day','day_status',siteTargets.day_target],['Night','night_status',siteTargets.night_target]]) {
     const marks = active.map(g => rec(g,Number(today.slice(-2)))[key]);
     shiftSummaries.push(describeShift(label,marks.filter(s => s === 'P').length,marks.filter(s => !s).length,target));
   }
 }
 const key=JSON.stringify([siteId,$('month').value,locked,missing,partial,missingDates,shiftSummaries]);
 if(panel.dataset.summaryKey===key)return;
 const expanded = panel.querySelector('details')?.open;
 panel.replaceChildren(...shiftSummaries.map(text=>el('div',text)));
 panel.dataset.summaryKey=key;
 const details = el('details','');
 details.open = !!expanded;
 details.append(el('summary',missing+' unmarked guard-days · '+partial+' partially marked'));
 for (const [day,count] of missingDates) {
   const button = el('button',day+' · '+count+' to review');
   button.disabled = locked;
   button.onclick = () => openDaily(day);
   details.append(button);
 }
 const inbox = el('button','Duty requests');
 inbox.onclick = () => openReports(siteId,true);
 panel.append(details,inbox);
}
let feedbackTimer;
function savedFeedback(){const n=$('saveFeedback');if(!n)return;n.hidden=false;n.textContent='✓ Attendance saved';clearTimeout(feedbackTimer);feedbackTimer=setTimeout(()=>{n.hidden=true},2500)}
function safeRefresh(){if(navigator.onLine&&!busy&&!publicPending&&!demoMode&&!picks.size&&!document.hidden&&$('login').hidden&&$('adminHome').hidden&&!document.querySelector('dialog[open]'))load({background:true})}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)safeRefresh()});
window.addEventListener('online',safeRefresh);
// Retry only the existing scoped draft, through the normal conflict-checked writer.
window.addEventListener('online',()=>{if($('dailyDialog').open&&dailyScope===siteId&&!dailySaving&&dirtyDaily().length){dailyFeedback();if($('dailyAuto').checked)queueDaily()}});
window.addEventListener('beforeunload',event=>{if($('dailyDialog').open&&(dailySaving||dirtyDaily().length)){event.preventDefault();event.returnValue=''}});


function singleDayActive(){return $('weekView')?.value==='day'&&days()>0}
function readingDate(ds=days()){const month=$('month').value,field=$('readDay'),today=localToday();let day=field.value;if(!day||day.slice(0,7)!==month||Number(day.slice(-2))>ds)day=month===today.slice(0,7)?today:month+'-01';field.min=month+'-01';field.max=month+'-'+String(ds).padStart(2,'0');if(field.value!==day)field.value=day;return Number(day.slice(-2))||1}
function registerDays(ds){const control=$('weekView');if(singleDayActive())return [readingDate(ds)];let w=Number(control?.value||0);if(w&&((w-1)*7>=ds)){w=0;if(control)control.value='0';}return Array.from({length:ds},(_,i)=>i+1).filter(d=>!w||Math.ceil(d/7)===w)}
function activeOnReadDate(g,k){return (!g.joined_on||k>=g.joined_on)&&(!g.left_on||k<=g.left_on)}
function updateReadingTools(single,visibleDays){const tools=$('singleDayTools');tools.hidden=!single;if(single){const d=visibleDays[0],k=date(d);let day=0,night=0,ot=0,absent=0,pending=0;for(const g of guards){if(!activeOnReadDate(g,k))continue;const r=records.get(g.id+'|'+k)||{},a=r.day_status==='P',b=r.night_status==='P';day+=Number(a);night+=Number(b);ot+=Number(a&&b);absent+=Number(r.day_status==='A'&&r.night_status==='A');pending+=Number(!r.day_status&&!r.night_status)}for(const [id,value] of [['readDayCount',day],['readNightCount',night],['readOTCount',ot],['readAbsentCount',absent],['readPendingCount',pending]])changeText($(id),value);$('readPrevDay').disabled=d<=1;$('readNextDay').disabled=d>=days()}updateFocusTools()}
function searchMatches(query){const q=query.trim().toLowerCase(),matched=matchingGuards(guards,query,!editor());if(!q)return matched;const ids=new Set(matched.map(g=>g.id));return guards.filter(g=>ids.has(g.id)||String(g.rank||'').toLowerCase().includes(q))}
function registerMatcher(visibleDays=registerDays(days()),matchedGuards=searchMatches($('search').value)){const f=$('attendanceFilter')?.value||'all',today=localToday(),single=singleDayActive(),matched=new Set(matchedGuards.map(g=>g.id)),keys=visibleDays.map(date);return g=>{if(!matched.has(g.id)||(single&&!activeOnReadDate(g,keys[0])))return false;if(f==='all')return true;const prefix=g.id+'|';return keys.some(day=>{const a=records.get(prefix+day)||{};if(!activeOnReadDate(g,day))return false;return f==='ot'?a.day_status==='P'&&a.night_status==='P':f==='day'?a.day_status==='P':f==='night'?a.night_status==='P':f==='present'?a.day_status==='P'||a.night_status==='P':f==='absent'?(single?a.day_status==='A'&&a.night_status==='A':a.day_status==='A'||a.night_status==='A'):(single||day<today)&&!a.day_status&&!a.night_status})}}
function updateReadCross(bodyReady=false){const table=$('grid').querySelector('table');if(!table)return;const d=!bulkPicking()&&selected?.date?.slice(0,7)===$('month').value?Number(selected.date.slice(-2)):0;const sections=bodyReady?[table.tHead,table.tFoot]:[table];for(const section of sections){if(!section)continue;for(const n of section.querySelectorAll('.read-cross'))if(Number(n.dataset.day)!==d)n.classList.remove('read-cross');if(d)for(const n of section.querySelectorAll('[data-day="'+d+'"]'))if(!n.classList.contains('read-cross'))n.classList.add('read-cross')}}
function changeReadDay(delta){const d=readingDate()+delta;if(d<1||d>days())return;$('readDay').value=date(d);render();$('grid').scrollLeft=0}
$('readPrevDay').onclick=()=>changeReadDay(-1);$('readNextDay').onclick=()=>changeReadDay(1);$('readToday').onclick=jumpToday;
$('readDay').onchange=()=>{readingDate();render();$('grid').scrollLeft=0};
$('weekView')?.addEventListener('change',()=>{if(singleDayActive()&&$('grid').classList.contains('summary-view'))$('registerView').click();render();$('grid').scrollLeft=0});
$('attendanceFilter')?.addEventListener('change',render);

$('shareWhatsApp')?.addEventListener('click',()=>{if(!personal)return;const {g,month,n,o,t,demo}=personal;const message=(demo?'SAMPLE DATA\n':'')+'MJ Security Services\n'+g.name+' · '+month+'\nDuty: '+n+' | OT: '+o+' | Total: '+t;window.open('https://wa.me/?text='+encodeURIComponent(message),'_blank','noopener,noreferrer')});

async function downloadPdf(personalOnly) {
  const chosen = personalOnly ? guards.filter(g => g.id === personal?.g.id) : guards;
  if (busy || !chosen.length) return;
  const button = $(personalOnly ? 'personalPdf' : 'registerPdf');
  const label = button.textContent;
  const month = $('month').value, scope = siteId || publicSite, sample = demoMode;
  const snapshot = {month, location:siteLabel || $('viewerTitle').textContent, sample, days:days(), personal:personalOnly,
    rows:chosen.map(g => ({name:g.name, counts:counts(g),
      marks:Array.from({length:days()}, (_,i) => ['day','night'].map(s => shiftMark(rec(g,i+1),s) || '–'))}))};
  button.disabled = true;
  button.textContent = 'Preparing PDF…';
  button.setAttribute('aria-busy','true');
  try {
    const {downloadAttendance} = await import('./attendance-pdf.js?v=32');
    button.textContent = 'Generating PDF…';
    await downloadAttendance(snapshot, () => month === $('month').value && scope === (siteId || publicSite) && sample === demoMode && guards.some(g => g.id === chosen[0].id));
  } catch {
    alert('PDF download failed. Try again or use the browser print option.');
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    button.textContent = label;
  }
}
$('registerPdf').onclick = () => downloadPdf(false);
$('personalPdf').onclick = () => downloadPdf(true);

$('personalPrint').onclick = () => {
  if (!personal || !$('report').open) return;
  document.body.classList.add('printing-personal');
  window.addEventListener('afterprint', () => document.body.classList.remove('printing-personal'), {once:true});
  window.print();
};

// UPDATE LIFECYCLE: the loaded entry URL identifies the running build.
// Never acknowledge an update until that build (or a newer one) actually runs.
const installedVersion = new URL(import.meta.url).searchParams.get('v');
const updateAttemptKey='mj-update-attempt:'+new URL('./index.html',import.meta.url).pathname;
let lastVersionCheck=0,updateTarget='',versionCheckGeneration=0,versionController=null,updateNavigating=false,volatileAttempt=null;
function readUpdateAttempt(){try{return JSON.parse(sessionStorage.getItem(updateAttemptKey)||'null')||volatileAttempt}catch{return volatileAttempt}}
function rememberUpdateAttempt(version,phase){volatileAttempt={version,phase};try{sessionStorage.setItem(updateAttemptKey,JSON.stringify(volatileAttempt))}catch{}}
function clearUpdateAttempt(){volatileAttempt=null;try{sessionStorage.removeItem(updateAttemptKey)}catch{}}
function updateDestination(page,moduleUrl,version,nonce,phase='reload'){
 const url=new URL('./index.html',moduleUrl),current=new URL(page);
 url.search=current.search;url.hash=current.hash;
 url.searchParams.delete('_check');url.searchParams.set('_update',version);url.searchParams.set('_fresh',String(nonce));url.searchParams.set('_update_phase',phase);return url;
}
function updateDecision(target,installed,atLoad,requested,requestedPhase,canReload){
 if(!isNewerBuild(target,installed))return 'current';
 const phase=atLoad?.version===target?atLoad.phase:null;
 if(requested===target){
  if(requestedPhase==='retry'||phase==='retry')return 'retry-message';
  return canReload?'retry':'retry-message';
 }
 if(phase==='notice')return canReload?'reload':'notice';
 if(phase==='reload')return canReload?'retry':'retry-message';
 if(phase==='retry')return 'retry-message';
 return 'notice';
}
const initialUpdateAttempt=readUpdateAttempt();
{const url=new URL(location.href),requested=url.searchParams.get('_update');
 if(requested&&!isNewerBuild(requested,installedVersion)){
  for(const key of ['_update','_fresh','_update_phase','_check'])url.searchParams.delete(key);
  historyReplace(url);
 }
 if(initialUpdateAttempt?.version&&!isNewerBuild(initialUpdateAttempt.version,installedVersion))clearUpdateAttempt();
}
function historyReplace(url){try{window.history.replaceState(window.history.state,'',url.href)}catch{}}
function editingInProgress() {
 return busy||picks.size>0||!!document.querySelector('dialog[open]')||
  !$('login').hidden||(!$('adminHome').hidden&&!!$('ownerConsole').querySelector(':focus, form[data-edited]'));
}
function navigateUpdate(phase){
 if(updateNavigating||!updateTarget||!navigator.onLine||editingInProgress())return;
 updateNavigating=true;rememberUpdateAttempt(updateTarget,phase);
 const url=updateDestination(location.href,import.meta.url,updateTarget,Date.now(),phase);
 $('applyUpdate').disabled=true;$('updateMessage').textContent='Updating app…';
 try{location.replace(url.href)}catch{updateNavigating=false;$('applyUpdate').disabled=false;$('updateMessage').textContent='Update could not load. Retry.'}
}
async function checkVersion(){
 if(!navigator.onLine||document.hidden||updateNavigating||Date.now()-lastVersionCheck<60000)return;
 lastVersionCheck=Date.now();const generation=++versionCheckGeneration;versionController?.abort();const controller=new AbortController();versionController=controller;
 try{
  const url=new URL('./index.html',import.meta.url);url.searchParams.set('_check',String(Date.now()));
  const response=await fetch(url,{cache:'no-store',signal:controller.signal});if(!response.ok)return;
  const markup=await response.text();if(generation!==versionCheckGeneration)return;
  const doc=new DOMParser().parseFromString(markup,'text/html');
  const expectedPath=new URL('./app.js',import.meta.url).pathname;
  const module=Array.from(doc.querySelectorAll('script[type="module"][src]')).find(x=>{try{const u=new URL(x.getAttribute('src'),url);return u.origin===url.origin&&u.pathname===expectedPath}catch{return false}});
  if(!module)return;const version=new URL(module.getAttribute('src'),url).searchParams.get('v');if(!/^\d{8}-\d+$/.test(version||''))return;
  updateTarget=isNewerBuild(version,installedVersion)?version:'';
  if(!updateTarget){$('updateNotice').hidden=true;$('applyUpdate').disabled=false;const attempt=readUpdateAttempt();if(attempt?.version&&!isNewerBuild(attempt.version,installedVersion))clearUpdateAttempt();return}
  const current=new URL(location.href);
  const decision=updateDecision(updateTarget,installedVersion,initialUpdateAttempt,current.searchParams.get('_update'),current.searchParams.get('_update_phase'),!editingInProgress());
  if(decision==='reload'||decision==='retry'){navigateUpdate(decision);return}
  $('updateNotice').hidden=false;$('applyUpdate').disabled=false;
  if(decision==='retry-message'){$('updateMessage').textContent='Update could not load. Retry when connected.';$('applyUpdate').textContent='Retry update';}
  else{$('updateMessage').textContent='A new version is available.';$('applyUpdate').textContent='Update app';const attempt=readUpdateAttempt();if(attempt?.version!==updateTarget)rememberUpdateAttempt(updateTarget,'notice');}
 }catch{/* Keep working when the version check is offline. */}finally{if(versionController===controller)versionController=null}
}
$('ownerConsole').addEventListener('input',event=>{const form=event.target.closest('form');if(form)form.dataset.edited='true'});
$('applyUpdate').onclick=()=>{
 if(editingInProgress()){$('updateMessage').textContent='Finish your current edit or close the open form to update.';return}
 if(!updateTarget){$('updateNotice').hidden=true;return}
 if(!navigator.onLine){$('updateMessage').textContent='Reconnect to update the app.';return}
 navigateUpdate('reload');
};
window.addEventListener('online',()=>{lastVersionCheck=0;checkVersion()});
window.addEventListener('pageshow',event=>{if(event.persisted){updateNavigating=false;$('applyUpdate').disabled=false;lastVersionCheck=0;checkVersion()}});
document.addEventListener('visibilitychange',checkVersion);
setInterval(checkVersion,300000);
checkVersion();

function renderAdminSummary(){
 const nav=$('adminMobileNav');nav.hidden=!editor()||demoMode;
 const today=localToday(),box=$('adminToday');if(!editor()||$('month').value!==today.slice(0,7)){if(box.childElementCount)box.replaceChildren();changeText($('adminShiftSummary'),'');return;}
 const eligible=guards.filter(g=>g.joined_on<=today&&(!g.left_on||g.left_on>=today));
 const todayRows=eligible.map(g=>records.get(g.id+'|'+today)||{}),present=todayRows.filter(r=>r.day_status==='P'||r.night_status==='P').length,absent=todayRows.filter(r=>r.day_status==='A'&&r.night_status==='A').length,pending=todayRows.filter(r=>!r.day_status&&!r.night_status).length;
 for(const [i,[label,value]] of [['Guards',eligible.length],['Present',present],['Absent',absent],['Pending',pending]].entries()){let card=box.children[i];if(!card){card=el('div');card.append(el('strong',value),el('span',label));box.append(card)}else{changeText(card.firstElementChild,value);changeText(card.lastElementChild,label)}}
 changeText($('adminTodayDate'),today+' · '+siteLabel);const dayCount=todayRows.filter(r=>r.day_status==='P').length,nightCount=todayRows.filter(r=>r.night_status==='P').length,otCount=todayRows.filter(r=>r.day_status==='P'&&r.night_status==='P').length;changeText($('adminShiftSummary'),'Day shift '+dayCount+' · Night shift '+nightCount+' · OT '+otCount);
 const shortages=['day','night'].map(shift=>{return describeShift(shift[0].toUpperCase()+shift.slice(1),todayRows.filter(r=>r[shift+'_status']==='P').length,todayRows.filter(r=>!r[shift+'_status']).length,siteTargets[shift+'_target'])});changeText($('adminShortage'),shortages.join(' · '));
}
$('adminNavHome').onclick=async()=>{if(busy)return;if($('month').value!==localToday().slice(0,7)){$('month').value=localToday().slice(0,7);await load()}renderAdminSummary();$('adminDashboard').showModal()};
$('adminNavDuty').onclick=()=>$('dailyEntry').click();$('adminNavGuards').onclick=()=>$('manageGuards').click();$('adminNavReports').onclick=()=>$('siteReports').click();$('adminNavMore').onclick=()=>$('navMore').click();
$('adminDashboardClose').onclick=()=>$('adminDashboard').close();
for(const [id,target] of [['homeDuty','dailyEntry'],['homeGuards','manageGuards'],['homeReports','siteReports']])$(id).onclick=()=>{$('adminDashboard').close();$(target).click()};

if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});

function placeViewerControls(active){const line=$('viewerSearchLine');if(!line)return;for(const id of ['search','more']){const node=$(id);if(!viewerControlHomes.has(id)){const anchor=document.createComment(id+' home');node.before(anchor);viewerControlHomes.set(id,anchor)}const anchor=viewerControlHomes.get(id);if(active&&node.parentNode!==line){if(id==='search')line.prepend(node);else line.append(node)}else if(!active&&node.parentNode===line)anchor.after(node)}}
function renderViewerHome(){const panel=$('viewerHome');if(!panel)return;panel.hidden=!!role||demoMode||!matchMedia('(max-width:600px)').matches;document.body.classList.toggle('viewer-home-mode',!panel.hidden);placeViewerControls(!panel.hidden);if(panel.hidden){panel.dataset.zoomReady='';return;}if(!panel.dataset.zoomReady){panel.dataset.zoomReady='1';if(matchMedia('(max-width:600px)').matches){let z=75;try{z=Number(localStorage.getItem('mj-viewer-mobile-zoom'))||75}catch{}$('zoom').value=Math.max(40,Math.min(150,z));$('pct').textContent=$('zoom').value+'%'}}$('viewerZoomSlider').value=$('zoom').value;$('viewerZoomValue').textContent=$('zoom').value+'%';const m=$('month').value;const d=new Date(m+'-01T12:00:00');$('viewerMonthLabel').textContent=Number.isNaN(d.getTime())?'Attendance':d.toLocaleDateString('en-IN',{month:'long',year:'numeric'});const rememberedId=remembered(),g=guards.find(x=>x.id===rememberedId);changeText($('viewerPersonalButton'),g?'My attendance · '+g.name:'My attendance');$('viewerPersonalButton').setAttribute('aria-label',g?'My attendance · '+g.name:'My attendance');$('viewerPersonalButton').title=g&&m===localToday().slice(0,7)?'Today: '+personalDay(g,Number(localToday().slice(-2))).label:'Open your personal attendance';changeText($('viewerGuardCount'),guards.length?guards.length+' guards in register':'');}
$('viewerPrev').onclick=()=>moveMonth(-1);$('viewerNext').onclick=()=>moveMonth(1);$('viewerCurrent').onclick=jumpToday;$('viewerPersonalButton').onclick=()=>{const g=guards.find(x=>x.id===remembered());if(g){openPersonal(g);return}$('search').focus();$('search').scrollIntoView({block:'nearest'});};$('viewerMonthLabel').onclick=()=>{const m=$('month');try{if(m.showPicker)m.showPicker();else m.focus()}catch{m.focus()}};

for(const [id,delta] of [['viewerZoomOut',-10],['viewerZoomIn',10]])$(id).onclick=()=>{const z=$('zoom');z.value=Math.max(Number(z.min),Math.min(Number(z.max),Number(z.value)+delta));z.oninput()};

$('viewerZoomSlider').oninput=()=>{const z=$('zoom');z.value=$('viewerZoomSlider').value;z.oninput()};

$('viewerFit').onclick=()=>{const z=$('zoom'),grid=$('grid'),table=grid.querySelector('table');if(!table||grid.classList.contains('single-day-view')||grid.classList.contains('summary-view'))return;z.value=String(fitPercent(table.getBoundingClientRect().width,grid.clientWidth,Number(z.value),Number(z.min),100));z.oninput();if(grid.querySelector('table')?.getBoundingClientRect().width>grid.clientWidth+2)status('Fit limited for readability · swipe to see remaining dates')};
function updateFocusTools(){const toolbar=$('registerFocusTools');if(!toolbar)return;const search=$('focusSearch');if(search.value!==$('search').value)search.value=$('search').value;changeText($('focusZoomValue'),singleDayActive()?'Fit':$('zoom').value+'%');const range=$('focusRange'),month=$('month').value;changeText(range,singleDayActive()?$('readDay').value:month);$('focusZoomOut').disabled=$('focusZoomIn').disabled=singleDayActive()||$('grid').classList.contains('summary-view');if(document.body.classList.contains('viewer-focus'))document.body.style.setProperty('--focus-toolbar-height',toolbar.getBoundingClientRect().height+'px')}
function exitViewerFocus(){document.body.classList.remove('viewer-focus');$('viewerFocus').setAttribute('aria-pressed','false');$('full').textContent='Full screen'}
function toggleViewerFocus(){const active=document.body.classList.toggle('viewer-focus');$('viewerFocus').setAttribute('aria-pressed',String(active));$('full').textContent=active?'Exit full screen':'Full screen';updateFocusTools()}
$('viewerFocus').onclick=toggleViewerFocus;
const focusToolbar=el('div');focusToolbar.id='registerFocusTools';focusToolbar.setAttribute('role','group');focusToolbar.setAttribute('aria-label','Full screen register controls');
const focusRange=el('span','');focusRange.id='focusRange';const focusSearch=el('input');focusSearch.id='focusSearch';focusSearch.type='search';focusSearch.placeholder='Search guard';focusSearch.setAttribute('aria-label','Search guard in full screen');focusSearch.oninput=()=>{$('search').value=focusSearch.value;$('search').dispatchEvent(new Event('input',{bubbles:true}))};
const focusButton=(id,label,fn)=>{const b=el('button',label);b.id=id;b.type='button';b.onclick=fn;return b};
const focusZoomValue=el('output','');focusZoomValue.id='focusZoomValue';const focusExit=focusButton('viewerFocusExit','Exit focus',exitViewerFocus);
focusToolbar.append(focusRange,focusSearch,focusButton('focusToday','Today',jumpToday),focusButton('focusZoomOut','−',()=>$('viewerZoomOut').click()),focusZoomValue,focusButton('focusZoomIn','+',()=>$('viewerZoomIn').click()),focusExit);document.body.append(focusToolbar);
window.addEventListener('resize',updateFocusTools);document.addEventListener('keydown',e=>{if(e.key==='Escape')exitViewerFocus()});
// Restore the standard desktop toolbar when crossing the compact viewport boundary.
matchMedia('(max-width:600px)').addEventListener('change',()=>{if(!role&&!demoMode){if(!matchMedia('(max-width:600px)').matches){let z=100;try{z=Number(localStorage.getItem('mj-zoom'))||100}catch{}$('zoom').value=Math.max(40,Math.min(150,z));$('pct').textContent=$('zoom').value+'%';}render();}});
