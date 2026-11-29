self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
// Cache only explicitly public branding assets, never attendance or authentication.
const cacheName='mj-public-icons-v1';
const assets=new Set(['icon.svg','mj-security-logo.webp'].map(p=>new URL(p,self.registration.scope).href));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||!assets.has(event.request.url))return;
  event.respondWith((async()=>{
    try{
      const response=await fetch(event.request);
      if(response.ok&&response.type==='basic'){
        try{const cache=await caches.open(cacheName);await cache.put(event.request,response.clone());}catch{}
      }
      return response;
    }catch(error){
      const cache=await caches.open(cacheName);
      const cached=await cache.match(event.request);
      if(cached)return cached;
      throw error;
    }
  })());
});
