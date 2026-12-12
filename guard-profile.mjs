import {feedback,clearFeedback} from './feedback.mjs?v=88';
// Build 55: one small, private profile per stable employee code. No register prefetch.
export const PHOTO_MAX=40960, PHOTO_TARGET=30720, PHOTO_EDGE=256;
export function normalizeMobile(value){
 const v=String(value??'').trim().replace(/[\s()-]/g,'');
 if(!v)return null;
 const n=/^[6-9]\d{9}$/.test(v)?'+91'+v:v;
 if(!/^\+[1-9]\d{7,14}$/.test(n))throw Error('Enter a valid mobile number, including country code.');
 return n;
}
export function normalizeEmail(value){
 const v=String(value??'').trim();
 if(!v)return null;
 if(v.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))throw Error('Enter a valid email address.');
 return v;
}
export function cropRect(width,height,x=.5,y=.5){
 if(!(width>0&&height>0))throw Error('Invalid photo dimensions');
 const side=Math.min(width,height),clamp=v=>Math.max(0,Math.min(1,v));
 return [(width-side)*clamp(x),(height-side)*clamp(y),side,side];
}
export function validPhoto(value){return typeof value==='string'&&/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)&&value.length<=54638&&Math.floor((value.length-23)*3/4)<=PHOTO_MAX}
function el(tag,text='',cls=''){const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n}
const err=r=>{if(r.error)throw r.error;return r.data};
const codeOk=c=>typeof c==='string'&&/^MJ-\d{8,}$/.test(c);
const read=async(db,code,signal)=>{let q=db.from('guard_contact_profiles').select('employee_code,mobile,email,photo_webp,share_contact,share_photo,revision').eq('employee_code',code);if(signal&&typeof q.abortSignal==='function')q=q.abortSignal(signal);return err(await q.maybeSingle())};
function avatar(g,src){const box=el('div','','mj-profile-avatar');const fallback=el('span',g.name.trim().split(/\s+/).slice(0,2).map(x=>Array.from(x)[0]).join('').toUpperCase());box.append(fallback);if(validPhoto(src)){const img=el('img');img.alt='Guard profile photo';img.width=96;img.height=96;img.decoding='async';img.hidden=true;img.src=src;box.append(img);img.decode().then(()=>{img.hidden=false;fallback.hidden=true}).catch(()=>{img.remove();fallback.hidden=false})}return box}
function contactIcon(kind){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');path.setAttribute('d',kind==='phone'?'M22 16.9v3a2 2 0 0 1-2.2 2A18 18 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 3a2 2 0 0 1-.6 2l-1.3 1.3a16 16 0 0 0 6.3 6.3l1.3-1.3a2 2 0 0 1 2-.6l3 .5a2 2 0 0 1 1.7 2z':'M3 5h18v14H3z M3 6l9 7 9-7');svg.append(path);return svg}
function detail(label,value,link){const row=el('div','','mj-profile-detail'),icon=contactIcon(label==='Mobile'?'phone':'mail'),content=el('div','','mj-profile-value');content.append(el('small',label));if(link&&value){const a=el('a',value);a.href=link;content.append(a)}else content.append(el('span',value||'Not provided'));row.append(icon,content);return row}
export async function mountGuardProfile(db,host,g,{admin=false,publicAllowed=false,current=()=>true,signal}={}){
 if(!current()||signal?.aborted)return;const pending=el('div','','mj-profile-loading');pending.setAttribute('role','status');pending.append(el('span','','mj-profile-loading-avatar'),el('span','Loading profile…','mj-profile-note'));host.setAttribute('aria-busy','true');host.replaceChildren(pending);
 let row=null;
 try{
  if(admin&&codeOk(g.employee_code))row=await read(db,g.employee_code,signal);
  else if(publicAllowed)row=err(await db.functions.invoke('guard-public-profile',{body:{guard:g.id},signal}));
  if(!current()||signal?.aborted)return;
  const contactVisible=admin||row?.share_contact===true,photoVisible=admin||row?.share_photo===true;
  const body=el('div','','mj-profile-body');body.append(avatar(g,photoVisible?row?.photo_webp:null));
  const fields=el('div','','mj-profile-fields');
  const hidden=admin?'Not provided':publicAllowed&&!row?'Not provided / not shared':'Not shared';
  fields.append(detail('Mobile',contactVisible?row?.mobile||null:hidden,contactVisible&&row?.mobile?'tel:'+row.mobile:null),detail('Email / Gmail',contactVisible?row?.email||null:hidden,contactVisible&&row?.email?'mailto:'+row.email:null));
  body.append(fields);host.removeAttribute('aria-busy');host.replaceChildren(body);
 }catch{if(current()){host.removeAttribute('aria-busy');const error=el('div','','mj-profile-error'),retry=el('button','Retry');retry.type='button';retry.onclick=()=>{if(current())mountGuardProfile(db,host,g,{admin,publicAllowed,current,signal})};error.append(el('p','Profile temporarily unavailable','mj-profile-note'),retry);host.replaceChildren(error)}}
}
async function decode(file){
 if(!file||file.size>20*1024*1024||!file.size||!( /^image\/(jpeg|png|webp|avif|heic|heif|gif|bmp)$/i.test(file.type)||(!file.type&&/\.(jpe?g|png|webp|avif|heic|heif|gif|bmp)$/i.test(file.name))))throw Error('Choose a supported image up to 20 MB.');
 let image;
 try{image=await createImageBitmap(file,{imageOrientation:'from-image'})}catch{
  const url=URL.createObjectURL(file);try{image=new Image();image.src=url;await image.decode()}catch{throw Error('This photo format cannot be opened on this device. Try JPG or PNG.')}finally{URL.revokeObjectURL(url)}
 }
 const width=image.width||image.naturalWidth,height=image.height||image.naturalHeight;
 if(width*height>60_000_000||!width||!height){image.close?.();throw Error('Photo resolution too large. Choose a smaller image.')}
 return image;
}
export async function optimize(image,x=.5,y=.5){
 const canvas=document.createElement('canvas');const width=image.width||image.naturalWidth,height=image.height||image.naturalHeight;
 const rect=cropRect(width,height,x,y);
 for(const size of [...new Set([256,224,192,160].map(n=>Math.min(n,Math.floor(rect[2]))))]){
  canvas.width=canvas.height=size;const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(image,...rect,0,0,size,size);
  for(const q of [.82,.72,.62,.52,.42,.32]){
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',q));
   if(!blob||blob.type!=='image/webp')throw Error('WebP compression is not supported on this browser.');
   if(blob.size<=PHOTO_TARGET){const data=await new Promise((resolve,reject)=>{const f=new FileReader();f.onload=()=>resolve(f.result);f.onerror=reject;f.readAsDataURL(blob)});if(!validPhoto(data))throw Error('Photo validation failed');canvas.width=canvas.height=1;return data}
  }
 }
 canvas.width=canvas.height=1;throw Error('Could not compress this photo. Try another image.');
}
export async function editGuardProfile(db,g,isActive=()=>true){
 if(!codeOk(g.employee_code))throw Error('Employee ID not mapped. Contact Super Admin.');
 const old=await read(db,g.employee_code);if(!isActive())return;
 const d=el('dialog','','mj-profile-editor'),form=el('form');form.noValidate=true;
 const heading=el('h2',g.name),photo=el('div','','mj-profile-preview'),message=el('p','','mj-profile-note');message.setAttribute('role','status');
 let data=old?.photo_webp||null,image=null,generation=0,processing=false,saving=false,photoFailed=false,saved=false;
 const refresh=()=>photo.replaceChildren(avatar(g,data));
 refresh();
 const field=(label,type,value)=>{const l=el('label',label),i=el('input');i.type=type;i.value=value||'';l.append(i);form.append(l);return i};
 form.append(heading,photo);
 const input=field('Profile photo','file');input.accept='image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,image/gif,image/bmp';
 const crop=el('div','','mj-profile-crop');crop.hidden=true;
 const slider=label=>{const l=el('label',label),i=el('input');i.type='range';i.min=0;i.max=100;i.value=50;l.append(i);crop.append(l);return i};
 const x=slider('Horizontal crop'),y=slider('Vertical crop');form.append(crop);
 const remove=el('button','Remove photo');remove.type='button';form.append(remove);
 const mobile=field('Mobile number','tel',old?.mobile),email=field('Email / Gmail','email',old?.email);mobile.autocomplete='off';mobile.inputMode='tel';mobile.maxLength=30;email.autocomplete='off';email.maxLength=254;
 const consent=(label,value)=>{const l=el('label','','mj-profile-consent'),i=el('input');i.type='checkbox';i.checked=!!value;l.append(i,document.createTextNode(label));form.append(l);return i};
 const shareContact=consent('Guard agrees to publish phone and email on the public internet',old?.share_contact),sharePhoto=consent('Guard agrees to publish photo on the public internet',old?.share_photo);
 const actions=el('div','','mj-profile-actions'),save=el('button','Save profile'),close=el('button','Cancel');save.type='submit';close.type='button';actions.append(save,close);form.append(message,actions);d.append(form);
 const dirty=()=>mobile.value!==(old?.mobile||'')||email.value!==(old?.email||'')||data!==(old?.photo_webp||null)||shareContact.checked!==!!old?.share_contact||sharePhoto.checked!==!!old?.share_photo||processing||photoFailed;
 const setBusy=()=>{save.disabled=processing||saving||photoFailed;input.disabled=saving;remove.disabled=saving;x.disabled=saving||processing;y.disabled=saving||processing;close.disabled=saving;mobile.disabled=email.disabled=shareContact.disabled=sharePhoto.disabled=saving;save.textContent=saving?'Saving…':processing?'Compressing…':'Save profile';form.setAttribute('aria-busy',String(saving||processing))};
 async function makePhoto(){if(!image)return;const token=++generation;processing=true;photoFailed=false;setBusy();try{const value=await optimize(image,Number(x.value)/100,Number(y.value)/100);if(token!==generation||!d.open)return;data=value;refresh();message.textContent='Compressed photo ready · '+Math.round((data.length-23)*.75/1024)+' KB'}catch(e){if(token===generation){photoFailed=true;message.textContent=e.message+' Select another photo or remove it before saving.'}}finally{if(token===generation){processing=false;setBusy()}}}
 input.onchange=async()=>{if(!input.files?.length)return;const token=++generation;processing=true;photoFailed=false;setBusy();try{const decoded=await decode(input.files[0]);if(token!==generation||!d.open){decoded.close?.();return}image?.close?.();image=decoded;x.value=y.value=50;crop.hidden=false;await makePhoto()}catch(e){if(token===generation){photoFailed=true;message.textContent=e.message+' Select another photo or remove it before saving.';processing=false;setBusy()}}};
 x.onchange=y.onchange=makePhoto;
 remove.onclick=()=>{++generation;image?.close?.();image=null;data=null;input.value='';crop.hidden=true;processing=false;photoFailed=false;refresh();setBusy();message.textContent='Photo will be removed when saved.'};
 const mayClose=()=>!saving&&(!dirty()||confirm('Discard unsaved profile changes?'));close.onclick=()=>{if(mayClose())d.close()};d.addEventListener('cancel',e=>{if(!mayClose())e.preventDefault()});
 form.onsubmit=async e=>{e.preventDefault();if(saving||processing||photoFailed||!isActive())return;
 try{saving=true;setBusy();const m=normalizeMobile(mobile.value),mail=normalizeEmail(email.value);
  if(m&&m!==old?.mobile){const matches=err(await db.from('guard_contact_profiles').select('employee_code').eq('mobile',m).neq('employee_code',g.employee_code).limit(1));if(matches?.length&&!confirm('This mobile number is already used by another profile you can manage. Save anyway?'))return;}
  const contactConsent=shareContact.checked&&!!(m||mail),photoConsent=sharePhoto.checked&&!!data;
  if((contactConsent&&(!old?.share_contact||m!==(old?.mobile||null)||mail!==(old?.email||null))||photoConsent&&(!old?.share_photo||data!==(old?.photo_webp||null)))&&!confirm('Confirm the guard explicitly agreed to publish these updated details on the public internet.'))return;
  if(!isActive()||!d.open)return;message.textContent='Saving profile…';
  const value={employee_code:g.employee_code,mobile:m,email:mail,photo_webp:data,share_contact:contactConsent,share_photo:photoConsent,revision:crypto.randomUUID()};
  let q=db.from('guard_contact_profiles');q=old?q.update(Object.fromEntries(Object.entries(value).filter(([key])=>key!=='employee_code'))).eq('employee_code',g.employee_code).eq('revision',old.revision):q.insert(value);
  const result=err(await q.select('revision').single());if(!result)throw Error('Profile changed or access expired. Reopen and retry.');
  saved=true;d.close();feedback('Profile updated');
 }catch(e){message.textContent=e.code==='PGRST116'||e.code==='23505'?'Profile changed or access expired. Reopen and try again.':e.message||'Profile not saved. Try again.';feedback(message.textContent,'error')}finally{saving=false;setBusy()}};
 document.body.append(d);d.showModal();
 await new Promise(resolve=>d.addEventListener('close',()=>{++generation;image?.close?.();d.remove();resolve()},{once:true}));return saved;
}
