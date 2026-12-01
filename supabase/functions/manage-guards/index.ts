import {createClient} from "npm:@supabase/supabase-js@2.89.0";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try {
 const token=req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
 if(!token)return reply({error:"Unauthorized"},401);
 const options={auth:{persistSession:false,autoRefreshToken:false}};
 const auth=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,options);
 const {data:{user},error}=await auth.auth.getUser(token);
 if(error||!user)return reply({error:"Unauthorized"},401);
 const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,options);
 const {data:profile,error:pe}=await db.from("profiles").select("role,active").eq("id",user.id).single();
 if(pe||!profile?.active||profile.role!=="super_admin")return reply({error:"Active Super Admin required"},403);
 const b=await req.json();
 if(b.action!=="delete"||![b.guard,b.location].every(x=>typeof x==="string"&&/^[0-9a-f-]{36}$/i.test(x))||typeof b.password!=="string"||!b.password||b.password.length>1024||typeof b.digest!=="string"||typeof b.confirmation!=="string"||!user.email)return reply({error:"Password, preview and confirmation required"},400);
 const {data:verified,error:ve}=await auth.auth.signInWithPassword({email:user.email,password:b.password});
 if(ve||verified.user?.id!==user.id)return reply({error:"Password verification failed"},403);
 try {
 const {data,error:de}=await db.rpc("delete_guard_verified",{p_guard:b.guard,p_location:b.location,p_actor:user.id,p_digest:b.digest,p_confirmation:b.confirmation});
 if(de)return reply({error:de.code==='40001'?"Records changed. Review a fresh preview.":"Deletion refused. Check ended duty, locked months and confirmation."},409);
 return reply(data);
 } finally { await auth.auth.signOut({scope:"local"}); }
 } catch { return reply({error:"Request failed"},500); }
});
