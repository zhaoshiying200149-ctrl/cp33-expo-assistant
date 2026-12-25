'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert/strict')
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n?/g,'\n'),file=f=>read(path.join(__dirname,f))
const a=file('../CP33-Map.html').split('\n'),part=(i,j=i)=>a.slice(i-1,j).join('\n')
// CP33 map V7 (12.25). Keep these slices aligned with the standalone source.
assert(part(126).startsWith('const DATA=')&&part(126).includes(',pics=')&&part(1118).includes('credits()'))
function buildEngine({vendorEntrance=true}={}){
 const vendorBadge=vendorEntrance?"[[822,178],'摊主入口','#176856','#e2f7ef'],":''
 const routing=file('route.js')
 return [
 part(126).split(',pics=')[0]+';',part(127,231)
 .replace("start=='VIP'?", "start=='北厅'?([2,3].includes(h)?0:2):start=='VIP'?")
 .replace("if(j===0&&start==='VIP')", "if(j===0&&start==='北厅'&&(h===2||h===3))from=5-h; if(j===0&&start==='VIP')"),part(237),part(240),part(245,333),
 part(338,348).replace(/ *if\(searching\|\|tab.*\n/,'\n').replace('closeSheet()','closeSheet();host.expose()'),
 part(392,491).replace('function zoneLabels(h){','function zoneLabels(h){if(community?.enabled&&!printing)return;').replace('ipbar.hidden?24:115','48'),
 // The west detour is part of linkedTraces. Omit the static overlay and caption.
 part(546,669).replace('(vh>470?117:54)','(vw<620?104:117)'),part(671,701),part(706,778)
  .replace(part(740),'')
  .replace('if(!within(screen(p.pt),38))continue', 'if(!within(screen(p.pt),38)||drawRoute&&!escapeLine&&items()[p.id]&&(!one||links[0]===p.id)&&!items()[p.id].done)continue')
  .replace(part(726,729),'   hallBadge(h,x,y)')
  .replace("[[822,105]", vendorBadge+"[[822,105]")
  .replace("label(plaza,'中央广场',clamp(z*34,11,23),'#35667f','',true)","label(plaza,z<.19?'广场':'中央广场',clamp(z*34,11,23),'#35667f','#f5fcff',true)")
  .replace("if(z>.58)label([822,861]", "if(z>.58&&(!community?.enabled||printing||z>1.45))label([822,861]")
  .replace("if(z<.37&&","if(z<.21)continue; if(z<.37&&"),
 file('navigation.js'),part(825,862).replace('function drawPins(rr)','function drawWishlist(rr)')
 .replace("j>=0?String(j+1):n?'★ '+n:'✓'","n?n+'摊':'✓'").replace('t.length*7+12','t.length*8+13')
 .replaceAll('zoom<.56','zoom<.48').replace('zoom>=.56','zoom>=.48')
 .replace("if(sel&&by.has(sel)&&zoom>=.48)pin(by.get(sel),sel,blue,true)",
   "if(sel&&by.has(sel)&&zoom>=.48&&!community?.boothHeatMarker(sel))pin(by.get(sel),fromLinked(sel)||sel,navRose,true)")
 .replace("zoom>3?id:'★'","zoom>3?fromLinked(id):'★'"),
 part(879,890)+'\n return opts\n}',part(902,908),
 part(923,970).replace('paintLanes();drawLines(rr);','paintLanes();community?.heat();drawLines(rr);')
 .replace('hud(rr);','hud(rr);community?.labels();')
 .replace('syncBar();','').replace('miniMap()','')
 .replace(/if\(h==7\).*?\n/,'if(h===7){host.transport();return}\n')
 .replace('function tap(a){','function tap(a){\n if(host.isPicking()){pickHere(worldAt(a));return}\n if(host.bubbleOpen()){host.dismiss();return}'),
 part(1004,1005),part(1118,1123),file('ids.js'),
 vendorEntrance?routing:routing.replaceAll('北登录厅 NH · 摊主入口','北登录厅 NH')
 ].join('\n')
}
module.exports=buildEngine
