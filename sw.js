self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
// Cache only explicitly public branding assets, never attendance or authentication.
const cacheName='mj-public-icons-v1';
// Production shell must never be served from a stale browser HTTP cache.
const scope=new URL(self.registration.scope);
const shellPaths=new Set([scope.pathname,new URL('index.html',scope).pathname,new URL('app.js',scope).pathname,new URL('version.json',scope).pathname]);
const assets=new Set(['icon.svg','mj-security-logo.webp'].map(p=>new URL(p,self.registration.scope).href));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  if(url.origin===scope.origin&&shellPaths.has(url.pathname)){
    // Exact same-origin shell paths only. Never intercept API, auth or staging.
    event.respondWith(fetch(event.request,{cache:'no-store'}));return;
  }
  if(!assets.has(event.request.url))return;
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
