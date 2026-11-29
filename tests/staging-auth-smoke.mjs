// Isolated staging smoke test. Requires Node 20+ and privately provisioned QA credentials.
const base = 'https://jjkqvamllflsbfjjpjnm.supabase.co';
const key = 'sb_publishable_3IaGELdLMLDOvh0wiP36wQ_tAFrtU0u';
async function request(path, body, token) {
  const response = await fetch(base + path, {method:'POST', headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  return {status:response.status,data:await response.json().catch(()=>null)};
}
for (const name of ['manage-admins','view-attendance']) {
  const result=await request('/functions/v1/'+name,{action:'rotate'});
  if(result.status!==401) throw Error(name+' expected 401, got '+result.status);
}
const email=process.env.QA_EMAIL,password=process.env.QA_PASSWORD;
if(!email||!password) throw Error('Set private QA_EMAIL and QA_PASSWORD');
const login=await request('/auth/v1/token?grant_type=password',{email,password});
if(login.status!==200||!login.data?.access_token) throw Error('Staging login failed');
const token=login.data.access_token;
const logout=await fetch(base+'/auth/v1/logout',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token}});
if(!logout.ok) throw Error('Logout failed');
console.log('Staging endpoint rejection, login and logout passed');
