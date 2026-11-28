import {createClient} from "npm:@supabase/supabase-js@2.89.0";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try{
 const token=req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];if(!token)return reply({error:"Unauthorized"},401);
 const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await db.auth.getUser(token);if(authError||!user)return reply({error:"Unauthorized"},401);
 const {data:owner,error:pe}=await db.from("profiles").select("role,active").eq("id",user.id).single();if(pe||!owner?.active||owner.role!=="super_admin")return reply({error:"Forbidden"},403);
 const b=await req.json();
 if(b.action==="list"){const {data,error}=await db.from("profiles").select("id,display_name,active,location_memberships(location_id,active)").eq("role","location_admin");if(error)throw error;return reply({admins:data});}
 if(b.action==="status"){if(typeof b.active!=="boolean")return reply({error:"Invalid status"},400);const {data,error}=await db.from("profiles").update({active:b.active}).eq("id",b.id).eq("role","location_admin").select("id").single();if(error||!data)return reply({error:"Admin not found"},404);return reply({ok:true});}
 if(b.action!=="create")return reply({error:"Invalid action"},400);
 const name=typeof b.name==="string"?b.name.trim():"",email=typeof b.email==="string"?b.email.trim().toLowerCase():"",password=b.password,ids=Array.isArray(b.locations)?[...new Set(b.locations)]:[];
 if(!name||name.length>120||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=="string"||password.length<12||password.length>72||!ids.length||ids.length>100||ids.some(x=>typeof x!=="string"||!/^[0-9a-f-]{36}$/i.test(x)))return reply({error:"Enter a valid name, email, 12–72 character password and locations"},400);
 const {data:sites,error:se}=await db.from("locations").select("id,companies!inner(active)").in("id",ids).eq("active",true).eq("companies.active",true);if(se||sites.length!==ids.length)return reply({error:"Invalid or inactive location"},400);
 const {data:created,error:ce}=await db.auth.admin.createUser({email,password,email_confirm:true});if(ce||!created.user)return reply({error:"Account could not be created. Check email availability and password."},400);
 const id=created.user.id;
 try{const {error:e1}=await db.from("profiles").insert({id,display_name:name,role:"location_admin",active:false});if(e1)throw e1;const {error:e2}=await db.from("location_memberships").insert(ids.map(location_id=>({user_id:id,location_id})));if(e2)throw e2;const {error:e3}=await db.from("profiles").update({active:true}).eq("id",id);if(e3)throw e3;}catch{await db.from("location_memberships").delete().eq("user_id",id);await db.auth.admin.deleteUser(id);return reply({error:"Setup failed; contact owner before retrying"},500);}
 return reply({ok:true,id});
 }catch{return reply({error:"Request failed"},500)}
});