'use strict';
const PassagePanel=(()=>{
 function one(){return isRouteView()&&!S.boothsOnly&&trip.length>1&&S.nextLegOnly===true}
 function map(){
  const focus=one();
  $('mapkey').innerHTML=trip.length>1?
   '<button type="button" data-do="legView" class="legView" aria-pressed="'+focus+'">'+ic(focus?'Layers':'Route')+(focus?'显示全程':'只看下段')+'</button>'+
   '<div class="lineKey">蓝线下一段'+(focus?'':' · 虚线后续')+'</div>':'';
  $('mapkey').classList.toggle('withRoute',trip.length>1)
 }
 function frameNext(){
  const path=tripInfo.legs[0]?.points;
  if(!path?.length||!scale||!viewW||!viewH)return;
  const xs=path.map(p=>p.x),ys=path.map(p=>p.y);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const fitScale=scale/zoom;
  const size=Math.min((viewW-94)/Math.max(1,maxX-minX),(viewH-155)/Math.max(1,maxY-minY));
  zoom=clamp(size/fitScale,1,3.7);
  layout({x:(minX+maxX)/2,y:(minY+maxY)/2-16/(fitScale*zoom)});applyView()
 }
 function toggle(){
  const focus=!one();S.nextLegOnly=focus;
  dismiss();if(focus&&bigMap.open)frameNext();
  draw();map();save();
  if(focus&&tripInfo.legs[0]?.length===0)toast('下一站与起点在同一片区')
 }
 return {map,one,toggle,frameNext}
})();
