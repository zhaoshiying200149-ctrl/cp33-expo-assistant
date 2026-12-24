'use strict';
// Live navigation uses only the current venue access rules. Stored schedules,
// projected arrival times and time spent at other booths never affect this route.
function planRoute(state,list){
 const known=!M||!!M.known;
 const peak=known&&new Date(Date.now()+8*3600000).getUTCHours()>=15;
 const info={known,time:{peak},legs:[]};
 if(!state.routePlanned)return {rows:state.items.filter(a=>!a.done),trip:[],info};
 const entry=start?{id:start.id,x:start.x*W,y:start.y*H}:null;
 const policy=known?{peak,leg:passageLeg}:null;
 const hand=state.mode==='custom'?WishOrder.customRows(state,list,entry,policy):state.items;
 const result=WishOrder.arrange(hand,list,entry,state.mode,state.mode==='short'&&!!state.smart?.short,state.mode==='short'&&state.mustFirst!==false);
 let from=WishOrder.current(state,list)||entry;
 for(const g of result.trip){
  const leg=passageLeg(from,g,peak);
  g.passageNote=g.passageTip=leg.via==='detour'?'绕行中央广场西侧':leg.via==='direct'?'4、5 馆直连':'';
  info.legs.push(leg);
  from=g
 }
 return {...result,info}
}
