import {createClient} from "npm:@supabase/supabase-js@2.89.0";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 try{
  const b=await req.json();
  if(typeof b.guard!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.guard))return reply(null);
  const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
  const {data:g,error:ge}=await db.from("guards").select("id,employee_code,location_id,left_on,joined_on,archived_at").eq("id",b.guard).maybeSingle();
  if(ge)throw ge;if(!g||g.archived_at)return reply(null);
  const {data:latest,error:le}=await db.from("guards").select("id").eq("employee_code",g.employee_code).order("joined_on",{ascending:false}).order("id",{ascending:false}).limit(1).maybeSingle();
  if(le)throw le;if(latest?.id!==g.id)return reply(null);
  const today=new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});
  if(g.joined_on>today||g.left_on&&g.left_on<today)return reply(null);
  const {data:site,error:se}=await db.from("locations").select("id,companies!inner(active)").eq("id",g.location_id).eq("active",true).eq("public_attendance",true).eq("companies.active",true).maybeSingle();
  if(se)throw se;if(!site)return reply(null);
  const {data:p,error:pe}=await db.from("guard_contact_profiles").select("mobile,email,photo_webp,share_contact,share_photo").eq("employee_code",g.employee_code).maybeSingle();
  if(pe)throw pe;if(!p||!p.share_contact&&!p.share_photo)return reply(null);
  return reply({share_contact:p.share_contact,share_photo:p.share_photo,mobile:p.share_contact?p.mobile:null,email:p.share_contact?p.email:null,photo_webp:p.share_photo?p.photo_webp:null});
 }catch{return reply({error:"Profile unavailable"},503)}
});
