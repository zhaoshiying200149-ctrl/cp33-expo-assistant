'use strict';
// All times are minutes on a Shanghai day. Durations are the visitor's budgets,
// never distances converted from schematic pixels or reported crowd conditions.
const Passages=(()=>{
 const cutoff=900;
 const hm=m=>{const n=Math.max(0,Math.trunc(m));return(n>=1440?(Math.floor(n/1440)===1?'次日':'+'+Math.floor(n/1440)+'天 '):'')+String(Math.floor(n/60)%24).padStart(2,'0')+':'+String(n%60).padStart(2,'0')};
 const parse=s=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):null;
 const inRange=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
 function shanghai(ms=Date.now()){
  const d=new Date(ms+8*3600000);
  return {today:d.toISOString().slice(0,10),now:d.getUTCHours()*60+d.getUTCMinutes()}
 }
 function clean(raw,items){
  const p=raw||{},s=shanghai(),codes=new Set(items.map(a=>a.booth));
  const map=(source,max,allowZero=false)=>{
   const out={};
   for(const k of codes)if(inRange(source?.[k],allowZero?0:1,max))out[k]=source[k];
   return out
  };
  const breaks=[];
  for(const r of (Array.isArray(p.breaks)?p.breaks.slice(0,20):[]).filter(r=>inRange(r?.at,0,1439)&&inRange(r.duration,1,300)).sort((a,b)=>a.at-b.at)){
   if(!breaks.length||breaks.at(-1).at+breaks.at(-1).duration<=r.at)breaks.push({at:r.at,duration:r.duration})
  }
  return {mode:p.mode==='fixed'&&inRange(p.start,0,1439)?'fixed':'now',start:inRange(p.start,0,1439)?p.start:s.now,
   pace:inRange(p.pace,1,360)?p.pace:10,walk:inRange(p.walk,0,90)?p.walk:5,
   extra:inRange(p.extra,0,90)?p.extra:5,leave:inRange(p.leave,0,180)?p.leave:10,
   overrides:map(p.overrides,360),spent:map(p.spent,540,true),breaks,closed:p.closed===true&&p.date===s.today,
   exit:['north','east','southwest'].includes(p.exit)?p.exit:'auto',date:s.today}
 }
 function read(state){
  let raw=state.dayPlan;
  if(!raw&&state.passage){
   const p=state.passage;
   raw={mode:p.mode==='preview'&&p.date===shanghai().today?'fixed':'now',start:p.at,pace:p.pace,closed:p.mode==='closed',date:p.date}
  }
  return clean(raw,state.items)
 }
 function advance(at,n,breaks){
  let end=at+n;
  for(const b of breaks){
   if(b.at>=end)break;
   if(b.at+b.duration<=at)continue;
   end+=b.duration-Math.max(0,at-b.at)
  }
  return end
 }
 function afterRest(t,p){
  for(const b of p.breaks)if(b.at<=t&&t<b.at+b.duration)t=b.at+b.duration;
  return t
 }
 function clock(state,ms=Date.now(),completed=0,smart=false){
  const p=read(state||{items:[]}),{today,now}=shanghai(ms);
  const visited=new Set((state?.items||[]).filter(a=>a.done).map(a=>a.booth));
  for(const a of state?.items||[])if(!a.done)visited.delete(a.booth);
  let spent=0;
  if(p.mode==='fixed')for(const b of visited)spent+=p.spent[b]||0;
  const mins=p.mode==='fixed'?advance(p.start,spent,p.breaks):now;
  return {today,mins,stamp:hm(mins),peak:p.closed||mins>=cutoff,smart,pace:p.pace,mode:p.mode,plan:p,spent}
 }
 // A pickup stop is a hand-over, shorter than browsing a booth, unless the visitor set its own stay.
 const stay=(p,g)=>p.overrides[g.booth]||(g.pickupOnly?Math.min(p.pace,2):p.pace);
 function step(time,minute,prev,g,legFn){
  const p=time.plan,depart=afterRest(minute,p);
  const approach=advance(depart,p.walk,p.breaks);
  const peak=p.closed||approach>=cutoff;
  const leg=legFn(prev,g,peak),detour=leg.via==='detour';
  const walk=p.walk+(detour?p.extra:0),duration=stay(p,g);
  const arriveAt=advance(depart,walk,p.breaks);
  const shopAt=afterRest(arriveAt,p),endAt=advance(shopAt,duration,p.breaks);
  return {...leg,peak,crosses:minute<cutoff&&approach>=cutoff,depart,arriveAt,shopAt,endAt,walk,duration,
   rest:endAt-minute-duration-walk,leave:hm(depart),arrive:hm(arriveAt),end:hm(endAt)}
 }
 function make(time,origin,trip,legFn,known){
  const p=time.plan,legs=[];let cursor=time.mins,shopping=0,walking=0;
  for(let i=0;i<trip.length;i++){
   const g=trip[i],r=step(time,cursor,i?trip[i-1]:origin,g,legFn);
   r.note=r.via==='detour'?'绕行中央广场西侧':r.via==='direct'?'4、5 馆直连':'';
   r.tip=[r.arrive+' 到，'+r.end+' 离开','停留 '+r.duration+' 分钟',r.rest?'含休息 '+r.rest+' 分钟':'',r.note].filter(Boolean).join(' · ');
   g.passageTip=r.tip;g.passageNote=r.note;g.slot=r;legs.push(r);
   cursor=r.endAt;shopping+=r.duration;walking+=r.walk
  }
  const detour=legs.findIndex(l=>l.via==='detour'),direct=legs.findIndex(l=>l.via==='direct');
  const last=trip.at(-1)||(origin?.booth?origin:null);
  const exitAt=last?advance(afterRest(cursor,p),p.leave,p.breaks):cursor;
  const exitPeak=p.closed||exitAt>=cutoff;
  const exit=last?exitGuidance(last,known,exitPeak,p.exit):null;
  const hint=!known?'自定义底图无法核验通道，请看现场指引':
    detour>=0?'第 '+(detour+1)+' 段去 '+trip[detour].booth+'，绕行中央广场西侧':
    time.peak?'按散场时段通行，避开西出口及 4、5 馆直连':
    direct>=0?'约 '+legs[direct].arrive+' 通过 4、5 馆直连，留意现场分流':
    exitPeak?'行程进入散场时段，离场请避开西出口':'按 15:00 前通行方案估算';
  const advice=direct===0?{short:'约 '+legs[0].arrive+' 到，走 4、5 馆直连',hint}:null;
  const breaks=p.breaks.filter(b=>b.at<exitAt&&b.at+b.duration>time.mins);
  return {time,legs,detour,direct,known,hint,advice,title:(p.mode==='now'?'现在 ':'出发 ')+time.stamp,
    shopping,walking,rest:exitAt-time.mins-shopping-walking-(last?p.leave:0),breaks,
    finish:cursor,exitAt,exit,exitPeak}
 }
 function summary(info){
  const t=info.time;
  return [t.stamp+' 出发',hm(info.finish)+' 逛完',info.exit?hm(info.exitAt)+' 离场':'',info.exit?.short,info.detour>=0?'含绕行':''].filter(Boolean).join(' · ')
 }
 function mark(state,g,info){
  if(state.dayPlan?.mode!=='fixed')return;
  const p=read(state);
  if(!Object.hasOwn(p.spent,g.booth))p.spent[g.booth]=(g.slot?.walk??p.walk)+stay(p,g);
  state.dayPlan=p
 }
 function unmark(state,code){if(state.dayPlan?.spent)delete state.dayPlan.spent[code]}
 return {clean,read,clock,parse,hm,summary,make,step,stay,advance,afterRest,mark,unmark,shanghai}
})();
if(typeof module!=='undefined')module.exports=Passages;

// Live navigation uses only the current venue access rules. Stored schedules,
// projected arrival times and time spent at other booths never affect this route.
function planRoute(state,list){
 const known=!M||!!M.known;
 const peak=known&&Passages.shanghai().now>=900;
 const info={known,time:{peak},legs:[]};
 if(!state.routePlanned)return {rows:state.items.filter(a=>!a.done),trip:[],info};
 const entry=start?{id:start.id,x:start.x*W,y:start.y*H}:null;
 const policy=known?{peak,leg:passageLeg}:null;
 const hand=state.mode==='custom'?WishOrder.customRows(state,list,entry,policy):state.items;
 const result=WishOrder.arrange(hand,list,entry,state.mode,isSmart(),state.mode==='short'&&state.mustFirst!==false,pickupPolicy(state));
 let from=WishOrder.current(state,list)||entry;
 for(const g of result.trip){
  const leg=passageLeg(from,g,peak);
  g.passageNote=g.passageTip=leg.via==='detour'?'绕行中央广场西侧':leg.via==='direct'?'4、5 馆直连':'';
  info.legs.push(leg);
  from=g
 }
 return {...result,info}
}
