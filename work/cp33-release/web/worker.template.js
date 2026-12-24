'use strict';
// Only the public app shell and guide posters go into Cache Storage. Personal maps, progress,
// user-selected files and import payloads belong to the local guest profile.
const BUILD='__BUILD__', ROOT=self.registration.scope;
const CACHE_PREFIX='cp33-shell-v2-', CACHE=CACHE_PREFIX+BUILD;
const KEYS=[ROOT,...__ASSETS__.map(f=>new URL(f,ROOT).href)];
async function available(){
 const store=await caches.open(CACHE);
 const entries=await Promise.all(KEYS.map(k=>store.match(k,{ignoreVary:true})));
 return entries.every(e=>e&&e.ok)
}
async function installShell(){
 const store=await caches.open(CACHE);
 const assets=await Promise.all(KEYS.map(async(k,i)=>{
   const r=await fetch(k,{cache:i?'force-cache':'no-store',credentials:'same-origin',redirect:'error'});
   if(!r.ok)throw new Error('offline resource unavailable');
   if(i===0){
     const page=await r.clone().text();
     if(!page.includes('name="cp33-build" content="'+BUILD+'"')||!page.includes('id="planNow"'))throw new Error('stale app shell')
   }else{
     const type=r.headers.get('content-type')||'';
     const expected=new URL(k).pathname.endsWith('.jpg')?/^image\/jpeg\b/i:/javascript|text\/css/i;
     if(!expected.test(type))throw new Error('invalid resource type');
   }
   return r;
 }));
 for(let i=0;i<KEYS.length;i++)await store.put(KEYS[i],assets[i]);
 if(!await available())throw new Error('incomplete offline package')
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 await installShell();await self.skipWaiting()
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 if(!await available())return;
 await self.clients.claim();
 for(const key of await caches.keys())if(key.startsWith(CACHE_PREFIX)&&key!==CACHE)await caches.delete(key);
})()));
self.addEventListener('fetch',e=>{
 const req=e.request;
 if(req.method!=='GET'||req.headers.has('range'))return;
 const u=new URL(req.url);
 if(u.origin!==self.location.origin)return;
 const entry=req.mode==='navigate'&&(u.origin+u.pathname===ROOT||u.origin+u.pathname===ROOT+'index.html');
 const target=entry?ROOT:u.href;
 if(!entry&&!KEYS.slice(1).includes(target))return;
 e.respondWith((async()=>{
   try{
     const found=await (await caches.open(CACHE)).match(target,{ignoreVary:true});
     if(found)return found
   }catch{}
   return fetch(req)
 })())
});
self.addEventListener('message',e=>{
 const port=e.ports[0];
 if(!port||!['cp33-check','cp33-repair'].includes(e.data))return;
 e.waitUntil((async()=>{
   try{
     if(e.data==='cp33-repair'&&!await available())await installShell();
     port.postMessage({ready:await available(),build:BUILD})
   }catch{port.postMessage({ready:false,build:BUILD})}
 })())
});
