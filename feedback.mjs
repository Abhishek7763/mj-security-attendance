// One lightweight, accessible operation feedback surface. No dependencies or polling.
let sequence=0,timer,element;
export function clearFeedback(id){
 if(id!==undefined&&id!==sequence)return;
 clearTimeout(timer);if(!element)return;
 try{if(element.matches(':popover-open'))element.hidePopover()}catch{}
 element.hidden=true;
}
export function feedback(message,kind='success'){
 const id=++sequence;clearTimeout(timer);
 if(!element){element=document.createElement('div');element.id='mj-operation-feedback';element.className='mj-operation-feedback';element.setAttribute('popover','manual');document.body.append(element)}
 element.dataset.kind=kind;element.setAttribute('role',kind==='error'?'alert':'status');element.setAttribute('aria-live',kind==='error'?'assertive':'polite');
 const mark=document.createElement('span');mark.className='mj-feedback-mark';mark.setAttribute('aria-hidden','true');mark.textContent=kind==='success'?'✓':kind==='error'?'!':kind==='warning'?'!':kind==='pending'?'':'i';
 const copy=document.createElement('span');copy.textContent=String(message||'Request failed');element.replaceChildren(mark,copy);element.hidden=false;
 try{if(!element.matches(':popover-open'))element.showPopover()}catch{element.removeAttribute('popover');const open=[...document.querySelectorAll('dialog[open]')].at(-1);(open||document.body).append(element)}
 if(kind!=='pending')timer=setTimeout(()=>clearFeedback(id),kind==='error'||kind==='warning'?6500:2800);
 return id;
}
