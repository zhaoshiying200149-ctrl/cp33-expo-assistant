'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert/strict')
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n?/g,'\n'),file=f=>read(path.join(__dirname,f))
const a=file('../CP33-Map.html').split('\n'),part=(i,j=i)=>a.slice(i-1,j).join('\n')
// CP33 map V8 (12.25). Keep these slices aligned with the standalone source.
assert(part(126).startsWith('const DATA=')&&part(126).includes(',pics=')&&part(1125).includes('credits()'))
assert(part(129).includes('scatterMaskLocal=')&&part(129).includes('zoneOutlineLocal=')&&part(297).startsWith('const zoneIndex='))
assert(part(952).includes("sheet('附近摊位'"))
function buildEngine({vendorEntrance=true}={}){
 const vendorBadge=vendorEntrance?"[[822,178],'摊主入口','#176856','#e2f7ef'],":''
 const routing=file('route.js')
 return [
 part(126).split(',pics=')[0]+';',part(127,234)
 .replace("start=='VIP'?", "start=='北厅'?([2,3].includes(h)?0:2):start=='VIP'?")
 .replace("if(j===0&&start==='VIP')", "if(j===0&&start==='北厅'&&(h===2||h===3))from=5-h; if(j===0&&start==='VIP')"),part(240),part(243),part(248,336),
 part(341,351).replace(/ *if\(searching\|\|tab.*\n/,'\n').replace('closeSheet()','closeSheet();host.expose()'),
 part(395,495).replace('function zoneLabels(h){','function zoneLabels(h){if(community?.enabled&&!printing)return;').replace('ipbar.hidden?24:115','48'),
 // The west detour is part of linkedTraces. Omit the static overlay and caption.
 part(551,674).replace('(vh>470?117:54)','(vw<620?104:117)')
  .replace('function bound(){','function bound(){if(around.open)return around.bound();')
  .replace('minZoom=Math.max(.055,minZoom)','minZoom=around.open?around.fitScale():Math.max(.055,minZoom)'),
 part(676,708),part(713,785)
  .replace(part(747),'')
  .replace('if(!within(screen(p.pt),38))continue', 'if(!within(screen(p.pt),38)||drawRoute&&!escapeLine&&items()[p.id]&&(!one||links[0]===p.id)&&!items()[p.id].done)continue')
  .replace(part(733,736),'   hallBadge(h,x,y)')
  .replace("[[822,105]", vendorBadge+"[[822,105]")
  .replace("label(plaza,'中央广场',clamp(z*34,11,23),'#35667f','',true)","label(plaza,z<.19?'广场':'中央广场',clamp(z*34,11,23),'#35667f','#f5fcff',true)")
  .replace("if(z>.58)label([822,861]", "if(z>.58&&(!community?.enabled||printing||z>1.45))label([822,861]")
  .replace("if(z<.37&&","if(z<.21)continue; if(z<.37&&"),
 file('around.js'),file('navigation.js'),part(832,869).replace('function drawPins(rr)','function drawWishlist(rr)')
 .replace('let s=focus?14:12;', 'if(p.fan&&zoom>=13.6)return tileBadge(p,t,c,focus,x,y);let s=focus?14:12;')
 .replace("j>=0?String(j+1):n?'★ '+n:'✓'","n?n+'摊':'✓'").replace('t.length*7+12','t.length*8+13')
 .replaceAll('zoom<.56','zoom<.48').replace('zoom>=.56','zoom>=.48')
 .replace("if(sel&&by.has(sel)&&zoom>=.48)pin(by.get(sel),sel,blue,true)",
   "if(sel&&by.has(sel)&&zoom>=.48&&!community?.boothHeatMarker(sel))pin(by.get(sel),fromLinked(sel)||sel,navRose,true)")
 .replace("zoom>3?id:'★'","zoom>3?fromLinked(id):'★'"),
 part(886,897)+'\n return opts\n}',part(909,915),
 part(930,977).replace('paintLanes();drawLines(rr);','paintLanes();community?.heat();drawLines(rr);')
 .replace('active=level?hallAt(center()):-1','if(around.open&&!printing)return around.draw();active=level?hallAt(center()):-1')
 .replace('hud(rr);','hud(rr);community?.labels();')
 .replace('syncBar();','').replace('miniMap()','')
 .replace(/if\(h==7\).*?\n/,'if(h===7){host.transport();return}\n')
 // Prefer the tile under the finger to a neighboring text bubble. Preserve
 // numbered route pins and the first-tap zoom for small fan booths.
 .replace(part(943,944),`
 let p=worldAt(a),h=hallAt(p)
 if(zoom>=2.9&&h>=0&&h<5){
   const routePin=drawRoute&&!escapeLine&&navPins.some(o=>Math.hypot(a[0]-o.x,a[1]-o.y)<=o.r+3)
   if(!routePin){
     const booth=pts[h].find(o=>o.fan&&Math.abs(o.pt[0]-p[0])<2&&Math.abs(o.pt[1]-p[1])<2&&inside(p,o.tile))
     if(booth)return zoom<9?focusPt(booth):detail(booth.id,true)
   }
 }
 ${part(943)}`)
 .replace(part(952)," if(near[1]&&near[1][1]<21&&near[0][1]>6)return nearbyChoices(near.slice(0,6).map(([s])=>s))")
 .replace('function tap(a){','function tap(a){\n if(around.open){around.tap(a);return}\n if(host.isPicking()){pickHere(worldAt(a));return}\n if(host.bubbleOpen()){host.dismiss();return}'),
 part(1011,1012),part(1125,1130),file('ids.js'),
 vendorEntrance?routing:routing.replaceAll('北登录厅 NH · 摊主入口','北登录厅 NH')
 ].join('\n')
}
module.exports=buildEngine
