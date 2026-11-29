// Staging-only viewer acceptance. Node 20+. Use a dedicated QA Site A.
import assert from 'node:assert/strict';
import {randomInt} from 'node:crypto';
const base='https://jjkqvamllflsbfjjpjnm.supabase.co';
const key='sb_publishable_3IaGELdLMLDOvh0wiP36wQ_tAFrtU0u';
const {QA_EMAIL:email,QA_PASSWORD:password}=process.env;
assert.ok(email&&password,'Private QA owner credentials required');
async function request(path,body,token,method='POST'){
 const res=await fetch(base+path,{method,headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(method==='POST'?{body:JSON.stringify(body)}:{})});
 return {status:res.status,data:await res.json().catch(()=>null)};
}
const login=await request('/auth/v1/token?grant_type=password',{email,password});
assert.equal(login.status,200);const jwt=login.data.access_token;
const edge=(body,auth)=>request('/functions/v1/view-attendance',body,auth);
let site,rotated=false;
try{
 const sites=await request('/rest/v1/locations?select=id,name&name=eq.QA%20Site%20A',null,jwt,'GET');
 assert.equal(sites.status,200);assert.equal(sites.data.length,1);site=sites.data[0].id;
 assert.equal((await edge({action:'rotate',site})).status,401);
 const pin=String(randomInt(100000,1000000)),wrong=pin==='000000'?'111111':'000000';
 const month=new Date().toISOString().slice(0,7);
 async function rotate(){const x=await edge({action:'rotate',site,pin},jwt);assert.equal(x.status,200);rotated=true;assert.match(x.data.token,/^[a-f0-9]{64}$/);return x.data.token}
 const first=await rotate();
 const read=(token,pin)=>edge({action:'read',token,month,pin});
 assert.equal((await read(first)).data.pinRequired,true);
 assert.equal((await read(first,pin)).status,200);
 assert.ok(Array.isArray((await read(first,pin)).data.guards));
 for(let i=0;i<5;i++)assert.equal((await read(first,wrong)).data.denied,true);
 assert.equal((await read(first,pin)).data.denied,true);
 const second=await rotate();
 assert.notEqual(first,second);assert.equal((await read(first,pin)).status,404);
 assert.ok(Array.isArray((await read(second,pin)).data.guards));
 assert.equal((await edge({action:'revoke',site},jwt)).status,200);rotated=false;
 assert.equal((await read(second,pin)).status,404);
 console.log('Staging viewer acceptance passed');
}finally{
 try{if(rotated)assert.equal((await edge({action:'revoke',site},jwt)).status,200);}
 finally{const out=await request('/auth/v1/logout',{},jwt);assert.ok(out.status>=200&&out.status<300);}
}
