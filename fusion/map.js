// Linked canvas adapted from cn：pigeonry, CP33-Map.html V8.
// Keep drawing, hit testing and routing private. Only the 030 guest state is saved.
const CPLinked=((host)=>{
 const {el,esc,ic,button,modal,toast}=host
 const $=sel=>sel==='#canvas'?el('linkedSurface'):sel==='#surface'?el('linkedCanvas'):document.querySelector(sel)
 /* LINKED_MAP_CORE */
 S=[{list:{},start:'广场'}]
 function collapseIP(){opened=false;paint()}
 function resetIP(){chosen=null;lanePick=null;zoneOn=true}
 function closeSheet(){host.close()}
 const displayName=p=>fromLinked(p.id)||p.id
 const hallName=h=>['捌','壹','贰','叁','肆','CPB','CPA'][h]
 const area=p=>[title(p.h)+' 馆',p.name||p.row,p.band].filter(Boolean).join(' · ')
 const scatterHalls=[1,2,3,4,0].map(h=>({h,booths:pts[h].filter(p=>p.scatter)})).filter(g=>g.booths.length)
 const resolve=b=>toLinked(host.state().pins[b]?.linked||b)
 const original=id=>items()[id]?.booth||fromLinked(id)
 const startID=()=>{
   let {gate,manual}=host.state()
   return gate?.booth?resolve(gate.booth):gate?.id==='own'?toLinked(manual?.linked)||'广场':({0:'普票',1:'VIP',2:'东厅',5:'北厅'})[gate?.id]||'广场'
 }
 let printing=false
 const around=createAround()
 const community=host.community?.({
   host,arr,zoneIndex,axes,middles,uv,plaza,ctx,screen,paint,jumpIP,title,displayName,go,focusBooth,
   view:()=>({vw,vh,zoom,minZoom,level,active,chosen,lanePick,hits}),resolve
 })
 function position(code){
   const p=by.get(resolve(code))
   if(!p)return null
   return {hall:hallName(p.h),zone:p.zone?.name||'',scatter:!!p.scatter,level:p.scatter?'散摊':'摊位示意',x:p.pt[0]/1644,y:p.pt[1]/1618}
 }
 // Pre-035 exports only stored the normalized coordinates. Restore a booth
 // only on a unique exact match. A nearby booth can be in a different aisle.
 function idAtPoint(x,y){
   if(!Number.isFinite(x)||!Number.isFinite(y))return null
   let id=null
   for(const p of arr){
     if(p.pt[0]/1644!==x||p.pt[1]/1618!==y)continue
     if(id!==null)return null
     id=p.id
   }
   return id
 }
 function reorder(result,hand){
   if(!result.trip.length)return
   const lookup=new Map(result.trip.map(g=>[resolve(g.booth),g]))
   if(lookup.size!==result.trip.length||lookup.has(''))return
   const {mustFirst,peak}=host.state()
   const first=[],rest=[]
   for(const [id,g] of lookup)(mustFirst&&g.must?first:rest).push(id)
   // When replanning from a booth, clear that hall before leaving it.
   const inOrder=(ids,start)=>{
     const here=by.get(start),same=id=>by.get(id).h===here.h
     if(!here||!ids.some(same))return linkedOptimize(ids,start,peak)
     const current=linkedOptimize(ids.filter(same),start,peak)
     return current.concat(linkedOptimize(ids.filter(id=>!same(id)),current.at(-1),peak))
   }
   const a=inOrder(first,startID())
   const b=inOrder(rest,a.at(-1)||startID())
   const next=a.concat(b).map(id=>lookup.get(id))
   if(next.length!==result.trip.length||next.some(g=>!g))return
   result.trip=next;result.rows=host.order(hand,next)
 }
 let links=[],peak=false,one=false,exitOptions=[],display='',tracked=''
 function update(){
   const d=host.state()
   drawRoute=d.route;one=d.one;peak=d.peak
   const list=Object.create(null)
   for(const g of d.list){
     const id=resolve(g.booth)
     if(id)list[id]={booth:g.booth,done:g.done,note:g.items[0].title}
   }
   cur().list=list;cur().start=startID()
   links=d.trip.map(g=>resolve(g.booth)).filter(Boolean)
   if(tracked&&!d.chosen){sel='';tracked=''}
   if(!vw)scene(false);paint()
 }
 function getRoute(){
   const ids=one?links.slice(0,1):links
   const sig=JSON.stringify([ids,cur().start,peak])
   if(signature!==sig){
     signature=sig
     route=linkedRoute(ids,cur().start,peak)
   }
   return route
 }
 function fitLine(points){
   if(!points.length)return
   const b=boundsOf(points)
   moveTo(b.mid,Math.min(14,(vw-62)/(b.w+6),Math.max(80,vh-118)/(b.h+6)))
 }
 function showLeg(){
   update()
   const rr=getRoute()
   resetIP();escapeLine=null
   fitLine(rr.traces.flatMap(t=>t.points))
 }
 const clearPin=()=>{sel='';tracked='';paint()}
 function home(){
   if(host.bubbleOpen()||host.isPicking())host.dismiss()
   go(-1)
 }
 function go(i){
   resetIP();closeSheet();sel='';tracked='';hall=i;manualFlow=false;escapeLine=null
   if(i>=0)host.expose()
   scene(false);frameHall(i,true)
 }
 function origin(){
   const id=startID(),p=by.get(id)
   if(p)focusBooth(original(id))
   else moveTo(({'北厅':northEntry,'VIP':[1386,265],'普票':[1283,1477],'东厅':[1421,809]})[id]||plaza,1.4)
 }
 function focusBooth(b){
   let id=resolve(b),p=by.get(id);if(!p)return
   resetIP();sel=id;tracked=b;hall=p.h;escapeLine=null
   scene(false)
   let z=p.fan?21:p.cp?6.8:17
   moveTo([p.pt[0],p.pt[1]+Math.min(85,vh*.19)/z],z,true)
 }
 function pickHere(w){
   const h=hallAt(w)
   if(h<0||h===7)return toast('请先点选有摊位的展馆')
   if(zoom<1.45){moveTo(w,3);return}
   let p=pts[h].reduce((a,b)=>dist(w,a.pt)<dist(w,b.pt)?a:b)
   if(zoom<6||dist(w,p.pt)*zoom>48){moveTo(w,Math.max(14,zoom));return toast('点选摊号作为位置')}
   if(host.isPicking()!=='@'&&host.lookup(displayName(p)))return toast('该摊已在清单中，请编辑原摊号')
   host.pickAt(p.pt,p.id)
 }
 function gateCard(h,i){
   const d=gates[h][i],next=d.neighbor
   modal(title(h)+' 馆 · '+d.dir+'侧出入口','<p>朝向'+esc(d.dest)+'。开放情况以现场指引为准。</p><div class="lkActions">'+
    button('lkGate','在图上查看','btn primary','MapPin',h+','+i)+(next>=0&&next<7?button('lkGo',title(next)+' 馆','btn','',next):'')+'</div>')
 }
 function doors(code){
   const id=code?resolve(code):sel,p=by.get(id),h=p?.h??active
   if(h<0||h>6)return hallsMenu()
   if(host.bubbleOpen())host.dismiss()
   sel=id;exitOptions=exitRoute(h)
   modal(title(h)+' 馆 · 找门','<p>从'+esc(p?displayName(p):'地图中心')+'附近出发，按图上步行距离估算。请以现场开放情况为准。</p><div class="lkResults">'+exitOptions.map(({d},i)=>
     row('lkShowExit',i,(i?'':'最近 · ')+d.dir+'侧出入口','朝向'+d.dest,'DoorOpen')).join('')+'</div>')
 }
 function showExit(i){
   closeSheet();escapeLine=exitOptions[+i];resetIP();if(!escapeLine)return
   host.expand();scene(false);fitLine(escapeLine.points);paint()
 }
 function routeMenu(){
   const rr=linkedRoute(links,cur().start,peak)
   const legs=rr.legs
   let content='<p class="lkNote">从 '+esc(loc(rr.start)||rr.start)+' 出发，红色虚线为步行路线，金星标出下一站。通道开放情况请以现场为准。</p>'
   if(rr.leave)content+=row('lkGo',rr.leave.h,title(rr.leave.h)+' 馆 · 离馆',rr.leave.ex.title,'DoorOpen')
   for(const leg of legs){
     const g=leg.entry
     content+=row('lkGo',leg.h,title(leg.h)+' 馆 · '+leg.steps.length+' 摊',g.id?'从 '+displayName(g)+' 继续':'入馆 · '+(g.title||'广场侧').split(' · ')[0],'MapPinned')
     content+='<div class="lkSteps">'+leg.steps.map(o=>button('lkSpot',o.n+'　'+esc(displayName(o.p)),'btn','',o.p.id)).join('')+'</div>'
     if(leg.to>=0)content+='<div class="lkVia">离馆 · '+esc(leg.ex.title.replace(/ · 通往 .+$/,''))+' → '+title(leg.to)+' 馆</div>'
   }
   modal('跨馆指引','<div class="lkResults">'+content+'</div>')
 }
 function row(act,v,t,s,icon='ChevronRight'){
   return button(act,'<span><b>'+esc(t)+'</b><small>'+esc(s||'')+'</small></span>'+ic(icon),'lkRow','',String(v))
 }
 function spotRow(p){
   return row('lkSpot',p.id,displayName(p)+(items()[p.id]?' · 已在清单':''),area(p),'MapPin')
 }
 function nearbyChoices(booths){
   modal('附近摊位','<div class="lkResults">'+booths.map(spotRow).join('')+'</div>')
 }
 function detail(id){
   const p=by.get(id);if(!p)return
   if(items()[id]){closeSheet();host.expose();host.locate(original(id));return}
   const caption=p.scatter?'白底摊位，可加入心愿单和路线。':
     p.band?(p.fan&&!p.lane?.sub?'普通区 · 无具名街道 · ':'所在摊段 ')+p.band:'摊位位置按终宣图示意'
   modal(displayName(p)+' · '+title(p.h)+' 馆','<div class="lkDetail'+(p.scatter?' lkLoose':'')+'"><strong>'+esc(p.name||p.row)+'</strong><p>'+esc(caption)+'</p></div><div class="lkActions">'+
    button('lkLocate','地图定位','btn','MapPin',id)+button('lkAdd','加入心愿单','btn primary','Plus',id)+
    button('linkedDoors','从这里找门','btn','DoorOpen',id)+button('lkStart','从这里出发','btn','Flag',id)+'</div>'+
    (p.zone?row('lkZoneList',p.zone.id,p.zone.name,'查看专区与街道'):'')+(community?.entry(id)||''))
 }
 function hallsMenu(){
   const opts=[1,2,3,4,0,5,6,7].map(h=>{
     let count=todo().filter(id=>by.get(id).h===h).length
     return '<button data-do="lkGo" data-v="'+h+'" class="lkHall"><span style="background:'+palette[h]+'">'+title(h)+'</span><div><b>'+category(h)+(count?' · 待逛 '+count:'')+'</b><small>'+esc(topics[h]||'常服普票经南广场入场')+'</small></div>'+ic('ChevronRight')+'</button>'
   })
   modal('展馆与街道','<div class="lkActions">'+button('lkSearch','搜全场','btn primary','Search')+button('transport','进出场指南','btn','Signpost')+'</div><div class="lkResults">'+opts.join('')+'</div>')
 }
 function zoneList(i){
   const z=zoneIndex[+i];if(!z)return
   modal(title(z.h)+' 馆 · '+z.name,'<p class="lkNote">按终宣分区估算，点街道高亮对应摊段。</p>'+
    button('lkZone','高亮整个专区','btn primary wide','Layers',z.id+',-1')+'<div class="lkResults">'+z.streets.map(g=>row('lkZone',z.id+','+g.n,g.sub?g.name:'普通区（无具名街道）',g.runs.map(r=>r.caption).join(' · '),'MapPin')).join('')+'</div>')
 }
 // Browse white booths by hall and row without adding fictional zones to the index.
 function scatterResults(h){
   const hall=scatterHalls.find(g=>g.h===h)
   if(!hall){
     const count=scatterHalls.reduce((n,g)=>n+g.booths.length,0)
     return '<div class="lkDetail lkLoose"><strong>全场 '+count+' 个散摊</strong><p>白底摊位不属于任何专区或街道。</p></div>'+
       scatterHalls.map(({h,booths})=>{
         const keys=[...new Set(booths.map(p=>p.row))]
         return row('lkScatter',h,title(h)+' 馆 · '+booths.length+' 个散摊',
           keys.slice(0,4).join('、')+(keys.length>4?' 等 '+keys.length+' 排':''))
       }).join('')
   }
   const rows=new Map()
   for(const p of hall.booths){
     if(!rows.has(p.row))rows.set(p.row,[])
     rows.get(p.row).push(p)
   }
   return '<div class="lkScHead">'+button('lkScatter','全部场馆','btn','ChevronLeft','-1')+
     '<b>'+title(h)+' 馆 · '+hall.booths.length+' 个散摊</b></div>'+
     [...rows].map(([key,ps])=>'<div class="lkScRow"><strong>'+esc(key)+'</strong><div>'+
       ps.sort((a,b)=>Number(a.num)-Number(b.num)).map(p=>button('lkSpot',esc(p.id)+(items()[p.id]?' ✓':''),'btn','',p.id)).join('')+'</div></div>').join('')
 }
 function showMatches(out){
   const list=el('lkMatches')
   list.innerHTML=out;list.scrollTop=0
 }
 function search(){
   modal('搜全场','<div class="lkSearchBox">'+ic('Search')+'<input id="lkQ" type="search" placeholder="摊号、IP、街道或展商" aria-label="搜全场" autocomplete="off" maxlength="60"></div><div class="lkSteps" id="lkQuick">'+['散摊','全职高手','恋与深空','创摊','CPS75','捌A01'].map(t=>button('lkQuick',t,'btn','',t)).join('')+'</div><div class="lkResults" id="lkMatches"></div>')
   const input=el('lkQ')
   input.oninput=()=>{
    const raw=input.value.trim(),q=norm(raw)
    let out='',ix=0
    el('lkQuick').hidden=q==='散摊'
    if(q==='散摊')return showMatches(scatterResults())
    if(q){
     const main=by.get(toLinked(host.code(raw)))||exact(q)
     if(main)out+=spotRow(main)
     let zones=zoneIndex.filter(z=>norm(z.key).includes(q)||z.streets.some(g=>norm(g.name).includes(q)))
     for(const z of zones.slice(0,18)){
       let hit=z.streets.filter(g=>norm(g.name).includes(q))
       if(community?.enabled){
         out+=community.searchRows(z,hit)
         continue
       }
       out+=row('lkZoneList',z.id,title(z.h)+' 馆 · '+z.name,(hit.length?hit:z.streets).slice(0,3).map(g=>g.name).join('、')+'　·　查看摊段','Layers')
     }
     for(const p of arr){
       if(p===main)continue
       if(p.id.includes(q)||displayName(p).includes(q)||(!p.fan&&norm(p.name||'').includes(q))||items()[p.id]&&norm(items()[p.id].note||'').includes(q)){
         out+=spotRow(p);if(++ix>=55)break
       }
     }
     if(!out)out='<p class="lkNote">未找到，试试完整摊号或专区名称。</p>'
    }else{
      out='<p class="lkNote">按展馆浏览专区与街道</p>'+[1,2,3,4,0].map(h=>row('lkTopics',h,title(h)+' 馆 · '+kind(h),topics[h])).join('')
    }
    showMatches(out)
   }
   input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){if(norm(input.value)==='散摊')input.blur();else el('lkMatches').querySelector('button')?.click()}}
   input.oninput();input.focus()
 }

 function dayMenu(){
   modal('切换清单','<p class="lkNote">先选日期，再导入对应的心愿单。两天的清单和进度分别保存在本机。升级前的清单在 12 月 26 日。</p><div class="lkResults">'+
   [['26','12 月 26 日 · 周六','第一天心愿单'],['27','12 月 27 日 · 周日','第二天心愿单']].map(([d,n,t])=>row('lkSwitch',d,n,t,d===linkedDay?'Check':'ChevronRight')).join('')+'</div>')
 }
 function hud(rr){
   let h=active,a=el('lkExit'),b=el('lkWalk'),r=el('lkBack'),c=el('lkHalls')
   a.hidden=h<0||h>6||!!escapeLine
   el('linkedView').classList.toggle('lkEscape',!!escapeLine)
   b.hidden=(!rr?.order.length||!!escapeLine||h>=0&&h<7)&&!host.state().only
   const walkLabel=host.state().only?'显示路线':'跨馆指引'
   if(b.textContent!==walkLabel)b.textContent=walkLabel
   let message=escapeLine?'结束找门 · '+escapeLine.d.dir+'门':chosen?(lanePick?.name||chosen.name)+' ×':sel&&!items()[sel]?displayName(by.get(sel))+(by.get(sel).scatter?' · 散摊':'')+' · 查看':''
   r.hidden=!message;if(r.textContent!==message)r.textContent=message
   const name=h>=0?title(h)+'馆':'展馆'
   if(c.lastChild.textContent!==name)c.lastChild.textContent=name
   el('ratio').textContent=Math.round(100*zoom/minZoom)+'%'
   el('lessMap').disabled=el('out').disabled=zoom<=minZoom+.001
   el('moreMap').disabled=el('in').disabled=zoom>=31.99
 }

 host.bind({
  linkedDoors:doors,lkShowExit:showExit,lkWalk:()=>host.state().only?host.tools.booths():routeMenu(),lkSearch:search,lkHalls:hallsMenu,
  lkLocate:id=>{closeSheet();host.expose();focusBooth(fromLinked(id));tracked=''},
  lkGo:s=>go(+s),lkSpot:id=>detail(id),
  lkGate:v=>{let [h,i]=v.split(',');closeSheet();moveTo(gates[h][i].p,2.6)},
  lkQuick:v=>{el('lkQ').value=v;el('lkQ').oninput();el('lkQ').blur()},
  lkScatter:v=>{el('lkQ').blur();showMatches(scatterResults(Number(v)))},
  lkTopics:v=>modal(title(+v)+' 馆 · 专区','<div class="lkResults">'+zonesByHall[+v].map(z=>row('lkZoneList',z.id,z.name,z.streets.length+' 条街道')).join('')+'</div>'),
  lkDay:dayMenu,lkSwitch:d=>d===linkedDay?closeSheet():host.updateDay(d),
  lkZone:v=>{let [i,n]=v.split(',').map(Number);jumpIP(i,n)},lkZoneList:zoneList,
  lkStart:id=>{closeSheet();host.setOrigin(id,position(id));home()},
  lkAdd:id=>{const p=by.get(id);host.add(displayName(p),p.cp?p.name:'')},
  lkBack:()=>{if(escapeLine){escapeLine=null;clearPin()}else if(chosen){resetIP();paint()}else if(sel)detail(sel)},
  linkedCredits:()=>modal('关于联图','<p>逛本地图 · 铁狼　｜　联图 · cn：pigeonry</p><p>根据 <a href="https://www.allcpp.cn/w/6040883.do" rel="noopener noreferrer" target="_blank">CP33 终宣场地图</a> 重绘。街区、摊位和通行路线均为示意，现场开放情况以工作人员指引为准。</p><h3>联图部分的原许可</h3>'+credits())
 })
 el('lkDay').innerHTML='12.'+linkedDay+ic('ChevronDown')
 document.querySelector('.lkBottom').append(el('mapkey'))
 document.querySelector('.lkTop').append(el('transport'))
 document.querySelector('.lkRight').prepend(el('openMap'))
 const resize=()=>scene(false)
 new ResizeObserver(resize).observe(cvs)
 surface.addEventListener('keydown',e=>{if(['+','=','-','0'].includes(e.key)){e.preventDefault();if(e.key==='0')home();else scale(e.key==='-'?1/1.6:1.6)}})
 function print(only){
   const old={vw,vh,dpr,zoom,X,Y,level,hits,reserved,escapeLine,zoneOn}
   try{
     printing=true
     vw=1644;vh=1618;dpr=1;zoom=1;X=Y=0;level=0;hits=[];reserved=[];escapeLine=null;zoneOn=false
     surface.width=vw;surface.height=vh
     ctx.setTransform(1,0,0,1,0,0);ctx.lineCap='round';ctx.lineJoin='round';ctx.textAlign='center';ctx.textBaseline='middle'
     const allHalls=axes.map((_,h)=>h)
     navCaptions=[];baseMap();drawHalls(allHalls)
     if(!only){
       const path=linkedRoute(links,startID(),peak)
       drawLines(path,true)
       if(path.traces[0])label(path.traces[0].points[0],by.has(path.start)?'当前':'起点',25,'white',mint,true)
     }
     mapLabels(allHalls)
     return surface.toDataURL('image/png')
   }finally{
     printing=false
     ;({vw,vh,dpr,zoom,X,Y,level,hits,reserved,escapeLine,zoneOn}=old)
     surface.width=Math.round(vw*dpr);surface.height=Math.round(vh*dpr)
     draw()
   }
 }
 return {community,position,idAtPoint,update,reorder,focusBooth,home,resize,clearPin,showLeg,magnify:scale,print,origin,
   snapshot:()=>({around:around.snapshot(),markers:navPins.map(({x,y,n,id,more})=>({x,y,n,id,more:more.map(a=>a.n)})),level,hall:active,sel,links,zoom,chosen:chosen?.name,exit:escapeLine?.d.dir,route:drawRoute?getRoute().order.map(displayName):[],start:startID(),points:arr.length,segments:drawRoute?getRoute().traces.length:0})}
})(linkedHost)
