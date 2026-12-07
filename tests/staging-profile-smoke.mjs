import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../staging/app.js',import.meta.url),'utf8');
const url='https://jjkqvamllflsbfjjpjnm.supabase.co/functions/v1/';
const key=source.match(/createClient\(\s*['"]https:\/\/jjkqvamllflsbfjjpjnm\.supabase\.co['"]\s*,\s*['"]([^'"]+)['"]/);
assert.ok(key,'Staging public client key not found');
const headers={'Content-Type':'application/json',apikey:key[1]};
async function post(name,body){
 const response=await fetch(url+name,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 assert.equal(response.status,200,name+' status');
 assert.match(response.headers.get('cache-control')||'',/no-store/);
 return response.json();
}
assert.equal(await post('guard-public-profile',{guard:'invalid'}),null);
assert.equal(await post('guard-public-profile',{guard:'00000000-0000-0000-0000-000000000000'}),null);
const sites=await post('view-attendance',{action:'public_list'});
let tested=0;
for(const site of sites.sites??[]){
 const month=new Date().toISOString().slice(0,7);
 const data=await post('view-attendance',{action:'public_read',site:site.id,month});
 for(const guard of data.guards??[]){assert.equal(await post('guard-public-profile',{guard:guard.id}),null);tested++;}
}
console.log('Staging public profile smoke passed, existing public guards checked:',tested);
