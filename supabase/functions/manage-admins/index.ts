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
 if(b.action==="backup"){const {data,error}=await db.rpc("backup_business");if(error)throw error;return reply(data)}
 if(b.action==="wipe"){if(b.confirmation!=="DELETE ALL DATA"||typeof b.digest!=="string"||typeof b.password!=="string"||!user.email)return reply({error:"Confirmation required"},400);const verifier=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});const {data:verified,error:ve}=await verifier.auth.signInWithPassword({email:user.email,password:b.password});if(ve||verified.user?.id!==user.id)return reply({error:"Password verification failed"},403);const {error}=await db.rpc("reset_business",{p_owner:user.id,p_digest:b.digest});if(error)return reply({error:"Reset refused. Download a fresh backup and retry."},409);return reply({ok:true})}

 if(b.action==="list"){const {data,error}=await db.from("profiles").select("id,display_name,username,active,location_memberships(location_id,active,can_attendance,can_guards,can_corrections)").eq("role","location_admin");if(error)throw error;return reply({admins:data});}
 if(b.action==="status"){if(typeof b.active!=="boolean")return reply({error:"Invalid status"},400);const {data,error}=await db.from("profiles").update({active:b.active}).eq("id",b.id).eq("role","location_admin").select("id").single();if(error||!data)return reply({error:"Admin not found"},404);return reply({ok:true});}
 const permissions=b.permissions||{};const flags={p_att:permissions.attendance!==false,p_guards:permissions.guards!==false,p_corr:permissions.corrections!==false};
 if(b.action==="reset"||b.action==="assign"){const {data:target}=await db.from("profiles").select("id").eq("id",b.id).eq("role","location_admin").maybeSingle();if(!target)return reply({error:"Admin not found"},404);if(b.action==="reset"){if(typeof b.password!=="string"||b.password.length<12||b.password.length>72)return reply({error:"Use 12–72 characters"},400);const {error}=await db.auth.admin.updateUserById(target.id,{password:b.password});if(error)throw error;return reply({ok:true})}const {error}=await db.rpc("assign_admin_sites",{p_id:target.id,p_sites:Array.isArray(b.locations)?[...new Set(b.locations)]:[],...flags});if(error)return reply({error:"Invalid assignment"},400);return reply({ok:true})}
 if(b.action!=="create")return reply({error:"Invalid action"},400);
 const name=typeof b.name==="string"?b.name.trim():"",username=typeof b.username==="string"?b.username.trim().toLowerCase():"",email=username?username+"@mj-security.invalid":typeof b.email==="string"?b.email.trim().toLowerCase():"",password=b.password,ids=Array.isArray(b.locations)?[...new Set(b.locations)]:[];
 if((username&&!/^[a-z0-9_]{3,32}$/.test(username))||!name||name.length>120||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=="string"||password.length<12||password.length>72||!ids.length||ids.length>100||ids.some(x=>typeof x!=="string"||!/^[0-9a-f-]{36}$/i.test(x)))return reply({error:"Enter a valid name, email, 12–72 character password and locations"},400);
 const {data:sites,error:se}=await db.from("locations").select("id,companies!inner(active)").in("id",ids).eq("active",true).eq("companies.active",true);if(se||sites.length!==ids.length)return reply({error:"Invalid or inactive location"},400);
 const {data:created,error:ce}=await db.auth.admin.createUser({email,password,email_confirm:true});if(ce||!created.user)return reply({error:"Account could not be created. Check email availability and password."},400);
 const id=created.user.id;
 try{const {error:e1}=await db.from("profiles").insert({id,display_name:name,username:username||null,role:"location_admin",active:false});if(e1)throw e1;const {error:e2}=await db.from("location_memberships").insert(ids.map(location_id=>({user_id:id,location_id,can_attendance:flags.p_att,can_guards:flags.p_guards,can_corrections:flags.p_corr})));if(e2)throw e2;const {error:e3}=await db.from("profiles").update({active:true}).eq("id",id);if(e3)throw e3;}catch{await db.from("location_memberships").delete().eq("user_id",id);await db.auth.admin.deleteUser(id);return reply({error:"Setup failed; contact owner before retrying"},500);}
 return reply({ok:true,id});
 }catch{return reply({error:"Request failed"},500)}
});