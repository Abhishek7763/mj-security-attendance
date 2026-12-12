import {feedback,clearFeedback} from './feedback.mjs?v=88';
export const MARKS=Object.freeze([['day','Day Duty'],['night','Night Duty'],['day_ot','Day Duty + Night OT'],['night_ot','Night Duty + Day OT'],['absent','Absent'],['clear','Not marked']]);
export function markLabel(mark){return MARKS.find(x=>x[0]===mark)?.[1]||'Not marked'}
export function stateLabel(r){
 if(!r)return 'Not marked';
 const d=r.day_status,n=r.night_status;
 if(d==='P'&&n==='P')return markLabel(r.ot_shift==='day'?'night_ot':'day_ot');
 if(d==='P')return n==='A'?'Day present · Night absent':'Day Duty';
 if(n==='P')return d==='A'?'Day absent · Night present':'Night Duty';
 if(d==='A'&&n==='A')return 'Absent';
 if(d==='A')return 'Day absent · Night not marked';
 if(n==='A')return 'Day not marked · Night absent';
 return 'Not marked';
}
export function markSelect(value='',placeholder='Choose correction'){
 const s=document.createElement('select');
 if(!value){const o=document.createElement('option');o.value='';o.textContent=placeholder;s.append(o)}
 for(const [key,label] of MARKS){const o=document.createElement('option');o.value=key;o.textContent=label;s.append(o)}
 s.value=value;return s;
}
function el(tag,value='',cls=''){const e=document.createElement(tag);e.textContent=value;e.className=cls;return e}
function button(label,fn,cls=''){const b=el('button',label,cls);b.type='button';b.onclick=fn;return b}
function check(r){if(r.error)throw r.error;return r.data}
function modal(title,subtitle){
 const dialog=el('dialog','','mj-request-dialog');const header=el('div','','mj-request-head');const info=el('div');info.append(el('h2',title),el('p',subtitle));const close=button('×',()=>dialog.close(),'mj-request-close');close.setAttribute('aria-label','Close');header.append(info,close);const body=el('div','','mj-request-body');dialog.append(header,body);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();return {dialog,body,close};
}
export function normalizedState(r={}){
 return {day_status:r.day_status??null,night_status:r.night_status??null,ot_shift:r.day_status==='P'&&r.night_status==='P'?(r.ot_shift||'night'):'night'};
}
export function markState(mark){
 const [day_status,night_status,ot_shift='night']=({day:['P',null],night:[null,'P'],day_ot:['P','P'],night_ot:['P','P','day'],absent:['A','A'],clear:[null,null]})[mark]||[null,null];
 return {day_status,night_status,ot_shift};
}
export function changedMark(state,mark){return JSON.stringify(normalizedState(state))!==JSON.stringify(markState(mark))}
const SHORT={day:'D',night:'N',day_ot:'D+OT',night_ot:'N+OT',absent:'A',clear:'–'};
function shortState(r){const s=normalizedState(r);return s.day_status==='P'&&s.night_status==='P'?SHORT[s.ot_shift==='day'?'night_ot':'day_ot']:s.day_status==='P'?'D':s.night_status==='P'?'N':s.day_status==='A'||s.night_status==='A'?'A':'–'}
export function requestChanges(db,{guard,site,month,dates,current,single=false}){
 if(!dates.length){feedback('No eligible dates in this month','warning');return}
 const {dialog,body,close}=modal(single?'Request duty':'Edit monthly attendance',guard.name+' · '+new Date(month+'-01T12:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'}));
 dialog.classList.add('mj-request-editor');
 const info=el('p','Draft only · Admin approval required. Anyone can submit a correction request.','mj-request-note');
 const selection=new Map(),byDate=new Map(dates.map(d=>[d.date,d])),cells=new Map(),picked=new Set(),palette=el('div','','mj-request-palette'),calendar=el('div','','mj-request-calendar'),status=el('p','','mj-request-status'),summary=el('p','','mj-request-count'),review=el('div','','mj-request-draft'),actions=el('div','','mj-request-actions');
 let working=false,activeMark='day',preview=false,sent=false;
 const paletteButtons=[];
 for(const [mark,label] of MARKS){const b=button(label,()=>{activeMark=mark;for(const [k,b] of paletteButtons)b.setAttribute('aria-pressed',String(k===mark));if(single){apply(dates[0].date,mark);sync()}},'mj-request-mark');b.setAttribute('aria-pressed',String(mark===activeMark));paletteButtons.push([mark,b]);palette.append(b)}
 function apply(key,mark){const d=byDate.get(key);if(!d)return;if(changedMark(d.state,mark))selection.set(key,mark);else selection.delete(key)}
 function sync(){
  for(const [key,b] of cells){const d=byDate.get(key),mark=selection.get(key);b.querySelector('small').textContent=mark?SHORT[mark]:shortState(d.state);b.dataset.changed=String(!!mark);b.dataset.mark=mark||'';b.setAttribute('aria-label',key+' · '+(mark?markLabel(mark)+' · draft':stateLabel(d.state)))}
  summary.textContent=selection.size+' changed date'+(selection.size===1?'':'s')+' · Original attendance unchanged';
  next.disabled=working||!selection.size;next.textContent=preview?'Send '+selection.size+' request'+(selection.size===1?'':'s'):'Review '+selection.size+' change'+(selection.size===1?'':'s');
  if(preview){review.replaceChildren();for(const [key,mark] of [...selection].sort()){const row=el('div','','mj-request-draft-row');const left=el('div');left.append(el('strong',key.slice(-2)+' '+new Date(key+'T12:00:00').toLocaleDateString('en-IN',{month:'short'})),el('small',stateLabel(byDate.get(key).state)));row.append(left,el('span','→'),el('strong',markLabel(mark)));review.append(row)}}
 }
 if(single){calendar.append(el('p',dates[0].date+' · Current: '+stateLabel(dates[0].state),'mj-request-note'));calendar.classList.add('mj-request-single')}
 else{
  for(const day of ['Su','Mo','Tu','We','Th','Fr','Sa'])calendar.append(el('small',day,'mj-request-weekday'));
  const start=new Date(month+'-01T12:00:00'),last=new Date(start.getFullYear(),start.getMonth()+1,0).getDate();
  for(let i=0;i<start.getDay();i++)calendar.append(el('span'));
  for(let d=1;d<=last;d++){const key=month+'-'+String(d).padStart(2,'0'),b=button('',()=>{if(working||preview)return;if(selection.get(key)===activeMark)selection.delete(key);else apply(key,activeMark);sync()},'mj-request-cell');b.append(el('strong',String(d)),el('small','–'));if(!byDate.has(key)){b.disabled=true;b.setAttribute('aria-label',key+' · Unavailable')}else cells.set(key,b);calendar.append(b)}
 }
 const all=button('Apply to all eligible dates',()=>{if(confirm('Apply '+markLabel(activeMark)+' to all '+dates.length+' eligible dates in this draft?')){for(const d of dates)apply(d.date,activeMark);sync()}});
 const reset=button('Reset draft',()=>{selection.clear();sync()});
 const tools=el('div','','mj-request-tools');if(!single)tools.append(all);tools.append(reset);
 const editor=el('div');editor.append(el('p',single?'Choose the requested duty':'Choose duty type, then tap dates','mj-request-label'),palette,calendar,tools);
 const back=button('Back to editing',()=>{preview=false;editor.hidden=false;review.hidden=true;back.hidden=true;status.textContent='';sync()});back.hidden=true;review.hidden=true;
 const next=button('Review changes',async()=>{
  if(working||!current()||!selection.size)return;
  if(!preview){preview=true;editor.hidden=true;review.hidden=false;back.hidden=false;sync();return}
  if(!navigator.onLine){status.textContent='Connect to internet and retry.';status.dataset.kind='error';return}
  working=true;close.disabled=back.disabled=next.disabled=true;next.textContent='Sending…';const pending=feedback('Sending correction requests…','pending');
  try{
   const changes=[...selection].map(([duty_date,mark])=>({duty_date,mark,expected:normalizedState(byDate.get(duty_date).state)}));
   const result=check(await db.rpc('mj_submit_public_duty_request',{p_site:site,p_guard:guard.id,p_month:month+'-01',p_changes:changes}));
   if(!result?.ok||!result.submitted)throw Error('Request not confirmed');
   if(!dialog.isConnected)return;
   sent=true;feedback('Request sent successfully');const done=el('div','','mj-request-complete');done.append(el('strong','✓'),el('h3','Request sent'),el('p',result.submitted+' date(s) sent for Admin approval. Your original attendance is unchanged.'),button('Done',()=>dialog.close(),'mj-request-primary'));body.replaceChildren(done);
  }catch(e){status.textContent=e.message||'Unable to send request';status.dataset.kind='error';feedback(status.textContent,'error')}
  finally{working=false;close.disabled=back.disabled=false;if(!sent)sync();clearFeedback(pending)}
 },'mj-request-primary');
 dialog.addEventListener('cancel',e=>{if(working)e.preventDefault()});actions.append(back,next);body.append(info,editor,review,summary,status,actions);sync();
}
