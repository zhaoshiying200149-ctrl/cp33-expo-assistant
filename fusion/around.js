// Temporary surroundings layer. All positions are in the linked map's north-up
// coordinates, never CSS pixels. These POIs are not indoor routing nodes.
function createAround(){
 const panel=el('lkAroundPanel'),toggle=el('lkAround'),box=el('lkAroundMap')
 const key=el('lkAroundKey'),list=el('lkAroundList'),detail=el('lkAroundDetail'),filters=el('lkAroundFilters')
 const tabs={all:'全部',ride:'上下车',rail:'地铁',park:'停车',entry:'入口',gate:'门号'}
 const colors={ride:'#106c65',taxi:'#5743ae',drop:'#bc482f',entry:'#a13772',park:'#985600',rail:'#227836',gate:'#075b98'}
 const marks=[],numbered=[]
 const add=(id,type,x,y,short,name,desc,symbol,shade=type)=>{
   marks.push({id,type,pt:[x,y],short,name,desc,symbol,color:colors[shade]})
 }
 // A point can serve several purposes. Keep just one marker and index it
 // in each relevant tab, so a shuttle stop never covers its parking area.
 add('p2','ride',-340,485,'P2 接驳','国展 P2 停车场 · 接驳车上车点','会场西侧，沿天桥前往 P2。接驳服务参考时间 15:00–19:00。','BusFront')
 add('north','ride',848,-229,'北广场接驳','北广场停车场 · 接驳车上车点','从 3 馆与北登录厅之间前往北广场。接驳服务参考时间 16:00–19:00。','BusFront')
 add('p15','ride',852,-614,'P15 打车','国展 P15 地面停车场 · 网约车上车点','从北广场停车场步行前往。位置参考离场图，在崧泽大道北侧。','CarFront','taxi')
 add('hongqiao','ride',2030,809,'虹桥打车','虹桥枢纽商圈 · 网约车上车点','从 1.1 馆和 8.1 馆之间向东过天桥，步行约 800 米。可定位丽宝广场，标记仅指方向。','CarFront','taxi')
 add('drop5','ride',-77,1056,'普票下车','5 号点 · 常服普票下车点','诸光路一侧，向南绕行至南广场，前往 7.1 馆。','CarFront','drop')
 add('drop20','ride',1444,2113,'普票下车','20 号点 · 常服普票下车点','会场东南侧，按现场分流指示前往 7.1 馆。','CarFront','drop')
 add('metro2','rail',134,762,'2号线 5/6口','2 号线 · 国家会展中心站 5、6 号口','西侧主出站口。常服普票往南广场，特殊着装普票经分流点前往东登录厅，VIP 往北广场。','TrainFront')
 add('metro17','rail',-210,-524,'17号线 15口','17 号线 · 国家会展中心站 15 号口','西北侧地下通道，沿北侧通道前往北广场。地铁出口编号与场馆外围门号不同。','TrainFront')
 add('metro89','rail',-299,871,'2号线 8/9口','2 号线 · 国家会展中心站 8、9 号口','在诸光路西侧、天桥附近。入场请留意 5、6 号口的现场指引。','TrainFront')
 add('bridge','rail',-164,809,'天桥','西侧天桥','连接会场西侧与国展 P2 停车场方向，附近有地铁 2 号线出入口。','Footprints')
 add('vip','entry',1386,265,'VIP','VIP 入口','经北广场，走 1.1 馆与 2.1 馆之间的通道，含特殊着装 VIP。','Ticket')
 add('cos','entry',1421,809,'COS','东登录厅 · COS 普票入口','特殊着装普票在东南侧分流，沿 8.1 馆东侧前往东登录厅。','Ticket')
 add('vendorCoser','entry',1421,875,'摊主COSER','摊主COSER入口 · 东登录厅','特殊装扮摊主由东登录厅入场，建议打车至14号门。摊主与游客COSER分队。','Ticket')
 add('ordinary','entry',1032,1224,'普票','7.1 馆 · 常服普票入口','经南广场前往 7.1 馆，安检验票后进入缓冲区。','Ticket')
 add('vendor','entry',822,232,'摊主','摊主 · 北登录厅 NH','位于 3 馆与 2.1 馆之间的北登录厅。','Ticket')
 add('exhibitor','entry',268,252,'展商','展商入口','位于 3 馆与 4.1 馆之间的通道。','Ticket')
 add('invite','entry',1156,41,'邀请函','邀请函 / 专业观众入口','按图示前往 2.1 馆卸货区，位于北广场东侧。','Ticket')
 add('southpark','park',1540,1824,'室外停车场','东南室外停车场','涞港路、盈港东路一侧。图上的黄色 P 为停车区域示意，车位和车辆入口以现场为准。','SquareParking')
 add('hotel','place',134,1489,'洲际酒店','洲际酒店','会场西南侧，靠近 4 号点与 3 号点之间的路段。','Building2','gate')
 const parking=[[994,1863],[1402,1765],[1394,1957],[1660,1684],[1656,1885]]
 const byId=new Map(marks.map(p=>[p.id,p]))
 const gatesAt=[[816,1839],[456,1719],[196,1662],[-66,1381],[-77,1056],[-63,809],[-88,565],[-88,243],[-88,-51],[691,-437],
   [1446,-139],[1644,-9],[1730,231],[1730,556],[1730,809],[1730,1074],[1730,1389],[1730,1594],[1750,1821],[1444,2113]]
 const landmarks=['南广场以南，靠近盈港东路。','6.1 馆南侧，靠近南广场。','洲际酒店东南侧。','诸光路西南段，靠近洲际酒店。','常服普票下车点。沿南侧通道前往 7.1 馆。','西侧天桥，通往地铁 2 号线和国展 P2 停车场。','诸光路西侧，天桥以北。','诸光路西北段，靠近展商入口。','诸光路北段，靠近西北角。','北广场停车场西北侧，靠近 17 号线来向。','北广场停车场东侧。','东北角，VIP 入口通道附近。','涞港路东北段，靠近 VIP 入口通道。','涞港路东侧，东登录厅以北。','东登录厅外，通往虹桥枢纽方向。','涞港路东侧，东登录厅以南。','8.1 馆东南侧。','涞港路东南段，靠近室外停车场。','室外停车场东侧。','常服普票下车点，位于室外停车场以南。']
 gatesAt.forEach((pt,i)=>{
   const n=i+1,guess=n===12||n===15
   const g={id:'g'+n,type:'gate',n,pt,guess,short:n+(guess?'*':''),name:'外围 '+n+' 号点'+(guess?' · 推定':''),
     desc:landmarks[i]+(guess?' 参考图此处仅标「×」，编号按相邻顺序推定，未确认通行状态。':''),
     color:colors.gate}
   numbered.push(g);byId.set(g.id,g)
 })
 const isParking=p=>['p2','p15','north','southpark'].includes(p.id)
 const inTab=p=>mode==='all'||p.type===mode||mode==='park'&&isParking(p)
 const textOf=p=>mode==='park'&&isParking(p)?({north:'北广场停车场',p2:'P2 停车场',p15:'P15 停车场'})[p.id]||p.short:p.short
 let mode='all',saved=null,selected=null,targets=[]
 const fitScale=()=>Math.min((vw-34)/2480,(vh-55)/2860)
 const midpoint=[822,750]
 function bound(){
   zoom=clamp(zoom,minZoom,Math.max(1.75,4*minZoom))
   X=clamp(X,vw*.5-2230*zoom,vw*.5+585*zoom)
   Y=clamp(Y,vh*.5-2270*zoom,vh*.5+780*zoom)
 }
 function reset(){
   selected=null;detail.hidden=true
   moveTo(midpoint,minZoom,false);paint()
 }
 function showList(on){
   key.setAttribute('aria-expanded',String(on))
   list.hidden=!on
   if(on){el('lkAroundRows').scrollTop=0;el('lkAroundHide').focus({preventScroll:true})}
 }
 function focus(p){
   showList(false);selected=p
   detail.innerHTML='<div class="arDetailBody"><strong>'+esc(p.name)+'</strong><p>'+esc(p.desc)+'</p></div><button type="button" aria-label="收起详情">'+ic('X')+'</button>'
   detail.hidden=false
   detail.lastElementChild.onclick=()=>{selected=null;detail.hidden=true;paint()}
   moveTo([p.pt[0],p.pt[1]+Math.min(50,vh*.12)/Math.max(minZoom*2.45,.48)],Math.max(minZoom*2.45,.48))
 }
 function setMode(m){
   mode=m
   for(const button of filters.children)button.setAttribute('aria-pressed',String(button.dataset.layer===mode))
   el('lkAroundHint').textContent=({all:'蓝色为外围编号 · 点标记看详情',gate:'外围 1–20 号点 · 点击查看位置',rail:'地铁 2、17 号线与天桥',park:'停车场 · 黄色 P 为室外停车区',ride:'接驳上车 · 网约车上车 · 普票下车',entry:'按票种查看入口位置'})[mode]
   reset()
 }
 function clearTouch(){
   cancelAnimationFrame(tween);tween=0;clearTimeout(timer);ptr.clear();down=prevTap=null
 }
 function open(){
   if(saved||!vw)return
   clearTouch()
   saved={zoom,mid:center(),fit:zoom<=minZoom*1.001,label:surface.getAttribute('aria-label')}
   surface.setAttribute('aria-label','会场周边图，拖动或双指缩放，点位清单可查找全部标识')
   toggle.setAttribute('aria-pressed','true')
   box.prepend(cvs);panel.showModal()
   scene(false);setMode('all')
   if(typeof rememberSheet==='function')rememberSheet('around',close)
 }
 function close(){
   if(!saved)return
   clearTouch()
   const old=saved;saved=null
   showList(false);detail.hidden=true;selected=null
   el('linkedView').prepend(cvs);surface.setAttribute('aria-label',old.label)
   toggle.setAttribute('aria-pressed','false')
   if(panel.open)panel.close()
   scene(false);moveTo(old.mid,old.fit?minZoom:old.zoom,false)
   if(typeof forgetSheet==='function')forgetSheet('around')
   toggle.focus({preventScroll:true})
 }
 document.body.append(panel)
 toggle.onclick=()=>saved?close():open()
 el('lkAroundClose').onclick=close
 panel.oncancel=e=>{e.preventDefault();if(!list.hidden)showList(false);else close()}
 panel.onclose=()=>{if(!panel.open)close()}
 panel.addEventListener('keydown',e=>{
   if(e.key==='Escape'){e.stopPropagation();e.preventDefault();if(!list.hidden)showList(false);else close();return}
   if(['+','=','-','0'].includes(e.key)){e.stopPropagation();e.preventDefault();if(e.key==='0')reset();else scale(e.key==='-'?1/1.6:1.6)}
 },true)
 el('lkAroundMore').onclick=()=>scale(1.6)
 el('lkAroundLess').onclick=()=>scale(1/1.6)
 el('lkAroundReset').onclick=reset
 key.onclick=()=>showList(list.hidden)
 el('lkAroundHide').onclick=()=>{showList(false);key.focus({preventScroll:true})}
 filters.innerHTML=Object.keys(tabs).map(k=>'<button type="button" data-layer="'+k+'">'+tabs[k]+'</button>').join('')
 filters.onclick=e=>{const b=e.target.closest('[data-layer]');if(b){showList(false);setMode(b.dataset.layer)}}
 el('lkAroundRows').innerHTML='<h3>外围门号</h3><div class="arNumbers">'+numbered.map(p=>'<button type="button" aria-label="'+p.name+'" data-around-id="'+p.id+'">'+p.short+'</button>').join('')+'</div>'+
   '<p>带 * 的点在参考图中标为 ×，编号根据相邻位置推定。</p>'+
   ['ride','rail','park','entry','place'].map(group=>'<h3>'+(tabs[group]||'地标')+'</h3>'+marks.filter(p=>p.type===group).map(p=>
     '<button type="button" class="arItem" data-around-id="'+p.id+'"><span style="color:'+p.color+'">'+ic(p.symbol)+'</span>'+p.name+ic('ChevronRight')+'</button>').join('')).join('')
 el('lkAroundRows').onclick=e=>{
   const b=e.target.closest('[data-around-id]');if(!b)return
   const p=byId.get(b.dataset.aroundId);if(!inTab(p))setMode('all');focus(p)
 }

 // Draw labels in CSS pixels after projecting the map. Leaders retain the
 // exact point even when the label has to move away from a gate or a hall.
 function draw(){
   level=0;targets=[]
   baseMap()
   const z=zoom,compact=z<.185,all=mode==='all'
   const scenic=mode==='park'||all
   const limit=Math.max(1.75,4*minZoom)
   el('lkAroundLess').disabled=z<=minZoom+.0001
   el('lkAroundMore').disabled=z>=limit-.0001
   const road=points=>{
     const path=points.map(screen)
     line(path,'#c7dadd',Math.max(6,42*z));line(path,'#fff',Math.max(4,36*z))
     line(path,'#c9dbde',Math.max(.85,z),[Math.max(3,12*z),Math.max(3,10*z)])
   }
   road([[-88,809],[-88,-548],[701,-437],[1446,-139],[1644,-9],[1730,231],[1730,1853],[1444,2113],[816,1839],[456,1719],[196,1662],[-88,1381],[-88,809]])
   road([[-88,-94],[1730,-94]])
   road([[691,-437],[660,-94]])
   road([[-465,809],[219,809]])
   road([[1440,809],[2180,809]])
   road([[817,1660],[817,1839]])
   const lot=(x,y,w,h)=>{
     const [u,v]=screen([x,y])
     round(u,v,w*z,h*z,Math.max(4,33*z),'#f7efda','#e4d9bd')
     if(z>.09)for(let i=34;i<w-20;i+=45){
       line([screen([x+i,y+12]),screen([x+i,y+40])],'#d6be89',1.1)
       line([screen([x+i,y+h-12]),screen([x+i,y+h-40])],'#d6be89',1.1)
     }
   }
   lot(715,-340,397,190);lot(-465,178,255,535);lot(770,-713,390,162)
   poly([[898,1809],[1088,1731],[1690,1620],[1694,1890],[1432,2055]].map(screen),'#f6ecd6','#e1d6b9',1)
   if(scenic)for(const pt of parking){
     const [x,y]=screen(pt),s=clamp(z*32,6,12)
     circle([x,y],s,'#ffcf49','#fff',1.4);txt(x,y,'P',s*1.4,'#674306',850)
     targets.push({x,y,w:s*2,h:s*2,p:byId.get('southpark')})
   }
   const visible=shapes.map((_,h)=>h)
   drawHalls(visible)
   // Preserve the itinerary as context, with a quieter line when zoomed out.
   const rr=drawRoute&&!escapeLine?getRoute():null
   if(rr?.order.length){
     ctx.save();ctx.globalAlpha=compact?.67:.89;drawLines(rr);ctx.restore()
   }
   const reserve=(x,y,w,h)=>space(x,y,w,h,true)
   const free=(x,y,w,h)=>x-w/2>3&&x+w/2<vw-3&&y-h/2>5&&y+h/2<vh-4&&
     !reserved.some(([a,b,c,d])=>x+w/2>a&&x-w/2<c&&y+h/2>b&&y-h/2<d)
   const zoomLeft=matchMedia('(max-width:800px) and (orientation:portrait)').matches
   reserve(vw-24,35,44,64);reserve(zoomLeft?72:vw-72,vh-30,142,59)
   for(const [i,pt] of middles.entries()){
     const [x,y]=screen(pt)
     if(!within([x,y],48))continue
     const s=clamp(z*51,compact?11.5:13.5,23),sub=!compact&&z>.24?clamp(z*30,10,13.5):0
     const w=Math.max(s*1.5,sub*3)+6,h=s+sub+5,c=i===7?'#476384':strokeColor(i)
     round(x-w/2,y-h/2,w,h,5,'#fffffff7')
     txt(x,y-sub/2,title(i),s,c,850)
     if(sub)txt(x,y+s*.51,i===7?'缓冲区':kind(i),sub,c,720)
     reserve(x,y,w+1,h+2)
   }
   const [mx,my]=screen(plaza)
   if(within([mx,my],50)){
     txt(mx,my,compact?'广场':'中央广场',compact?10.5:13,'#426581',750,'white')
     reserve(mx,my,compact?24:55,16)
   }
   if(rr?.order.length)rr.order.forEach((b,i)=>{
     const [x,y]=screen(b.pt)
     if(!within([x,y]))return
     if(z>.29&&free(x,y,16,16)){
       circle([x,y],9,navRose,'#fff',1.7);txt(x,y,String(i+1),10,'white',800);reserve(x,y,18,18)
     }else if(free(x,y,5,5))circle([x,y],3.7,navRose,'#fff',1.4)
   })
   const isSelected=p=>p===selected
   const gateR=compact?clamp(zoom*94,7.5,10.4):clamp(zoom*40,12,16)
   const showNumbers=all||mode==='gate'
   const circles=[]
   for(const p of numbered){
     const [x,y]=screen(p.pt)
     if(!within([x,y],24))continue
     const nearDrop=mode==='ride'&&(p.n===5||p.n===20)
     if(!showNumbers&&!nearDrop)continue
     const r=gateR+(isSelected(p)?2:0)
     circles.push({x,y,r,p})
     reserve(x,y,2*r+4,2*r+4);targets.push({x,y,w:2*r,h:2*r,p})
   }
   const pins=marks.filter(inTab)
   if(selected&&selected.type!=='gate')pins.unshift(...pins.splice(pins.indexOf(selected),1))
   const labels=[]
   for(const p of pins){
     const [sx,sy]=screen(p.pt)
     if(!within([sx,sy],3))continue
     const sel=isSelected(p),r=sel?13:compact?9:11
     const drop=p.id.startsWith('drop')
     const size=sel?13:compact?11:12.5
     const short=compact&&all?({metro2:'2号线',southpark:'室外停车',invite:'邀请函',vendor:'摊主'})[p.id]||textOf(p):textOf(p)
     const t=sel&&p.id==='invite'?'邀请函 / 专业观众':short
     // In a narrow gutter use a vertical tag instead of displacing a label
     // across the hall. The red drop-off tags remain separate from the gates.
     if(compact&&vw<510&&!sel&&all){
       const side=({p2:'P2',hongqiao:'虹桥',drop5:'下车'})[p.id]
       if(side){
         const left=p.id!=='hongqiao',x=left?Math.max(20,Math.min(sx,screen([-88,0])[0]-33)):Math.min(vw-20,Math.max(sx,screen([1730,0])[0]+33))
         const y=sy,w=32,h=p.id==='p2'?52:40
         if(free(x,y,w+1,h+1)){
           labels.push({x,y,w,h,r,size,p,t:side,vertical:true})
           reserve(x,y,w+2,h+2);targets.push({x,y,w,h,p});continue
         }
       }
     }
     font(size,750)
     const w=Math.ceil(ctx.measureText(t).width)+2*r+11,h=r*2+4
     const tx=p.id==='hongqiao'||p.id==='drop20'||p.id==='southpark'?-1:1
     let spot
     const put=(dx,dy)=>{
       if(spot)return
       const x=clamp(sx+dx,5+w/2,vw-5-w/2),y=sy+dy
       if(!free(x,y,w+2,h+2))return
       if(!sel&&circles.some(g=>{
         if(drop&&dist([sx,sy],[g.x,g.y])<1)return false
         const dx=x-sx,dy=y-sy,f=clamp(((g.x-sx)*dx+(g.y-sy)*dy)/(dx*dx+dy*dy||1),0,1)
         return Math.hypot(sx+f*dx-g.x,sy+f*dy-g.y)<g.r+1
       }))return
       spot={x,y,w,h}
     }
     const spaceY=r+gateR+7
     if(drop){
       put((p.id==='drop5'?-1:1)*(w/2+gateR+5),0)
       put(0,p.id==='drop20'?spaceY:-spaceY);put(0,spaceY)
     }else if(p.id==='p2'&&compact)put(-12,0)
     else if(p.id==='p15')put(w*.45,-9)
     else if(p.id==='hongqiao')put(0,-29)
     else if(p.id==='metro2')put(w*.28,compact?6:0)
     else if(p.id==='cos'&&compact)put(-w*.24,0)
     else put(0,0)
     for(const d of (compact&&all&&!sel&&!drop?[0,1,-1]:[0,1,-1,2,-2])){
       for(const a of [.33*tx,-.33*tx,.55*tx,-.55*tx,0])put(a*w,d*(h+4))
     }
     if(!spot){
       if(!free(sx,sy,h,h)){
         if(sel){
           const x=clamp(sx,5+w/2,vw-5-w/2)
           spot={x,y:sy-h-6,w,h}
         }else continue
       }
       if(!spot)spot={x:sx,y:sy,w:h,h}
     }
     const {x,y}=spot
     reserve(x,y,spot.w+1,h+2)
     targets.push({...spot,p})
     labels.push({...spot,r,size,p,t:spot.w===h?'':t,sel})
     const d=Math.hypot(Math.max(0,Math.abs(x-sx)-spot.w/2),Math.max(0,Math.abs(y-sy)-h/2))
     if(d>3){
       line([[sx,sy],[x,y]],'#fff',3.3);line([[sx,sy],[x,y]],p.color,1.4)
       if(!drop)circle([sx,sy],3.4,p.color,'white',1.1)
     }
   }
   for(const {x,y,r,p} of circles){
     if(p.n===9||p.n===20)circle([x,y],r+3,'white','#bd414b',1.6)
     if(isSelected(p))circle([x,y],r+6,'#0f71b128','#1471a3',1.8)
     circle([x,y],r,p.guess?'#506d82':colors.gate,'white',1.8)
     txt(x,y,p.short,r*(p.guess?.91:1.07),'white',800)
   }
   for(const {x,y,w,h,r,size,p,t,sel,vertical} of labels){
     const l=x-w/2,a=l+2+r,c=p.color
     if(vertical){
       round(l,y-h/2,w,h,10,'#fff',c+'77')
       const iy=y-h/2+12
       circle([x,iy],r,c);pinIcon(p,x,iy,r,'white')
       txt(x,iy+17,t,11,c,750)
       if(p.id==='p2')txt(x,iy+30,'接驳',11,c,750)
       continue
     }
     if(sel)round(l-4,y-h/2-4,w+8,h+8,r+7,c+'33',c)
     round(l,y-h/2+1.8,w,h,r+3,'#13435b22')
     round(l,y-h/2,w,h,r+3,sel?c:'white',sel?'#fff':c+'55')
     circle([a,y],r,sel?'#fff':c)
     pinIcon(p,a,y,r,sel?c:'white')
     if(t)txt(a+r+.5*(w-2*r-6),y,t,size,sel?'white':c,760)
   }
   if(z>.156||!all){
     for(const [a,b,t,turn] of [[-187,220,'诸光路',1],[1845,341,'涞港路',1],[993,-94,'崧 泽 大 道'],[759,1697,'盈 港 东 路'],[822,1370,'南登录厅'],[822,355,'北登录厅'],[830,23,'北广场'],[822,1530,'南广场']]){
       const [x,y]=screen([a,b]),s=clamp(z*31,11,14),w=t.length*s
       if(!free(x,y,turn?16:w,turn?w:16))continue
       ctx.save();ctx.translate(x,y);if(turn)ctx.rotate(Math.PI/2)
       txt(0,0,t,s,'#527487',650,'white');ctx.restore()
       reserve(x,y,turn?16:w,turn?w:16)
     }
   }
 }
 function pinIcon(p,x,y,r,c){
   // Line icons drawn at device resolution. They stay sharp while zooming.
   ctx.save();ctx.translate(x,y);ctx.scale(r/10,r/10)
   const path=points=>line(points,c,1.65)
   if(p.symbol==='SquareParking'||mode==='park'){
     txt(0,.2,'P',13,c,850)
   }else if(p.type==='entry'){
     ctx.rotate(({exhibitor:1,vip:3,ordinary:-3,vendor:2,invite:3,cos:4,vendorCoser:4}[p.id]||0)*Math.PI/4)
     path([[-5.8,0],[5,0]]);path([[.5,-4.6],[5,0],[.5,4.6]])
   }else if(p.symbol==='CarFront'){
     path([[-5.4,3],[-5.4,-.5],[-3.7,-4],[3.7,-4],[5.4,-.5],[5.4,3],[-5.4,3]])
     path([[-5,0],[5,0]]);path([[-4,3],[-4,4.5]]);path([[4,3],[4,4.5]])
   }else if(p.symbol==='Footprints'||p.type==='place'){
     txt(0,0,p.type==='place'?'H':'桥',11,c,850)
   }else{
     path([[-4.6,-5],[4.6,-5],[4.6,3.5],[-4.6,3.5],[-4.6,-5]])
     path([[-4.6,0],[4.6,0]])
     for(const i of [-1,1]){circle([i*2.8,1.8],.72,c);path([[i*3,3.5],[i*(p.type==='ride'?3:4.5),5.3]])}
   }
   ctx.restore()
 }
 function tap([x,y]){
   const point=targets.map(t=>({t,d:Math.hypot(Math.max(0,Math.abs(x-t.x)-t.w/2),Math.max(0,Math.abs(y-t.y)-t.h/2))}))
     .sort((a,b)=>a.d-b.d)[0]
   if(point&&point.d<10)focus(point.t.p)
   else if(selected){selected=null;detail.hidden=true;paint()}
   else moveTo(worldAt([x,y]),Math.min(1.75,zoom*1.8))
 }
 const snapshot=()=>saved?targets.map(({p,x,y,w,h})=>({id:p.id,x,y,w,h})):[]
 return {get open(){return !!saved},fitScale,bound,draw,tap,reset,snapshot}
}
