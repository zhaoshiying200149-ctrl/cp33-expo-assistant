'use strict';
// Only the public app shell and guide posters go into Cache Storage. Personal maps, progress,
// user-selected files and import payloads belong to the local guest profile.
const BUILD='__BUILD__', ROOT=self.registration.scope;
const CACHE_PREFIX='cp33-shell-v2-', CACHE=CACHE_PREFIX+BUILD;
const KEYS=[ROOT,...__ASSETS__.map(f=>new URL(f,ROOT).href)];
const BOARD=__BOARD__;
async function available(){
 const store=await caches.open(CACHE);
 const entries=await Promise.all(KEYS.map(k=>store.match(k,{ignoreVary:true})));
 return entries.every(e=>e&&e.ok)
}
async function installShell(){
 const store=await caches.open(CACHE);
 await Promise.all(KEYS.map(async(k,i)=>{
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
   // Consume each response immediately, including on connection-limited networks.
   await store.put(k,r);
 }));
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
// Tabs opened from the old offline shell still use relative community URLs,
// even after clients.claim(). Only forward those public calls, never cookies,
// admin credentials or arbitrary request targets. Never cache or replay a write.
function legacyBoard(req,u){
 if(!BOARD||!u.pathname.startsWith('/api/community/'))return;
 const action=u.pathname.slice('/api/community/'.length);
 const opts={credentials:'omit',cache:'no-store',redirect:'error',mode:'cors'};
 if(req.method==='GET'&&['stats','board','thread','profile','photo'].includes(action)){
   return fetch(BOARD+action+u.search,opts);
 }
 if(req.method==='POST'&&['card/status','card/save','post','ownership','edit-title','delete-post'].includes(action)&&
   req.headers.get('x-cp33')==='board'&&req.headers.get('content-type')==='application/json'){
   return req.arrayBuffer().then(body=>fetch(BOARD+action,{...opts,method:'POST',body,
     headers:{'X-CP33':'board','Content-Type':'application/json'}}));
 }
}
self.addEventListener('fetch',e=>{
 const req=e.request;
 const u=new URL(req.url);
 if(u.origin!==self.location.origin||req.headers.has('range'))return;
 const legacy=legacyBoard(req,u);
 if(legacy){e.respondWith(legacy);return}
 if(req.method!=='GET')return;
 const entry=req.mode==='navigate'&&[ROOT,ROOT+'index.html',ROOT+'map-034.html',ROOT+'map-035.html'].includes(u.origin+u.pathname);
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
     port.postMessage({ready:await available(),build:BUILD,release:35})
   }catch{port.postMessage({ready:false,build:BUILD})}
 })())
});
