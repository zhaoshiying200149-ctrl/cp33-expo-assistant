'use strict';
// Reuse the same canvas, map data, paths and print coordinates as the web build.
// The mini tool owns its input methods, persistence, photo bridge and navigation.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base=path.resolve(__dirname,'../../fusion');
const get=f=>fs.readFileSync(path.join(base,f),'utf8').replace(/\r\n?/g,'\n');
function patch(name,s){
 function edit(_,...changes){
   for(const [a,b] of changes){
     assert(typeof a==='string'?s.includes(a):a.test(s),name+': '+a);
     s=s.replace(a,()=>b);
   }
 }
 switch(name){
 case 'journey.js':
   return s.replace(",'摊主 COSER','常服摊主'",'').replace('/^[0-4]$/','/^[0-2]$/');
 case 'venue.js':
   return s.replace(/    \['摊主 COSER 入口'.*\n/,'');
 case 'app.js':
   edit(name,
    ['MiniUI.start();','refreshLinkedDay();MiniUI.start();'],
    ["'少走回头路'","'按馆顺路 · 少走回头路'"],
    [/function draw\(\)\{[\s\S]*?\n\}\nfunction dismiss\(/,'function draw(){if(ready)CPLinked.update()}\nfunction dismiss('],
    ['function dismiss(){const hadBubble','function dismiss(){if(ready) CPLinked.clearPin();const hadBubble'],
    ["const nearbyIds=typeof MarkerLayout==='undefined'?[]:MarkerLayout.nearby(b);","const nearbyIds=[];"],
    ['active=b;if(focus)panTo(g.x,g.y);','active=b;CPLinked.focusBooth(b);'],
    ["esc(g.pos.level)} "+'$'+"{esc(g.pos.zone||'')}","esc(g.pos.zone||g.pos.level)}"],
    ["tool('edit','编辑','Pencil',selected.uid)","tool('linkedDoors','从这里找门','DoorOpen',b)}"+'$'+"{tool('edit','编辑','Pencil',selected.uid)"],
    ['if(focus)center(focus.x,focus.y);','CPLinked.resize();'],
    ['center(start.x*W,start.y*H);','CPLinked.origin();'],
    ['in:()=>zoomAt(1.35),out:()=>zoomAt(1/1.35),fit:()=>{if(!pick)dismiss();fit(true);draw()}',"in:()=>CPLinked.magnify(1.65),out:()=>CPLinked.magnify(1/1.65),fit:()=>{const p=pick;CPLinked.home();if(p)setGate('pick')}"],
    ['if(isRouteView())fit();refresh(true,true)','if(isRouteView())CPLinked.home();refresh(true,true)']
   );
   break;
 case 'behavior.js':
   edit(name,["['guide','使用帮助','CircleHelp']","['linkedCredits','关于联图','MapPinned'],['guide','使用帮助','CircleHelp']"],
    ['dismiss();expandList(false);refresh(true,true)','dismiss();expandList(false);CPLinked.home();refresh(true,true)']);
   break;
 case 'cpp-flow.js':
   edit(name,['close();dismiss();fit();refresh(true,true);','close();dismiss();fit();CPLinked.home();refresh(true,true);'],
    ["'<p class=\"cppDate\">'+dayNote","'<p class=\"cppDate\">导入 12 月 '+linkedDay+' 日清单。'+dayNote"]);
   break;
 case 'passages.js':
   edit(name,['let from=WishOrder.current(state,list)||entry;', 'if(state.mode==="short" && state.smart?.short && start)CPLinked.reorder(result,hand);\n let from=WishOrder.current(state,list)||entry;']);
   break;
 case 'passage-ui.js':
   edit(name,[/if\(focus&&bigMap.open\)frameNext\(\);/,'if(focus)CPLinked.showLeg();else CPLinked.home();']);
   break;
 case 'tree.js':
   edit(name,[/    for\(const control of list\.querySelectorAll\('\.hallToggle'\)\)\{/,
    "    if(route)list.insertAdjacentHTML('beforeend',button('cpp','＋','lkImport',''));\n    if(route)list.lastElementChild.setAttribute('aria-label','导入心愿单');\n    for(const control of list.querySelectorAll('.hallToggle')){"]);
   break;
 case 'export-map.js':
   require(path.join(base,'print.cjs'))(edit);
   s=s.replaceAll('S.custom','S.diagramStart');
   break;
 }
 return s;
}
function html(s){
 return s.replace('<h1>逛本地图</h1>','<div class="brandCopy"><h1>逛本地图</h1><small class="lkByline"><span>设计者：铁狼&amp;江江&amp;pigeonry</span> <span>xhs-id：buyaoshangban</span></small></div>')
  .replace('<div id="stage">','<div id="stage">'+get('controls.html')+'<button type="button" id="transport" data-do="transport"><i data-i="Signpost"></i>进出场</button>')
  .replace('<div id="view" tabindex="0" aria-label="摊位分区与路线图，支持缩放和拖动">','<div id="view" aria-hidden="true">')
  .replace('轻点地图选择起点','放大后点摊位选起点');
}
function css(){
 return get('map.css').replace(/#stage:has\(\.lkBottom\)/g,'#stage')
   .replace(/#stage:has\(#bubble:not\(\[hidden\]\)\)/g,'#stage.lkBubble')
   .replace(/#dlg:has\(\.lkResults\)/g,'#dlg.lkPanel')
   .replace('max-height:min(58dvh,540px);','max-height:58vh;max-height:min(58dvh,540px);')
   .replace(/(html.*?)--panelTop:.+$/gm,'$1--panelTop:calc(var(--head) + 36vh)}');
}
function map(){
 const engine=require(path.join(base,'engine.cjs'))({vendorEntrance:false});
 return get('map.js').replace('/* LINKED_MAP_CORE */',()=>engine)
   .replace(/<a href="https:[^>]+>CP33 终宣场地图<\/a>/,'CP33 终宣图')
   .replace('逛本地图 · 铁狼　｜　联图 · cn：pigeonry','设计者：铁狼&amp;江江&amp;pigeonry　｜　联图 · cn：pigeonry')
   .replace('const d=host.state()\n   drawRoute=',"const d=host.state()\n   el('stage').classList.toggle('lkBubble',host.bubbleOpen());\n   el('stage').classList.toggle('lkPicking',!!host.isPicking());\n   drawRoute=");
}
module.exports={html,patch,css,map};
