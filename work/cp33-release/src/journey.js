'use strict';
const Journey=(()=>{
 const tickets=['常服普票','VIP','普票 COSER','摊主 COSER','常服摊主'];
 const direction=['东南侧','东北侧','东侧','东侧','北侧'];
 const ok=id=>/^[0-4]$/.test(String(id));
 // Legacy imports still validate arrival codes. These have never determined
 // the indoor entrance; the selected ticket, gate and visit trail do.
 const from={m2:[],m17:[],busW:[],busN:[],west:[],north:[],east:[],south:[],pN:[],pS:[]};
 function plan(state,start,map){
   const native=(!map||map.known)&&ok(start?.id);
   const ti=Number(native?start.id:ok(state.ticket)?state.ticket:0);
   const ticket=tickets[ti],side=direction[ti];
   return {id:'inside',shortcut:true,native,ti,ticket,side,points:[],label:'场内',icon:'Ticket'};
 }
 const notes=()=>[];
 function hall(g){
   const i=Atlas.halls.findIndex(h=>h[0]===(g.hall||Atlas.hallName(g.booth)));
   const parts=i>=0?[Atlas.ids[i]+' '+Atlas.captions[i]]:[];
   if(g.pos?.zone)parts.push(g.pos.zone+' 区');
   if(!g.pos)parts.push('待定位');
   else if(g.pos.level!=='片区'||!parts.length)parts.push(g.pos.level);
   return parts.join(' · ');
 }
 return {tickets,from,plan,notes,hall,ok}
})();
