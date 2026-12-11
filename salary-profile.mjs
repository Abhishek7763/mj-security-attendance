export const DEFAULT_RATES=Object.freeze({duty_rate:550,ot_rate:550,food_mode:'daily',food_rate:100});
const num=v=>Math.min(100000,Math.max(0,Number(v)||0));
const round=v=>Math.round(v*100)/100;
export function calculateSalary(duty,ot,rates,foodDays,items=[]){
 const regular=round(num(duty)*num(rates.duty_rate)),extra=round(num(ot)*num(rates.ot_rate));
 const food=round(num(rates.food_rate)*(rates.food_mode==='daily'?Math.min(31,num(foodDays)):1));
 const other=round(items.reduce((sum,item)=>sum+num(item.amount),0));
 return {regular,extra,food,other,gross:round(regular+extra),net:round(regular+extra-food-other)};
}
// One food charge per elapsed calendar day in employment, never per OT shift.
export function elapsedFoodDays(month,today,joined,left){
 const start=month+'-01',last=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).toISOString().slice(0,10);
 const from=joined&&joined>start?joined:start,through=[last,today,left||last].sort()[0];
 return through<from?0:Math.floor((Date.parse(through)-Date.parse(from))/86400000)+1;
}
const rateCache=new Map();
function cachedRates(db,scope,first,admin){
 const key=JSON.stringify([scope,first,!!admin]);
 if(!rateCache.has(key)){
  if(rateCache.size>=24)rateCache.delete(rateCache.keys().next().value);
  const pending=Promise.resolve(db.from('mj_salary_rates').select('duty_rate,ot_rate,food_mode,food_rate').eq('location_id',scope).lte('effective_month',first).order('effective_month',{ascending:false}).limit(1).maybeSingle()).then(check).catch(e=>{rateCache.delete(key);throw e});
  rateCache.set(key,pending);
 }
 return rateCache.get(key);
}
const money=v=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(v);
function node(tag,text='',cls=''){const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e}
function button(text,action){const b=node('button',text);b.type='button';b.onclick=action;return b}
function field(label,value,type='number'){const l=node('label',label),i=node('input');i.type=type;i.value=value;if(type==='number'){i.min='0';i.max='100000';i.step='0.01';i.inputMode='decimal'}else i.maxLength=80;l.append(i);return [l,i]}
function cleanItems(items){return (Array.isArray(items)?items:[]).slice(0,50).map(x=>({name:String(x?.name||'Other').trim().slice(0,80)||'Other',amount:round(num(x?.amount))})).filter(x=>x.amount>0)}
function validRates(r){return {duty_rate:round(num(r.duty_rate)),ot_rate:round(num(r.ot_rate)),food_mode:r.food_mode==='daily'?'daily':'monthly',food_rate:round(num(r.food_rate))}}
function check(r){if(r.error)throw r.error;return r.data}
export async function mountSalary(db,host,{guard,month,scope,admin,canPublic,duty,ot,foodDays,current}){
 const key='mj-salary-personal-v2:'+scope+':'+guard.id+':'+month;
 const first=month+'-01',calendarDays=new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate();
 let rates={...DEFAULT_RATES},officialItems=[],loaded=false,privateLoaded=false,authorized=false,custom=null,editing=false;
 const title=node('h3','Estimated Salary'),hint=node('p','Based on recorded attendance','mj-salary-note'),body=node('div'),editor=node('div'),actions=node('div','','mj-salary-actions'),adminBox=node('div');
 host.replaceChildren(title,hint,body,actions,editor,adminBox);
 const personalDefault=()=>({rates:{...rates},foodDays,items:[]});
 const readCustom=()=>{if(admin)return;try{const v=JSON.parse(localStorage.getItem(key)||'null');if(v&&v.rates)custom={rates:validRates(v.rates),foodDays:Math.min(calendarDays,num(v.foodDays)),items:cleanItems(v.items)}}catch{}};
 function render(){
  if(!current())return;
  const config=custom||personalDefault(),items=admin&&!custom?officialItems:config.items,calc=calculateSalary(duty,ot,config.rates,config.foodDays,items);
  const amount=node('strong',money(calc.net),'mj-salary-total');
  const detail=node('div','','mj-salary-breakdown');
  const row=(label,value)=>{const r=node('div');r.append(node('span',label),node('b',money(value)));detail.append(r)};
  row(duty+' Duty × '+money(config.rates.duty_rate),calc.regular);
  row(ot+' OT × '+money(config.rates.ot_rate),calc.extra);
  row('Gross earnings',calc.gross);
  row('Food deduction'+(config.rates.food_mode==='daily'?' · '+config.foodDays+' × '+money(config.rates.food_rate):''),-calc.food);
  for(const x of items)row(x.name,-x.amount);
  row('Total deductions',-(calc.food+calc.other));
  body.replaceChildren(amount,node('p',custom?'Personal estimate · not official':'Estimated net · not a salary statement','mj-salary-note'),detail);
  hint.textContent=custom?'Personal estimate · editable':admin&&privateLoaded?'Recorded attendance · includes saved deductions':'Recorded attendance · excludes private deductions';
 }
 host.updateSalaryCounts=(d,o,f)=>{if(duty===d&&ot===o&&foodDays===f)return;duty=d;ot=o;foodDays=f;render()};
 function ratesFields(parent,value){
  const [a,di]=field('Daily duty rate (₹)',value.duty_rate),[b,oi]=field('12-hour OT rate (₹)',value.ot_rate),[c,fi]=field('Food charge (₹)',value.food_rate);
  const modeLabel=node('label','Food calculation'),mode=node('select');for(const [v,t] of [['monthly','Fixed monthly'],['daily','Per calendar / selected food day']]){const op=node('option',t);op.value=v;mode.append(op)}mode.value=value.food_mode;modeLabel.append(mode);
  mode.onchange=()=>{fi.value=mode.value==='daily'?100:3000;c.firstChild.textContent=mode.value==='daily'?'Food charge per day (₹)':'Monthly food charge (₹)'};
  parent.append(a,b,modeLabel,c);
  return ()=>validRates({duty_rate:di.value,ot_rate:oi.value,food_mode:mode.value,food_rate:fi.value});
 }
 function itemFields(parent,items){
  const rows=node('div'),entries=[];
  function add(x={name:'',amount:0}){if(entries.length>=50)return;const r=node('div','','mj-salary-item'),[a,n]=field('Deduction name',x.name,'text'),[b,v]=field('Amount (₹)',x.amount);const record={n,v};entries.push(record);r.append(a,b,button('Remove',()=>{entries.splice(entries.indexOf(record),1);r.remove()}));rows.append(r)}
  items.forEach(add);parent.append(rows,button('+ Add deduction',()=>add()));
  return ()=>cleanItems(entries.map(x=>({name:x.n.value,amount:x.v.value})));
 }
 function showPersonal(){
  if(editing){editing=false;editor.replaceChildren();return}
  editing=true;editor.replaceChildren(node('h4','Customize calculation'),node('p','Changes are only your personal estimate. Attendance and admin records stay unchanged.','mj-salary-note'));
  const value=custom||personalDefault(),readRates=ratesFields(editor,value.rates),[daysLabel,daysInput]=field('Food charge days (daily mode only)',value.foodDays);daysInput.max=calendarDays;daysInput.step='1';editor.append(daysLabel);
  const readItems=itemFields(editor,value.items),message=node('p','','mj-salary-note');
  const apply=()=>{custom={rates:readRates(),foodDays:Math.min(calendarDays,Math.floor(num(daysInput.value))),items:readItems()};render()};
  editor.append(button('Apply calculation',apply));
  if(!admin)editor.append(button('Save on this device',()=>{apply();try{localStorage.setItem(key,JSON.stringify(custom));message.textContent='Saved on this browser. Do not save private information on a shared device.'}catch{message.textContent='Browser storage unavailable.'}}));
  editor.append(button('Reset to admin defaults',()=>{custom=null;if(!admin)try{localStorage.removeItem(key)}catch{};editing=false;editor.replaceChildren();render()}),message);
 }
 actions.append(button('Customize calculation',showPersonal));
 function showAdmin(){
  adminBox.replaceChildren(node('h4','Admin · salary settings'),node('p','Rates apply to this location from '+month+' onward until a later rate is saved. Private deductions apply only to this guard and month.','mj-salary-note'));
  const readRates=ratesFields(adminBox,rates),message=node('p','','mj-salary-note');
  const saveRates=button('Save location defaults',async()=>{if(!current())return;const next=readRates();if(!confirm('Save these location-wide rates from '+month+' onward?'))return;saveRates.disabled=true;try{check(await db.from('mj_salary_rates').upsert({location_id:scope,effective_month:first,...next},{onConflict:'location_id,effective_month'}));if(!current())return;rates=next;rateCache.clear();custom=null;loaded=true;render();message.textContent='Location defaults saved.'}catch{if(current())message.textContent='Could not save rates. Check admin permission and connection.'}finally{saveRates.disabled=false}});
  adminBox.append(saveRates);
  if(privateLoaded){adminBox.append(node('h4','Private deductions · '+guard.name));const readItems=itemFields(adminBox,officialItems);
   const saveItems=button('Save guard deductions',async()=>{if(!current())return;const next=readItems();saveItems.disabled=true;try{check(await db.from('mj_salary_deductions').upsert({location_id:scope,guard_id:guard.id,salary_month:first,items:next},{onConflict:'location_id,guard_id,salary_month'}));if(!current())return;officialItems=next;custom=null;render();message.textContent='Private deductions saved.'}catch{if(current())message.textContent='Could not save deductions. Check admin permission and connection.'}finally{saveItems.disabled=false}});adminBox.append(saveItems)}
  adminBox.append(message,button('Close settings',()=>adminBox.replaceChildren()));
 }
 // Render synchronously from the attendance already in memory; no network wait.
 readCustom();render();
 const ratesReady=scope&&(admin||canPublic)?cachedRates(db,scope,first,admin).then(row=>{if(!current())return;if(row)rates=validRates(row);loaded=true;render()}).catch(()=>{}):Promise.resolve();
 if(admin&&scope){
  const settings=button('Admin salary settings',async()=>{
   if(!current())return;settings.disabled=true;const caption=settings.textContent;settings.textContent='Opening settings…';
   try{
    await ratesReady;if(!current())return;
    authorized=!!check(await db.rpc('can_manage_site',{s:scope,k:'guards'}));if(!authorized)throw Error('Permission required');
    const row=check(await db.from('mj_salary_deductions').select('items').eq('location_id',scope).eq('guard_id',guard.id).eq('salary_month',first).maybeSingle());
    if(!current())return;officialItems=cleanItems(row?.items);privateLoaded=true;render();showAdmin();
   }catch{if(current())adminBox.replaceChildren(node('p','Salary settings unavailable. Check permission and connection.','mj-salary-note'))}
   finally{settings.disabled=false;settings.textContent=caption}
  });actions.append(settings)
 }
}
