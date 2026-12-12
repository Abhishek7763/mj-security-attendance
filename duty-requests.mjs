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
export function requestChanges(db,{guard,site,month,dates,current,single=false}){
 if(!dates.length){feedback('No eligible dates in this month','warning');return}
 const {dialog,body,close}=modal(single?'Request duty':'Monthly correction',guard.name+' · '+month);
 const list=el('div','','mj-request-dates'),info=el('p','Choose only the dates that need correction. Your attendance stays unchanged until approved.','mj-request-note'),selection=new Map(),count=el('p','','mj-request-count');
 const actions=el('div','','mj-request-actions'),pinLabel=el('label','Personal Request PIN','mj-request-pin'),pin=el('input');pin.type='password';pin.inputMode='numeric';pin.autocomplete='off';pin.maxLength=8;pin.placeholder='8-digit PIN';pin.setAttribute('aria-label','Personal Request PIN');pinLabel.append(pin);
 const status=el('p','','mj-request-status'),history=el('div','','mj-request-history');
 let working=false;const sync=()=>{count.textContent=selection.size+' date'+(selection.size===1?'':'s')+' selected';send.disabled=working||!selection.size};
 for(const d of dates){
  const row=el('div','','mj-request-date'),left=el('div');left.append(el('strong',new Date(d.date+'T12:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',weekday:'short'})),el('small',stateLabel(d.state)));const select=markSelect();select.setAttribute('aria-label','Requested duty for '+d.date);
  select.onchange=()=>{if(select.value)selection.set(d.date,select.value);else selection.delete(d.date);sync()};row.append(left,select);list.append(row)
 }
 const send=button('Send request',()=>run(true),'mj-request-primary'),view=button('My requests',()=>run(false));
 async function run(submit){
  if(working||!current())return;
  if(!navigator.onLine){feedback('Connect to internet to send or view requests','warning');return}
  if(!/^[0-9]{8}$/.test(pin.value)){status.textContent='Enter your personal 8-digit PIN. Ask your admin if you do not have one.';status.dataset.kind='error';pin.focus();return}
  const changes=submit?[...selection].map(([duty_date,mark])=>({duty_date,mark})):null;
  if(submit&&!changes.length)return;
  working=true;close.disabled=true;view.disabled=true;send.disabled=true;send.textContent=submit?'Sending…':'Send request';const pending=feedback(submit?'Sending request…':'Loading requests…','pending');
  try{
   const result=check(await db.rpc('mj_guard_duty_request',{p_site:site,p_guard:guard.id,p_pin:pin.value,p_month:month+'-01',p_changes:changes}));
   if(!result?.ok)throw Error(result?.error||'Request not confirmed');
   if(!dialog.isConnected||!current())return;
   if(submit){selection.clear();for(const s of list.querySelectorAll('select'))s.value='';status.textContent=result.submitted+' request(s) sent · Pending approval';status.dataset.kind='success';feedback('Request sent successfully')}
   else{status.textContent='Request history loaded';status.dataset.kind='success'}
   history.replaceChildren(el('h3','My requests'));
   if(!result.history?.length)history.append(el('p','No requests for this month.'));
   for(const x of result.history||[]){
    const row=el('div','','mj-request-history-row'),text=el('div');text.append(el('strong',x.date),el('small',markLabel(x.mark)+(x.approved_mark&&x.approved_mark!==x.mark?' → '+markLabel(x.approved_mark):'')));const badge=el('span',x.status==='resolved'?'Approved':x.status==='rejected'?'Rejected':'Pending','mj-request-badge');badge.dataset.status=x.status;row.append(text,badge);history.append(row)
   }
  }catch(e){if(dialog.isConnected){status.textContent=e.message||'Request failed';status.dataset.kind='error';feedback(status.textContent,'error')}}
  finally{working=false;close.disabled=false;view.disabled=false;send.textContent='Send request';sync();clearFeedback(pending)}
 }
 dialog.addEventListener('cancel',event=>{if(working)event.preventDefault()});
 body.append(info,list,count,pinLabel,el('p','Ask your Admin for your personal Request PIN. Never share it with another guard.','mj-request-note'),actions,status,history);actions.append(send,view);sync();
}
export function requestPin(db,guard,current){
 const {dialog,body,close}=modal('Request PIN',guard.name+' · Admin only');
 const code=el('input');code.type='text';code.inputMode='numeric';code.maxLength=8;code.autocomplete='off';code.setAttribute('aria-label','New request PIN');
 const label=el('label','New 8-digit PIN','mj-request-pin');label.append(code);
 const message=el('p','','mj-request-status');
 const generate=button('Generate PIN',()=>{const values=new Uint32Array(1);do{crypto.getRandomValues(values)}while(values[0]>=4200000000);code.value=String(values[0]%100000000).padStart(8,'0')});
 let working=false;const save=button('Save PIN',async()=>{
  if(working||!current())return;if(!/^[0-9]{8}$/.test(code.value)){message.textContent='Enter 8 digits';message.dataset.kind='error';return}
  if(!confirm('Set or replace the personal Request PIN for '+guard.name+'?'))return;
  working=true;save.disabled=close.disabled=generate.disabled=true;code.disabled=true;save.textContent='Saving…';const pending=feedback('Saving PIN…','pending');
  try{check(await db.rpc('mj_set_request_pin',{p_guard:guard.id,p_pin:code.value}));if(dialog.isConnected){message.textContent='PIN saved. Share it privately with this guard.';message.dataset.kind='success';feedback('Request PIN saved')}}
  catch(e){message.textContent=e.message||'PIN not saved';message.dataset.kind='error';feedback(message.textContent,'error')}
  finally{working=false;save.disabled=close.disabled=generate.disabled=code.disabled=false;save.textContent='Save PIN';clearFeedback(pending)}
 },'mj-request-primary');
 dialog.addEventListener('cancel',e=>{if(working)e.preventDefault()});const actions=el('div','','mj-request-actions');actions.append(generate,save);body.append(el('p','This PIN allows the guard to send and view their own duty requests. Setting a new PIN invalidates the old one.','mj-request-note'),label,actions,message);generate.click();
}
