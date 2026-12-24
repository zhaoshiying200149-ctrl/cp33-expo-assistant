'use strict';
// Live navigation uses only the current venue access rules. Stored schedules,
// projected arrival times and time spent at other booths never affect this route.
function passageClock(){
 const hour=3600000,local=(Date.now()+8*hour)%(24*hour);
 const peak=local>=15*hour;
 return {peak,untilChange:(peak?24:15)*hour-local}
}
function watchPassages(){
 // Wake at Shanghai 15:00 and midnight. Mobile browsers may suspend timers,
 // so also check after returning to the page and before using a stale route.
 let timer;
 const stale=peak=>ready&&S.routePlanned&&tripInfo?.known&&peak!==tripInfo.time.peak;
 function sync(){
   clearTimeout(timer);
   if(document.hidden)return;
   const {peak,untilChange}=passageClock();
   timer=setTimeout(sync,untilChange);
   if(!stale(peak))return;
   refresh(false);
   // The open booth card is independent of the route and may still show
   // the earlier crossing. Preserve the selected work and scroll position.
   const bubble=$('bubble');
   if(active&&!bubble.hidden&&isRouteView()&&!S.boothsOnly){
     const note=group(active)?.passageNote;
     let hint=bubble.querySelector('.viaHint');
     if(!note)hint?.remove();
     else{
       if(!hint){
         hint=document.createElement('div');hint.className='viaHint';
         bubble.querySelector('.stopHead').after(hint)
       }
       hint.textContent=note
     }
   }
   const dialog=$('dlg');
   if(!dialog.open)return;
   const scroll=dialog.scrollTop;
   if(dialog.querySelector('#itinerary'))openItinerary();
   else if(dialog.querySelector('[data-do="offlinePocket"][aria-pressed="true"]'))offlinePocket();
   dialog.scrollTop=scroll
 }
 document.addEventListener('visibilitychange',sync);
 window.addEventListener('pageshow',sync);
 window.addEventListener('focus',sync);
 window.addEventListener('click',()=>{if(stale(passageClock().peak))sync()},true);
 sync()
}
function planRoute(state,list){
 const known=!M||!!M.known;
 const peak=known&&passageClock().peak;
 const info={known,time:{peak},legs:[]};
 if(!state.routePlanned)return {rows:state.items.filter(a=>!a.done),trip:[],info};
 const entry=start?{id:start.id,x:start.x*W,y:start.y*H}:null;
 const policy=known?{peak,leg:passageLeg}:null;
 const hand=state.mode==='custom'?WishOrder.customRows(state,list,entry,policy):state.items;
 const result=WishOrder.arrange(hand,list,entry,state.mode,state.mode==='short'&&!!state.smart?.short,state.mode==='short'&&state.mustFirst!==false);
 if(state.mode==="short" && state.smart?.short && start) CPLinked.reorder(result,hand);
 let from=WishOrder.current(state,list)||entry;
 for(const g of result.trip){
  const leg=passageLeg(from,g,peak);
  g.passageNote=g.passageTip=leg.via==='detour'?'绕行中央广场西侧':leg.via==='direct'?'4、5 馆直连':'';
  info.legs.push(leg);
  from=g
 }
 return {...result,info}
}
