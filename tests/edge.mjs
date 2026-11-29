import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';

function handler(slug, user, profile) {
  let serve;
  const calls = [];
  const client = {
    auth:{getUser:async () => ({data:{user}})},
    from(table) {
      const filters = [];
      calls.push({table,filters});
      const query = {
        select(fields){this.fields=fields;return this;},
        eq(key,value){filters.push([key,value]);return this;},
        order(){return this;},
        maybeSingle(){return this;},single(){return this;},
        then(resolve){resolve({data:table==='profiles'?profile:table==='locations'?[]:null,error:null});}
      };
      return query;
    }
  };
  const source = readFileSync('supabase/functions/'+slug+'/index.ts','utf8').replace(/^import .*?;\s*/,'');
  vm.runInNewContext(stripTypeScriptTypes(source),{
    Deno:{serve:fn=>{serve=fn;},env:{get:()=>''}},
    createClient:()=>client,Response,Request,crypto,TextEncoder,console
  });
  return {calls,send:(body,token) => serve(new Request('http://localhost/test',{
    method:'POST',headers:token?{Authorization:'Bearer fixture'}:{},body:JSON.stringify(body)}))};
}
const privileged = handler('manage-admins',{id:'synthetic'},{active:true,role:'super_admin'});
assert.equal((await privileged.send({action:'list'},false)).status,401);
assert.equal(privileged.calls.length,0);
for (const profile of [{active:true,role:'location_admin'},{active:false,role:'super_admin'}]) {
  const test = handler('manage-admins',{id:'synthetic'},profile);
  assert.equal((await test.send({action:'list'},true)).status,403);
  assert.deepEqual(test.calls.map(x=>x.table),['profiles']);
}
const unknown = handler('manage-admins',null,null);
assert.equal((await unknown.send({action:'list'},true)).status,401);
assert.equal((await privileged.send({action:'list'},true)).status,200);
const viewer = handler('view-attendance',null,null);
assert.equal((await viewer.send({action:'rotate'},false)).status,401);
const restricted = handler('view-attendance',{id:'synthetic'},{active:true,role:'location_admin'});
assert.equal((await restricted.send({action:'revoke'},true)).status,403);
assert.equal((await viewer.send({action:'public_list'},false)).status,200);
assert.deepEqual(viewer.calls.at(-1).filters,[['active',true],['companies.active',true],['public_attendance',true]]);
assert.equal((await viewer.send({action:'read',token:'fixture',month:'2025-02'},false)).status,400);
console.log('Edge authorization, public scope and viewer input checks passed with synthetic identities.');
