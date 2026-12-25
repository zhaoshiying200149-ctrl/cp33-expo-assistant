'use strict';
function journey(){
 return Journey.plan(S,start,M)
}
function firstHall(g){
 if(!g||M&&!M.known||g.pos?.level==='手动')return '';
 const i=Atlas.halls.findIndex(h=>h[0]===g.hall);
 if(i<0)return '';
 const q=['西北','西北','东北','东北','东南','西南','西南','东南','北'][i];
 return '认准'+q+'侧的 '+Atlas.ids[i]+' '+Atlas.captions[i]+(g.pos?.zone?'，再找 '+g.pos.zone+' 区':'')+'。';
}
function openItinerary(){
 if(!isRouteView()||S.boothsOnly)return;
 const p=journey(),here=activeOrigin(),first=trip[0];
 const byHall=new Map();
 for(const g of trip){
   const i=Atlas.halls.findIndex(h=>h[0]===(g.hall||Atlas.hallName(g.booth)));
   const key=i<0?'未识别场馆':Atlas.captions[i]+' · '+Atlas.ids[i];
   if(!byHall.has(key))byHall.set(key,[]);
   byHall.get(key).push(g)
 }
 const stopList=[...byHall].map(([hall,rows])=>{
   const stops=rows.map(g=>{
     const sub=Journey.hall(g),copy=g.items.filter(a=>!a.done).map(a=>a.title).filter(t=>t!==g.booth).join('、');
     return `<li><button type="button" data-do="fromPlan" data-v="${esc(g.booth)}"><span class="stepNumber">${g.n}</span><span><b>${esc(g.booth)}</b> ${laterTag(g)} <em>${esc(sub)}</em>${g.passageTip?'<small class="viaHint">'+esc(g.passageTip)+'</small>':''}${copy?'<small>'+esc(copy)+'</small>':''}</span>${ic('Locate')}</button></li>`
   }).join('');
   return `<details open class="planHall"><summary>${esc(hall)} · ${rows.length} 摊</summary><ol class="planStops">${stops}</ol></details>`
 }).join('');
 const entry=here?'从 '+here.booth+' 出发':p.native?p.ticket+' · '+p.side:start?.name||'入口待标记';
 const startBtn=button('planStart',here?'定位当前摊位':start?'定位入口':'标记入口','legAction','Locate');
 const lead=!S.items.length?'还没有想逛的摊位':pending.length?'还有摊位待定位':!start?'请先标记入场口':'已全部逛完';
 modal('场内路线',`<div id="itinerary">
   <section class="planPart"><span>${ic(here?'Locate':'Flag')}</span><div><b>${esc(entry)}</b>${startBtn}</div></section>
   ${button('transport','进出场指南','goGuide','Signpost',here?'exit':'entry')}
   ${first?'<div class="finishPlan"><strong>'+nextLabel(first)+esc(first.booth)+'</strong>'+stopButtons(first)+'</div>'+stopList:'<p>'+lead+'</p>'}
   ${pending.length?button('todo',pending.length+' 摊待定位','btn wide','MapPin'):''}
   ${end(button('close','返回地图'),trip.length?button('savePlan','保存路线','btn primary','Download'):'')}</div>`)
}
// Fixed vertices keep a shared passage identical in both directions. The
// uploaded CP33 overview and the built-in diagram have different projections.
function indoorPath(pts,peak=false){
 if(pts.length<2||M&&!M.known)return pts;
 const path=[pts[0]];
 for(let i=1;i<pts.length;i++)path.push(...passageLeg(pts[i-1],pts[i],peak).points.slice(1));
 return path
}
const cpPassages={
 diagram:{
   // Clockwise from the north. Index 18 is the inside bend west of the plaza.
   ring:[[560,267],[601,282],[626,313],[649,342],[691,349],[709,385],
         [719,423],[706,476],[695,493],[669,523],[630,554],[595,574],
         [560,582],[519,571],[487,546],[463,520],[435,499],[409,466],
         [401,423],[409,381],[429,349],[471,342],[494,313],[519,282]],
   // Each connector contains a ring index and optional points from the hall
   // or the ticket entrance towards the ring, in that order.
   halls:[[19,[283,384],[364,384]],[21,[447,312]],[3,[673,312]],[5,[785,380]],
          [8,[723,504]],[17,[275,444],[364,449]],[14,[489,561]],[10,[654,578]],[0]],
   gates:[[9,[692,536]],[4,[724,298]],[6,[997,423]]],
   bridge:[[283,384],[315,403],[315,423],[315,442],[275,444]]
 },
 original:{
   ring:[[602,490],[638,502],[675,522],[696,550],[730,576],[746,600],
         [748,643],[736,678],[714,713],[696,743],[671,771],[637,790],
         [602,793],[563,787],[529,780],[489,769],[500,728],[473,686],
         [464,643],[468,600],[474,570],[510,550],[536,528],[563,501]],
   halls:[[20,[479,511]],[22,[511,491]],[2,[705,490]],[5,[802,572]],
          [7,[809,683]],[15,[468,778]],[13,[548,814]],[11],[0]],
   gates:[[12,[683,918],[605,866]],[3,[733,502]],[6,[847,643]]],
   bridge:[[341,573],[341,643],[341,711]],
   west:[[0,[[119,381],[221,279],[466,522],[387,587],[300,566]]],
         [5,[[121,897],[297,715],[386,691],[467,759],[225,1004]]]]
 }
};
function passageLeg(from,to,peak=false){
 const finish=(points,via='')=>{
   let length=0;
   for(let i=1;i<points.length;i++)length+=Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y);
   return {points,via,length}
 };
 const straight=()=>finish([from,to]);
 if(M&&!M.known||from.x===to.x&&from.y===to.y)return straight();
 const map=M?cpPassages.original:cpPassages.diagram;
 const sx=M?(M.w||1179)/1179:1,sy=M?(M.h||1166)/1166:1;
 const point=([x,y])=>({x:x*sx,y:y*sy});
 // Only infer a manual marker's wing from the calibrated map, never its name.
 function westWing(p){
   const x=p.x/sx,y=p.y/sy;
   if(M){
     for(const [id,poly] of map.west){
       let inside=false;
       for(let i=0,j=poly.length-1;i<poly.length;j=i++){
         const [ax,ay]=poly[i],[bx,by]=poly[j];
         if((ay>y)!==(by>y)&&x<ax+(bx-ax)*(y-ay)/(by-ay))inside=!inside;
       }
       if(inside)return id;
     }
   }else for(const i of [0,5]){
     const [,cx,cy,degrees,w,h]=Atlas.halls[i],r=degrees*Math.PI/180;
     const a=(x-cx)*Math.cos(r)+(y-cy)*Math.sin(r);
     const b=(y-cy)*Math.cos(r)-(x-cx)*Math.sin(r);
     if(Math.abs(a)<=w/2&&Math.abs(b)<=h/2)return i;
   }
   return -1
 }
 const gate=from.pos||from.hall?null:from.id??start?.id;
 const entry=gate==='5'?[0]:gate==='6'?map.gates[2]:/^[0-2]$/.test(gate)?map.gates[gate]:null;
 const hall=p=>p.pos?.level==='手动'||!p.hall?westWing(p):Atlas.halls.findIndex(h=>h[0]===p.hall);
 const a=entry?-1:hall(from),b=hall(to);
 if((!entry&&a<0)||b<0||a===b)return straight();
 const west=(a===0&&b===5)||(a===5&&b===0);
 if(west&&!peak){
   const bridge=map.bridge.map(point);
   return {...finish([from,...(a===0?bridge:bridge.reverse()),to],'direct'),toHall:b===5?5:4}
 }
 if(!peak&&(from.pos?.level==='手动'||to.pos?.level==='手动'||gate==='own'))return straight();
 const adjacent=entry?!(M&&Number(gate)===0)&&(gate==='5'?[1,2]:gate==='6'?[3,4]:[[4,7],[2,3],[3,4]][gate]).includes(b):
   [[0,1],[2,3],[4,7],[5,6]].some(pair=>pair.includes(a)&&pair.includes(b));
 if(adjacent)return straight();
 const [i,...leave]=entry||map.halls[a],[j,...arrive]=map.halls[b],ring=map.ring;
 // Pick the shorter arc, using the same arc for a reversed leg even on ties.
 const step=Math.abs(j-i)>ring.length/2?-Math.sign(j-i):Math.sign(j-i);
 const arc=[i];
 while(arc.at(-1)!==j)arc.push((arc.at(-1)+step+ring.length)%ring.length);
 const points=[from,...leave.map(point),...arc.map(k=>point(ring[k])),...arrive.reverse().map(point),to];
 return finish(points,peak&&arc.includes(18)?'detour':'')
}
// The export pipeline still calls this hook. Indoor legs are drawn by RouteLanes.
function printApproach(){}
// Directional guidance ends on the mapped central ring. There is no surveyed
// door location or guarantee that an exit is open.
function exitGuidance(last,known,peak,choice){
 const neutral={short:'按现场指引离场',text:'请确认所在场馆及开放出口，跟随现场离场标识。'};
 const hall=Atlas.halls.findIndex(h=>h[0]===last.hall);
 if(!known||hall<0||last.pos?.level==='手动')return neutral;
 const label=Atlas.captions[hall];
 if(!peak)return {short:'西侧离场方向',text:label+' → 4、5 号馆之间的西出口，经天桥可至地铁 2 号线或国展 P2。约 15:00 关闭，以现场为准。'};
 const geom=M?cpPassages.original:cpPassages.diagram,[start,...link]=geom.halls[hall];
 const stops={north:[0,'北侧','3 号馆与北登录厅之间，往北广场'],east:[6,'东侧','1、8 号馆之间的东登录厅，往虹桥枢纽商圈'],southwest:[15,'西南侧','5、6 号馆之间，经天桥往地铁 2 号线或国展 P2']};
 const ring=geom.ring,n=ring.length;
 const gap=k=>Math.min(Math.abs(k-start),n-Math.abs(k-start));
 const key=stops[choice]?choice:Object.keys(stops).sort((a,b)=>gap(stops[a][0])-gap(stops[b][0]))[0];
 const [goal,side,mark]=stops[key],indices=[start];
 const step=Math.abs(goal-start)>n/2?-Math.sign(goal-start):Math.sign(goal-start);
 while(indices.at(-1)!==goal)indices.push((indices.at(-1)+step+n)%n);
 const sx=M?W/1179:1,sy=M?H/1166:1;
 const points=[{x:last.x,y:last.y},...[...link,...indices.map(i=>ring[i])].map(([x,y])=>({x:x*sx,y:y*sy}))];
 const path=label+' → 中央广场'+(indices.includes(18)?'西侧':'')+'内圈 → '+mark;
 return {points,short:side+'离场方向',text:path+'。散场出口约 15:00 启用，开放情况以现场为准。'}
}
