'use strict';
// No raw credentials, third-party URLs, device identifiers, images or account data.
const MobilePack=(()=>{
 const prefix='#cp33=',limit=1450,maxFile=8*1024*1024;
 // Point to one existing row per booth, preferring its first unfinished work.
 // Only an explicit check-in establishes order or current location.
 function boothRows(items){
   const rows=new Map();
   items.forEach((a,i)=>{
     const prior=rows.get(a.booth);
     if(prior===undefined||items[prior].done&&!a.done)rows.set(a.booth,i)
   });
   return rows
 }
 function pack(s,map){
   const hand=s.manualOrder?.length?WishOrder.manual(s.items,s.manualOrder):null;
   const ids=new Map(s.items.map((a,i)=>[a.uid,i]));
   const gate=Journey.ok(s.gate)?s.gate:Journey.ok(s.ticket)?s.ticket:'0';
   const items=s.items.map(a=>{
     const row=[a.booth,a.title,a.circle||'',a.price??null,a.heat??null,(a.must?1:0)|(a.urgent?2:0)|(a.done?4:0),a.original||'',a.status||'',a.type||''];
     while(row.length>2&&(row.at(-1)===''||row.at(-1)==null))row.pop();
     return row
   });
   const p={v:1,event:s.event,items,mode:s.mode,gate,arrival:'inside'};
   // A separate optional key lets older readers load the list without the codes.
   // Each entry is [row, "HH:MM" or "", ...[code, phone] pairs].
   const pickup=[];
   s.items.forEach((a,i)=>{if(a.pickup)pickup.push([i,timeOf(a.pickupTime),...pickupCodes(a.pickupCodes).map(c=>[c.code,c.phone])])});
   if(pickup.length)p.pickup=pickup;
   if(s.dayPlan)p.dayPlan=Passages.clean(s.dayPlan,s.items);
   if(hand)p.rank=hand.map(a=>ids.get(a.uid));
   const rows=boothRows(s.items);
   function indices(codes,allow){
     const ids=new Set();
     if(Array.isArray(codes))for(let i=codes.length-1;i>=0;i--){
       const n=rows.get(codes[i]);
       if(n!==undefined&&allow(n))ids.add(n)
     }
     return [...ids].reverse()
   }
   const later=new Set(indices(s.deferred,n=>!s.items[n].done));
   if(later.size)p.later=[...later];
   const trail=indices(s.visitTrail,n=>s.items[n].done||later.has(n));
   // Older readers require every trail entry to be complete. A separate
   // optional field lets them ignore mixed check-ins without rejecting a file.
   if(trail.length)p[trail.some(n=>later.has(n))?'path':'trail']=trail;
   if(typeof s.autoRank==='boolean')p.ai=s.autoRank;
   if(s.followAI===false)p.followAI=false;
   if(s.smart?.short)p.strategy=1;
   if(s.mustFirst===false)p.mustFirst=false;
   if(!map){
     if(s.gate==='own'&&s.custom)p.own=[s.custom.x,s.custom.y];
     const pins=[];
     for(const [i,a] of s.items.entries()){
       const v=s.pins?.[a.booth];if(v)pins.push([i,v.x,v.y])
     }
     if(pins.length)p.pins=pins
   }else p.external=true;
   return p
 }
 function encode(p,base){
   const bytes=fflate.strToU8(JSON.stringify(p));
   if(bytes.length>131072)return null;
   const raw=fflate.zlibSync(bytes,{level:8});
   if(raw.length>limit)return null;
   const b64=btoa(String.fromCharCode(...raw)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
   const url=base+prefix+b64;
   return url.length<=limit?url:null
 }
 function check(v){if(!v)throw Error('清单不完整或格式不支持，请重新生成个人码或传输文件。')}
 function decode(fragment){
   check(fragment.startsWith(prefix)&&fragment.length<=24000);
   const data=fragment.slice(prefix.length);
   check(/^[\w-]{5,}$/.test(data));
   const raw=Uint8Array.from(atob(data.replace(/-/g,'+').replace(/_/g,'/')),ch=>ch.charCodeAt(0));
   const out=fflate.unzlibSync(raw,{out:new Uint8Array(131073)});
   check(out.length<=131072);
   let a=1,b=0;
   for(const c of out){a=(a+c)%65521;b=(a+b)%65521}
   check(new DataView(raw.buffer).getUint32(raw.length-4)===(b*65536+a));
   return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(out))
 }
 function restore(p){
   const str=(s,n=1024)=>{check(typeof s==='string'&&s.length<=n);return s};
   const num=n=>{check(n==null||Number.isFinite(n)&&n>=0&&n<=1e12);return n??null};
   const point=(x,y)=>{check([x,y].every(v=>Number.isFinite(v)&&v>=0&&v<=1));return {x,y}};
   check(p?.v===1&&Array.isArray(p.items)&&p.items.length>0&&p.items.length<=2000);
   check(['short','hot','custom'].includes(p.mode)&&typeof p.gate==='string'&&Journey.ok(p.gate));
   check(typeof p.arrival==='string'&&(Object.hasOwn(Journey.from,p.arrival)||p.arrival==='inside'));
   const items=p.items.map(row=>{
     check(Array.isArray(row)&&row.length>=2&&row.length<=9);
     const [code,title,circle='',price,heat,bits=0,original='',status='',type='']=row;
     const booth=norm(str(code,64));
     check(valid(booth)&&Number.isInteger(bits)&&bits>=0&&bits<=7);
     const a=mk({booth,title:str(title,4096),circle:str(circle),price:num(price),heat:num(heat),original:str(original),type:str(type),status:str(status),must:!!(bits&1),urgent:!!(bits&2)});
     a.done=!!(bits&4);return a
   });
   const index=i=>{check(Number.isInteger(i)&&i>=0&&i<items.length);return items[i]};
   check(p.pickup===undefined||Array.isArray(p.pickup)&&p.pickup.length<=items.length);
   for(const rec of p.pickup||[]){
     check(Array.isArray(rec)&&rec.length>=2&&rec.length<=2+pickupMax);
     const a=index(rec[0]);
     // One entry per work: a second entry for the same row is a duplicate.
     check(!a.pickup);
     check(typeof rec[1]==='string'&&(rec[1]===''||timeOf(rec[1])));
     // Every code is stored with its phone, which may be empty.
     const pairs=rec.slice(2).map(c=>{check(Array.isArray(c)&&c.length===2);return [str(c[0],pickupLen),phoneOf(str(c[1],phoneLen))]});
     check(pairs.every(([code,phone])=>phone===''||phoneOk(phone)));
     a.pickup=true;a.pickupTime=timeOf(rec[1]);a.pickupCodes=pickupCodes(pairs.map(([code,phone])=>({code,phone})))
   }
   const rank=p.rank;
   if(rank)check(Array.isArray(rank)&&rank.length===items.length&&new Set(rank).size===rank.length);
   const manualOrder=rank?rank.map(i=>index(i).uid):null;
   const rows=boothRows(items);
   function readBooths(indices,allow){
     const codes=new Set();
     if(indices===undefined)return codes;
     check(Array.isArray(indices)&&indices.length<=rows.size);
     for(const i of indices){
       const {booth}=index(i);
       check(!codes.has(booth)&&allow(booth,i));
       codes.add(booth)
     }
     return codes
   }
   const later=readBooths(p.later,(b,i)=>!items[i].done);
   const mixed=p.path!==undefined;
   if(mixed)check(p.trail===undefined);
   const visits=readBooths(mixed?p.path:p.trail,(b,i)=>
      items[rows.get(b)].done||(mixed&&later.has(b)&&!items[i].done));
   if(mixed)check([...visits].some(b=>later.has(b)));
   check(p.ai===undefined||typeof p.ai==='boolean');
   check(p.followAI===undefined||typeof p.followAI==='boolean');
   const progress={visitTrail:[...visits],deferred:[...later]};
   if(p.dayPlan)progress.dayPlan=Passages.clean(p.dayPlan,items);
   if(p.ai!==undefined)progress.autoRank=p.ai;
   if(p.followAI===false)progress.followAI=false;
   check(!p.pins||Array.isArray(p.pins)&&p.pins.length<=items.length);
   const pins={};
   for(const rec of p.pins||[]){check(Array.isArray(rec)&&rec.length===3);pins[index(rec[0]).booth]=point(rec[1],rec[2])}
   if(p.own)check(Array.isArray(p.own)&&p.own.length===2);
   const custom=p.own?point(p.own[0],p.own[1]):null;
   const strategy=p.strategy??0;
   check(Number.isInteger(strategy)&&strategy>=0&&strategy<=3);
   // Older files may set bit 2. Only distance mode still has a strategy switch.
   return {items,manualOrder,...progress,pins,custom,arrival:'inside',ticket:p.gate,gate:custom?'own':p.gate,mode:p.mode,event:str(p.event??'COMICUP 33',500),mustFirst:p.mustFirst!==false,smart:{short:!!(strategy&1)},filter:'all',demo:false,mapId:''}
 }
 return {prefix,pack,encode,decode,restore,maxFile}
})();
