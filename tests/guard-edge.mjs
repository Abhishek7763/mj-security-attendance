import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
const source=stripTypeScriptTypes(readFileSync('supabase/functions/manage-guards/index.ts','utf8').replace(/^import .*?;\s*/,''));
function setup({role='super_admin',active=true,user=true,password=true,sameUser=true,conflict=false}={}){
 let serve,writes=0,logouts=0,attempts=0;
 const client={auth:{getUser:async()=>({data:{user:user?{id:'owner',email:'qa@example.invalid'}:null}}),signInWithPassword:async()=>{attempts++;return {data:{user:{id:sameUser?'owner':'other'}},error:password?null:{message:'wrong'}}},signOut:async()=>{logouts++}},
 from(){const q={select(){return q},eq(){return q},single:async()=>({data:{role,active}})};return q},rpc:async(name,args)=>{assert.equal(name,'delete_guard_verified');assert.equal(args.p_actor,'owner');writes++;return {data:{ok:true},error:conflict?{code:'40001'}:null}}};
 vm.runInNewContext(source,{Deno:{serve:f=>serve=f,env:{get:()=>''}},createClient:()=>client,Request,Response});
 return {send:(body={},token=true)=>serve(new Request('https://test.invalid',{method:'POST',headers:token?{Authorization:'Bearer test'}:{},body:JSON.stringify(body)})),counts:()=>({writes,logouts,attempts})};
}
const body={action:'delete',guard:'10000000-0000-0000-0000-000000000001',location:'10000000-0000-0000-0000-000000000002',password:'synthetic',digest:'preview',confirmation:'DELETE MJ-12345678'};
for(const opts of [{role:'location_admin'},{active:false}]){const t=setup(opts);assert.equal((await t.send(body)).status,403);assert.equal(t.counts().attempts,0)}
for(const opts of [{user:false},{}]){const t=setup(opts);assert.equal((await t.send(body,opts.user===false)).status,401);assert.equal(t.counts().writes,0)}
for(const opts of [{password:false},{sameUser:false}]){const t=setup(opts);assert.equal((await t.send(body)).status,403);assert.equal(t.counts().writes,0)}
const bad=setup();assert.equal((await bad.send({...body,password:undefined})).status,400);assert.equal(bad.counts().writes,0);
const ok=setup();assert.equal((await ok.send(body)).status,200);assert.deepEqual(ok.counts(),{writes:1,logouts:1,attempts:1});
const stale=setup({conflict:true});assert.equal((await stale.send(body)).status,409);assert.equal(stale.counts().logouts,1);
console.log('9 guard Edge authorization/reauthentication/conflict cases passed (synthetic transport).');
