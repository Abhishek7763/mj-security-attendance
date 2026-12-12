import {markLabel,stateLabel,markSelect} from './duty-requests.mjs?v=92';
import {feedback,clearFeedback} from './feedback.mjs?v=88';
import {shiftCoverage} from './manpower.mjs';
export async function reports(db,root,scope,month,inboxOnly=false,onReviewed=()=>{}){
const el=(t,s='')=>{const x=document.createElement(t);x.textContent=s;return x};const check=r=>{if(r.error)throw r.error;return r.data};const page=async f=>{let all=[];for(let i=0;;i+=500){const a=check(await f().range(i,i+499));all.push(...a);if(a.length<500)return all}};
const msg=el('p'), controls=el('div'), output=el('div');root.replaceChildren(controls,msg,output);
const m=el('input');m.type='month';m.value=month;const sel=el('select');const sites=await page(()=>db.from('locations').select('id,name,day_target,night_target,company_id,companies(name)').order('id'));const allowed=sites.filter(s=>!scope||s.id===scope);const opt=(v,n)=>{const o=el('option',n);o.value=v;sel.append(o)};opt('all','All accessible locations');for(const s of allowed)opt(s.id,(s.companies?.name||'Company')+' / '+s.name);for(const s of allowed.filter((s,i,a)=>a.findIndex(x=>x.company_id===s.company_id)===i))opt('c:'+s.company_id,'Company: '+(s.companies?.name||'Company'));if(scope)sel.value=scope;sel.setAttribute('aria-label','Location');m.setAttribute('aria-label','Request month');const allMonths=el('input');allMonths.type='checkbox';allMonths.checked=inboxOnly&&!scope;allMonths.setAttribute('aria-label','All months');const allLabel=el('label',' All months');allLabel.className='mj-request-all-months';allLabel.prepend(allMonths);m.disabled=inboxOnly&&allMonths.checked;
let sheets={},busy=false;const btn=(n,fn)=>{const b=el('button',n);b.onclick=async()=>{if(busy)return;busy=true;b.disabled=true;b.textContent='Working…';const pending=feedback('Preparing report…','pending');try{await fn();feedback(n==='Print / Save PDF'?'Print dialog opened':n==='Download Excel'?'Excel download prepared':'Report ready')}catch(e){msg.textContent=e.message||'Report failed';feedback(msg.textContent,'error')}finally{busy=false;b.disabled=false;b.textContent=n;clearFeedback(pending)}};controls.append(b);return b};controls.append(m,sel);if(inboxOnly)controls.append(allLabel);
const filterChanged=()=>{sheets={};output.replaceChildren();m.disabled=inboxOnly&&allMonths.checked;msg.textContent=inboxOnly?'Select Refresh inbox to view requests.':'Generate report for the new selection.'};
m.onchange=sel.onchange=allMonths.onchange=filterChanged;
function table(title,rows){output.append(el('h3',title));const t=el('table');for(const [i,row] of rows.entries()){const tr=t.insertRow();for(const v of row){const td=el(i?'td':'th',String(v??''));tr.append(td)}}const wrap=el('div');wrap.className='report-table-scroll';wrap.append(t);output.append(wrap)}
function correctionActions(requests) {
  output.append(el('h3','Duty requests · '+requests.filter(x=>x.status==='pending').length+' pending'));
  if (!requests.some(x => x.status === 'pending')) output.append(el('p','No pending corrections for this selection.'));
  const pendingRows=requests.filter(x=>x.status==='pending'),groups=new Map();
  for(const x of pendingRows){if(x.request_batch&&x.requested_mark){if(!groups.has(x.request_batch))groups.set(x.request_batch,[]);groups.get(x.request_batch).push(x)}}
  for(const [batch,rows] of groups){
    rows.sort((a,b)=>a.duty_date.localeCompare(b.duty_date));const card=el('section');card.className='mj-request-review';
    card.append(el('h4',rows[0].name+' · '+rows.length+' date(s)'),el('p', (rows[0].location_label?rows[0].location_label+' · ':'')+'Public request · Unverified sender'));
    const list=el('div');list.className='mj-request-batch-list';const selected=[];
    for(const x of rows){const row=el('div');row.className='mj-request-batch-row';const box=el('input');box.type='checkbox';box.checked=true;box.setAttribute('aria-label','Review '+x.duty_date);const info=el('div');info.append(el('strong',x.duty_date),el('small','Recorded: '+stateLabel(x.expected_state)),el('small','Requested: '+markLabel(x.requested_mark)));const mark=markSelect(x.requested_mark);mark.setAttribute('aria-label','Approve as '+x.duty_date);row.append(box,info,mark);list.append(row);selected.push({x,box,mark})}
    const actions=el('div');actions.className='mj-request-actions';const approve=el('button','Approve selected'),reject=el('button','Reject selected'),note=el('p');note.className='mj-request-status';approve.className='mj-request-primary';let working=false;
    const sync=()=>{const n=selected.filter(y=>y.box.checked).length;approve.disabled=reject.disabled=working||!n;approve.textContent='Approve '+n;reject.textContent='Reject '+n};for(const y of selected)y.box.onchange=sync;
    async function review(yes){
      if(working)return;const changes=selected.filter(y=>y.box.checked).map(y=>({id:y.x.id,mark:yes?y.mark.value:null}));if(!changes.length||!confirm((yes?'Approve and save ':'Reject ')+changes.length+' date(s)?'))return;
      working=true;sync();for(const y of selected)y.box.disabled=y.mark.disabled=true;const pending=feedback('Reviewing requests…','pending');let saved=false;
      try{const n=check(await db.rpc('mj_review_duty_batch',{p_batch:batch,p_approve:yes,p_changes:changes}));if(n!==changes.length)throw Error('Review not confirmed');saved=true;feedback(yes?'Attendance saved · '+n+' approved':n+' rejected');await onReviewed(yes);await load()}
      catch(e){note.textContent=saved?'Review saved, but refresh failed.':e.message||'Review failed';note.dataset.kind=saved?'warning':'error';feedback(note.textContent,saved?'warning':'error');if(!saved){working=false;for(const y of selected)y.box.disabled=y.mark.disabled=false;sync()}}
      finally{clearFeedback(pending)}
    }
    approve.onclick=()=>review(true);reject.onclick=()=>review(false);actions.append(approve,reject);card.append(list,actions,note);output.append(card);sync();
  }
  for (const x of pendingRows.filter(x=>!x.request_batch||!x.requested_mark)) {
    if(x.requested_mark){
      const row=el('section');row.className='mj-request-review';const title=el('h4',x.name+' · '+x.duty_date),comparison=el('div');comparison.className='mj-request-compare';
      const before=el('div'),after=el('div');before.append(el('small','Recorded when requested'),el('strong',stateLabel(x.expected_state)));after.append(el('small','Requested'),el('strong',markLabel(x.requested_mark)));comparison.append(before,after);
      const selection=markSelect(x.requested_mark);selection.setAttribute('aria-label','Approve as');const label=el('label','Approve as');label.append(selection);
      const actions=el('div');actions.className='mj-request-actions';const approve=el('button','Approve & save'),reject=el('button','Reject');approve.className='mj-request-primary';const note=el('p');note.className='mj-request-status';
      let working=false;async function review(approved){
        if(working)return;if(!confirm(approved?'Approve this duty correction and update attendance?':'Reject this request?'))return;working=true;approve.disabled=reject.disabled=selection.disabled=true;const pending=feedback('Reviewing request…','pending');let saved=false;
        try{check(await db.rpc('mj_review_duty_request',{p_request:x.id,p_approve:approved,p_mark:approved?selection.value:null}));saved=true;note.textContent=approved?'Approved · Attendance saved':'Request rejected';note.dataset.kind='success';feedback(note.textContent);await onReviewed(approved);await load()}
        catch(e){note.textContent=saved?'Saved, but inbox refresh failed.':e.message||'Review failed';note.dataset.kind=saved?'warning':'error';feedback(note.textContent,saved?'warning':'error');if(!saved){approve.disabled=reject.disabled=selection.disabled=false;working=false}}
        finally{clearFeedback(pending)}
      }
      approve.onclick=()=>review(true);reject.onclick=()=>review(false);actions.append(approve,reject);row.append(title,el('p',x.location_label||''),comparison,label,actions,note);output.append(row);continue;
    }
    const row = el('p',x.name+' · '+x.duty_date+' · '+x.message+' ');
    for (const status of ['resolved','rejected']) {
      const button = el('button',status === 'resolved'?'Resolve':'Reject');
      button.onclick = async () => {
        for (const b of row.querySelectorAll('button')) b.disabled = true;
        const pending=feedback('Updating correction…','pending');let saved=false;
        try {
          check(await db.from('correction_requests').update({status}).eq('id',x.id).eq('location_id',x.location_id).eq('status','pending').select('id').single());
          saved=true;await onReviewed(false);await load();feedback('Correction '+status);
        } catch {
          msg.textContent = saved?'Correction saved, but refresh failed.':'Update failed or this request has already been reviewed. Refresh the inbox.';feedback(msg.textContent,saved?'warning':'error');
          for (const b of row.querySelectorAll('button')) b.disabled = false;
        }finally{clearFeedback(pending)}
      };
      row.append(button);
    }
    output.append(row);
  }
}
async function load(){sheets={};output.replaceChildren();msg.textContent='Loading…';if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(m.value))throw Error('Select month');const [y,n]=m.value.split('-').map(Number),days=new Date(y,n,0).getDate(),first=m.value+'-01',last=m.value+'-'+days;const chosen=allowed.filter(s=>sel.value==='all'||sel.value===s.id||sel.value==='c:'+s.company_id);const summary=[['Company','Location','Duty','OT','Total shifts','Hours']],daily=[['Company','Location','Date','Day present','Night present','Day target','Night target','Day short','Night short','Status']],detail=[['Company','Location','Employee ID','Guard','Date','Day','Night','Duty','OT','Hours']],activity=[['Location','Time','Action','Actor']],inbox=[['Location','Guard','Date','Message','Status']];
const requests=[];
if (inboxOnly) {
  const byId=new Map(chosen.map(s=>[s.id,s]));
  // One paginated, RLS-scoped request read instead of one round trip per location.
  const rows=chosen.length?await page(()=>{
    let q=db.from('correction_requests').select('*,guards(name)').eq('status','pending');
    if(scope||sel.value!=='all')q=q.in('location_id',chosen.map(s=>s.id));
    if(!allMonths.checked)q=q.gte('duty_date',first).lte('duty_date',last);
    return q.order('duty_date',{ascending:false}).order('id');
  }):[];
  for(const r of rows){const s=byId.get(r.location_id);if(s)requests.push({...r,name:r.guards?.name||'Guard',location_label:(s.companies?.name||'Company')+' / '+s.name})}
  correctionActions(requests);
  msg.textContent = 'Pending corrections · '+(allMonths.checked?'All months':m.value);
  return;
}
for(const s of chosen){const co=s.companies?.name||'Company';const [g,a,l,c]=await Promise.all([page(()=>db.from('guards').select('id,name,employee_code,joined_on,left_on').eq('location_id',s.id).order('id')),page(()=>db.from('attendance').select('guard_id,duty_date,day_status,night_status,ot_shift').eq('location_id',s.id).gte('duty_date',first).lte('duty_date',last).order('guard_id').order('duty_date')),page(()=>db.from('audit_logs').select('id,changed_at,operation,actor').eq('location_id',s.id).gte('changed_at',first+'T00:00:00').lt('changed_at',new Date(Date.UTC(y,n,1)).toISOString()).order('id')),page(()=>db.from('correction_requests').select('*').eq('location_id',s.id).gte('duty_date',first).lte('duty_date',last).order('id'))]);const names=new Map(g.map(x=>[x.id,x]));let duty=0,ot=0;const counts=new Map();for(const x of a){const p=Number(x.day_status==='P'),q=Number(x.night_status==='P'),d=Number(p+q>0),o=p*q;duty+=d;ot+=o;const k=counts.get(x.duty_date)||[0,0,0,0];k[0]+=p;k[1]+=q;k[2]+=Number(!!x.day_status);k[3]+=Number(!!x.night_status);counts.set(x.duty_date,k);const guard=names.get(x.guard_id);detail.push([co,s.name,guard?.employee_code,guard?.name,x.duty_date,o&&x.ot_shift==='day'?'O':x.day_status,o&&x.ot_shift!=='day'?'O':x.night_status,d,o,(p+q)*12])}summary.push([co,s.name,duty,ot,duty+ot,(duty+ot)*12]);for(let i=1;i<=days;i++){const dt=m.value+'-'+String(i).padStart(2,'0'),k=counts.get(dt)||[0,0,0,0];
const eligible = g.filter(guard => guard.joined_on <= dt && (!guard.left_on || guard.left_on >= dt)).length;
const pending = [eligible-k[2],eligible-k[3]], future = dt > new Date().toLocaleDateString('sv-SE');
const short = (i,target) => future ? '' : shiftCoverage(k[i],pending[i],target).short ?? '';
daily.push([co,s.name,dt,k[0],k[1],s.day_target,s.night_target,short(0,s.day_target),short(1,s.night_target),future?'Upcoming':pending.some(n=>n>0)?'Pending marks':'Complete']);}for(const x of l)if(x.changed_at.slice(0,10)<=last)activity.push([s.name,x.changed_at,x.operation,x.actor]);for(const x of c){inbox.push([s.name,names.get(x.guard_id)?.name,x.duty_date,x.message,x.status]);requests.push({...x,name:names.get(x.guard_id)?.name || 'Guard'})}}
sheets={Summary:summary,'Daily manpower':daily,Attendance:detail,Activity:activity,Corrections:inbox};for(const [n,rows] of Object.entries(sheets)){if(n==='Summary'){table(n,rows);continue}const section=el('details');section.append(el('summary',n+' · '+(rows.length-1)+' rows'));output.append(section);const before=output.children.length;table(n,rows);while(output.children.length>before)section.append(output.children[before]);}correctionActions(requests);msg.textContent='Report ready · '+m.value}
btn(inboxOnly?'Refresh inbox':'Generate report',load);if(inboxOnly){await load();return}btn('Download Excel',async()=>{if(!Object.keys(sheets).length)throw Error('Generate report first');const X=await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs');const w=X.utils.book_new();for(const [n,rows] of Object.entries(sheets)){const s=X.utils.aoa_to_sheet(rows);s['!cols']=rows[0].map((v,i)=>({wch:Math.min(42,Math.max(14,String(v).length+3,...rows.slice(1,100).map(r=>String(r[i]??'').length+2)))}));s['!autofilter']={ref:s['!ref']};X.utils.book_append_sheet(w,s,n)}X.writeFile(w,'MJ-Report-'+m.value+'.xlsx')});btn('Print / Save PDF',()=>{if(!Object.keys(sheets).length)throw Error('Generate report first');window.print()});await load();
}