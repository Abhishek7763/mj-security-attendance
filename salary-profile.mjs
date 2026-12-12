import {feedback,clearFeedback} from './feedback.mjs?v=88';
// Compact, attendance-based estimate. No network requests on opening a guard profile.
export const DEFAULT_RATES=Object.freeze({duty_rate:550,ot_rate:550,food_rate:100});
const num=v=>Math.min(100000,Math.max(0,Number(v)||0));
const round=v=>Math.round(v*100)/100;
export function calculateSalary(duty,ot,items=[]){
 const days=Math.min(31,Math.floor(num(duty))),extraShifts=Math.min(31,Math.floor(num(ot)));
 const regular=days*DEFAULT_RATES.duty_rate,extra=extraShifts*DEFAULT_RATES.ot_rate,food=days*DEFAULT_RATES.food_rate;
 const other=round(items.reduce((sum,item)=>sum+num(item.amount),0)),gross=regular+extra,deductions=round(food+other);
 return {regular,extra,food,other,gross,deductions,net:round(gross-deductions),days,extraShifts};
}
const currency=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2});
const money=v=>currency.format(v);
function node(tag,text='',cls=''){const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e}
function button(text,action){const b=node('button',text);b.type='button';b.onclick=action;return b}
function cleanItems(items){return (Array.isArray(items)?items:[]).slice(0,50).map(x=>({name:String(x?.name||'Other').trim().slice(0,80)||'Other',amount:round(num(x?.amount))})).filter(x=>x.amount>0)}
function check(r){if(r.error)throw r.error;return r.data}
function readLocal(key,oldKeys=[]){try{for(const k of [key,...oldKeys]){const raw=localStorage.getItem(k);if(raw!==null){const value=JSON.parse(raw);return cleanItems(Array.isArray(value)?value:value?.items)}}}catch{}return []}
function itemEditor(parent,items,onChange){
 const list=node('div','','mj-salary-item-list'),entries=[];
 const read=()=>cleanItems(entries.map(x=>({name:x.name.value,amount:x.amount.value})));
 function add(item={name:'',amount:''},focus=false){
  if(entries.length>=50)return;
  const row=node('div','','mj-salary-item'),name=node('input'),amount=node('input');
  name.type='text';name.placeholder='Reason (e.g. Torch)';name.setAttribute('aria-label','Deduction reason');name.maxLength=80;name.value=item.name;
  amount.type='number';amount.placeholder='₹ Amount';amount.setAttribute('aria-label','Deduction amount in rupees');amount.min='0';amount.max='100000';amount.step='0.01';amount.inputMode='decimal';amount.value=item.amount;
  const entry={name,amount};entries.push(entry);
  const remove=button('×',()=>{entries.splice(entries.indexOf(entry),1);row.remove();onChange(read())});remove.setAttribute('aria-label','Remove deduction');
  name.oninput=amount.oninput=()=>onChange(read());
  row.append(name,amount,remove);list.append(row);if(focus)name.focus();
 }
 items.forEach(x=>add(x));parent.append(list,button('+ Add deduction',()=>add(undefined,true)));return read;
}
export async function mountSalary(db,host,{guard,month,scope,admin,duty,ot,current}){
 const suffix=scope+':'+guard.id+':'+month,key='mj-salary-personal-v3:'+suffix;
 const personalItems=()=>readLocal(key,['mj-salary-personal-v2:'+suffix,'mj-salary-personal-v1:'+suffix]);
 let items=admin?[]:personalItems(),privateLoaded=false;
 const heading=node('div','','mj-salary-heading'),title=node('h3','Estimated Salary'),period=node('small',new Date(month+'-01T12:00:00').toLocaleDateString('en-IN',{month:'short',year:'numeric'}));
 heading.append(title,period);
 const detail=node('div','','mj-salary-breakdown'),net=node('div','','mj-salary-net'),note=node('p','','mj-salary-note'),actions=node('div','','mj-salary-actions'),panel=node('div','','mj-salary-edit'),foot=node('div','','mj-salary-foot');
 foot.append(note,actions);host.replaceChildren(heading,detail,net,foot,panel);
 function render(){
  if(!current())return;
  const c=calculateSalary(duty,ot,items);
  function row(label,value,cls=''){const r=node('div','',cls);r.append(node('span',label),node('b',money(value)));return r}
  const earnings=node('div','','mj-salary-column'),deductions=node('div','','mj-salary-column');
  earnings.append(node('h4','Earnings'),row('Duty · '+c.days+' × ₹550',c.regular),row('OT · '+c.extraShifts+' × ₹550',c.extra),row('Gross · '+(c.days+c.extraShifts)+' shifts',c.gross,'mj-salary-subtotal'));
  deductions.append(node('h4','Deductions'),row('Mess · '+c.days+' × ₹100',-c.food,'mj-salary-minus'),row('Other',-c.other,'mj-salary-minus'),row('Total deductions',-c.deductions,'mj-salary-subtotal'));
  detail.replaceChildren(earnings,deductions);
  net.replaceChildren(node('span','Estimated net pay'),node('b',money(c.net),c.net<0?'mj-salary-negative':''));
  note.textContent=admin?(privateLoaded?'Saved deductions included · Estimate only':'Private deductions not loaded · Estimate only'):'Recorded shifts · Personal estimate only';
 }
 host.updateSalaryCounts=(d,o)=>{if(d===duty&&o===ot)return;duty=d;ot=o;render()};
 const toggle=button(admin?'Manage deductions':'+ Deduction',async()=>{
  if(!current())return;
  if(panel.childElementCount){panel.replaceChildren();return}
  if(admin){
   if(!scope)return;toggle.disabled=true;
   try{
    const allowed=check(await db.rpc('can_manage_site',{s:scope,k:'guards'}));if(!allowed)throw Error('Permission required');
    const data=check(await db.from('mj_salary_deductions').select('items').eq('location_id',scope).eq('guard_id',guard.id).eq('salary_month',month+'-01').maybeSingle());
    if(!current())return;items=cleanItems(data?.items);privateLoaded=true;render();
   }catch{if(current())panel.replaceChildren(node('p','Could not load deductions. Check permission and connection.','mj-salary-note'));return}
   finally{toggle.disabled=false}
  }
  if(!current())return;
  panel.replaceChildren(node('p',admin?'Private deductions for this guard and month.':'Add or edit your own deductions. Your attendance will not change.','mj-salary-note'));
  const read=itemEditor(panel,items,next=>{items=next;render()});
  const status=node('p','','mj-salary-note');
  if(admin){
   const save=button('Save deductions',async()=>{if(!current())return;save.disabled=true;save.textContent='Saving…';const pending=feedback('Saving deductions…','pending');try{const next=read();check(await db.from('mj_salary_deductions').upsert({location_id:scope,guard_id:guard.id,salary_month:month+'-01',items:next},{onConflict:'location_id,guard_id,salary_month'}));if(current()){items=next;render();status.textContent='Saved.';feedback('Deductions saved')}}catch{if(current()){status.textContent='Not saved. Check connection or permission.';feedback(status.textContent,'error')}}finally{save.disabled=false;save.textContent='Save deductions';clearFeedback(pending)}});panel.append(save)
  }else{
   panel.append(button('Save on this device',()=>{try{localStorage.setItem(key,JSON.stringify(read()));status.textContent='Saved on this browser.';feedback('Personal deductions saved')}catch{status.textContent='Browser storage unavailable.';feedback(status.textContent,'error')}}),button('Reset',()=>{try{localStorage.setItem(key,'[]');items=[];panel.replaceChildren();render();feedback('Personal deductions reset')}catch{status.textContent='Browser storage unavailable.';feedback(status.textContent,'error')}}));
  }
  panel.append(status,button('Done',()=>panel.replaceChildren()));
  if(!items.length)panel.querySelector('.mj-salary-item-list + button')?.click();
 });
 actions.append(toggle);render();
}
