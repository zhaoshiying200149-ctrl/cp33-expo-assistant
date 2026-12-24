'use strict';
// One miniTool storage context per exhibition day. No network or browser storage.
function refreshLinkedDay(){
  $('lkDay').innerHTML='12.'+linkedDay+ic('ChevronDown');
}
function venueGuide(){
  modal('进出场指南','<div class="lkNote">CP33 · 国家会展中心（上海）。入口及开放时间请以当日现场指引为准。</div>'+
   '<h3>入场</h3><p>地铁 2 号线国家会展中心站 5、6 号口出站。常服普票经南广场至 7.1 馆安检入缓冲区，特殊着装普票过分流点后走东登录厅。</p>'+
   '<p>VIP（含特殊着装）经北广场，走 2、1 号馆间通道。</p>'+
   '<h3>离场</h3><p>4、5 馆间出口预计 15 时左右关闭，5、6 馆间出口预计同时启用，均可经天桥至 2 号线或国展 P2 停车场。接驳车服务预计 P2 15 时、北广场 16 时开启。</p>'+
   '<p>3 号馆和北登录厅之间可经北广场至国展 P15。1、8 馆之间可走天桥前往虹桥枢纽商圈。出口时间会随现场人流调整。</p>'+
   end(button('close','知道了','btn primary')));
}
const linkedHost={
 el:$,esc,ic,toast,modal,close,button,dismiss,
 expose:()=>{if(!bigMap.open)window.phoneHome?.expose()},
 expand:()=>{if(!bigMap.open&&phoneWidth())window.phoneHome?.snap('map',false)},
 transport:venueGuide,
 state:()=>({list:groups,trip,gate:start,chosen:active,pins:S.pins||{},one:PassagePanel.one(),route:isRouteView()&&!S.boothsOnly,peak:!!tripInfo?.time.peak,only:S.boothsOnly,mustFirst:S.mustFirst!==false,manual:S.diagramStart}),
 bubbleOpen:()=>!$('bubble').hidden,
 isPicking:()=>pick,
 pickAt:(pt,id)=>assign(pt[0]/1644,pt[1]/1618,id),
 lookup:b=>group(b),locate:b=>locateStop(b),
 code:b=>norm(b),
 add:(b,name)=>{edit();$('code').value=b;if(name)$('book').value=name;$('book').focus()},
 tools:actions,bind:fn=>Object.assign(actions,fn,{transport:venueGuide}),
 async updateDay(v){
   if($('miniLoading').hidden===false)return;
   close();if(bigMap.open)leaveBigMap();
   const load=$('miniLoading');load.hidden=false;
   try{
     await Profiles.switchDay(v);
     refreshLinkedDay();CPLinked.home();
     if(phoneWidth())window.phoneHome?.snap('split');
   }finally{load.hidden=true}
 },
 order:(hand,tr)=>WishOrder.order(hand,'short',tr),
 setOrigin:(id,p)=>{if(p)assign(p.x,p.y,id)},
 routeOn:()=>isRouteView()
};
