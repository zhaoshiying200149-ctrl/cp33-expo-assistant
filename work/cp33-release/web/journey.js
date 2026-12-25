'use strict';
const Journey=(()=>{
 const tickets=['常服普票','VIP（含 COSER）','普票 COSER'];
 const groups=[[tickets[0]],['VIP','含 VIP COSER'],[tickets[2]]];
 const captions=['常服 7.1馆','VIP','COSER 东厅'];
 const direction=['7.1 馆','1、2 号馆之间','东登录厅'];
 const visitors=[
   {key:'regular',line:'蓝线',gate:'7.1 馆',walk:'沿蓝线经南广场，在 7.1 馆安检检票后进入缓冲区。',
    drop:'盈港东路',lot:'进博会 P3 地面停车场',address:'青浦区蟠秀路与会恒路交叉口东 140 米'},
   {key:'vip',line:'绿线',gate:'1、2 号馆之间',walk:'沿绿线经北广场，到 1、2 号馆之间的通道。安检、检票后直接入馆，无需进入缓冲区。VIP COSER 同路线。',
    drop:'崧泽大道',lot:'北广场停车场',address:'青浦区崧泽大道与国展外环北路交叉口南 100 米'},
   {key:'coser',line:'蓝线转橙线',gate:'东登录厅',walk:'沿蓝线经南广场，到 COSER 分流点后转橙线，前往东登录厅安检、检票。',
    drop:'涞港路',lot:'进博会 P8 地面停车场',address:'闵行区华翔路与舟虹路交叉口南 120 米'}
 ];
 // 3 and 4 were retired in older backups. Never reinterpret them as the NH entrance.
 tickets[5]='常服摊主';groups[5]=['常服摊主'];captions[5]='常服摊主 北厅';direction[5]='北登录厅 NH';
 visitors[5]={key:'vendor',line:'摊主',gate:'北登录厅 NH',
   station:'2 号线 5 / 6 号口 · 17 号线 15 号口',
   walk:'从国家会展中心站出站，按指引至北登录厅入场。建议摊主打车至10号门下车，从北登录厅进入场馆；自驾或货拉拉可由10号门前往北广场停车后入场。',
   drop:'10 号门',lot:visitors[1].lot,address:visitors[1].address};
 tickets[6]='摊主COSER';groups[6]=['摊主COSER'];captions[6]='摊主COSER 东厅';direction[6]='东登录厅';
 visitors[6]={key:'vendorCoser',line:'摊主COSER',gate:'东登录厅',
   station:'建议打车至 14 号门，遵循现场指引',
   walk:'建议打车至14号门，沿北侧外围动线，在2、3号馆之间的分流点分流后，由东登录厅入场。摊主COSER通道与游客COSER通道为两条不同队伍，摊主队伍将早于游客队伍提前入场。',
   drop:'14 号门',lot:'以现场指引为准',address:'高峰期若人流较多，将开启摊主辅助通道，请遵循现场指引。'};
 const ok=id=>/^[01256]$/.test(String(id));
 // The old 3 and 4 coordinates no longer apply. Preserve a custom origin and
 // visit history, and leave profiles without an identifiable ticket unselected.
 function gateId(id){
   const key=String(id);
   if(ok(key))return key;
   if(key==='3'||key==='4'||key==='unset'||/^ocr.*摊主.*入口$/i.test(key))return 'unset';
   return null
 }
 function normalizeGate(s){
   const {gate,ticket}=s;
   s.gate=gateId(gate)??gate;
   s.ticket=gateId(gate)??gateId(ticket)??'0';
   return s.gate!==gate||s.ticket!==ticket
 }
 // Legacy imports still validate arrival codes. These have never determined
 // the indoor entrance; the selected ticket, gate and visit trail do.
 const from={m2:[],m17:[],busW:[],busN:[],west:[],north:[],east:[],south:[],pN:[],pS:[]};
 function plan(state,start,map){
   const id=gateId(start?.id);
   const native=(!map||map.known)&&ok(id);
   const saved=gateId(state.ticket);
   const ti=Number(native?id:ok(saved)?saved:0);
   const ticket=tickets[ti],side=direction[ti];
   const brief=native&&visitors[ti]?ticket+' → '+side+' · '+visitors[ti].line:'';
   return {id:'inside',shortcut:true,native,ti,ticket,side,brief,points:[],label:'场内',icon:'Ticket'};
 }
 function notes(p){
   const v=p.native&&visitors[p.ti];
   return [
     ...(v?[p.ti>=5?p.ticket+' → '+p.side+' · '+v.station:p.ticket+' → '+p.side+' · 地铁 2 号线国家会展中心站 5 / 6 号口',v.walk]:[]),
     '西出口（4、5 号馆间）约 15:00 关闭。西南、北、东出口约 15:00 启用，以现场为准。',
     '地铁 2 号线走西或西南。接驳车在国展 P2（15:00–19:00）、北广场（16:00–19:00）。'
   ]
 }
 function hall(g){
   const i=Atlas.halls.findIndex(h=>h[0]===(g.hall||Atlas.hallName(g.booth)));
   const parts=i>=0?[Atlas.ids[i]+' '+Atlas.captions[i]]:[];
   if(g.pos?.zone)parts.push(g.pos.zone+' 区');
   if(!g.pos)parts.push('待定位');
   else if(g.pos.level!=='片区'||!parts.length)parts.push(g.pos.level);
   return parts.join(' · ');
 }
 return {groups,tickets,captions,direction,visitors,from,plan,notes,hall,ok,gateId,normalizeGate}
})();
