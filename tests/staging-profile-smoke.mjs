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
// Fixture consent checks run only when deliberately seeded in staging.
if(process.env.MJ_TEST_PROFILE_FIXTURES==='1'){
const prefix='55f00000-0000-4000-8000-0000000000';
assert.equal(await post('guard-public-profile',{guard:prefix+'11'}),null);
const contact=await post('guard-public-profile',{guard:prefix+'12'});
assert.equal(contact.share_contact,true);assert.equal(contact.share_photo,false);
assert.equal(contact.mobile,'+12025550123');assert.equal(contact.email,'build55@example.invalid');assert.equal(contact.photo_webp,null);
const photo=await post('guard-public-profile',{guard:prefix+'13'});
assert.equal(photo.share_contact,false);assert.equal(photo.share_photo,true);
assert.equal(photo.mobile,null);assert.equal(photo.email,null);assert.match(photo.photo_webp,/^data:image\/webp;base64,/);
console.log('Hosted staging privacy assertions passed: private, contact-only, photo-only, unknown guard, invalid ID and no-store.');
}else console.log('Hosted staging endpoint health passed: unknown/invalid guard and no-store.');
