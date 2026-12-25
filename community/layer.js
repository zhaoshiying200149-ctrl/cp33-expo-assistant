'use strict'
// Compare the whole map at each level, never just the badges in the viewport.
// h = halls, z = all streets (including subthemes), b = booths. The single
// announcement board has no peers, so it has its own independent scale.
function applyBoardHeat(totals){
  const peak={h:30,z:30,b:30,a:300}
  for(const [key,item] of totals)peak[key[0]]=Math.max(peak[key[0]],item.messages)
  for(const [key,item] of totals){
    const ratio=item.messages/peak[key[0]]
    // A faint linear base for quiet boards, stronger contrast near the peak.
    item.intensity=ratio*(.3+.7*ratio)
  }
}
function createBoardLayer(map) {
  const {host,arr,zoneIndex,axes,middles,uv,plaza,ctx,screen,paint,jumpIP,title,displayName,go,focusBooth,view,resolve}=map
  const {el,esc,ic}=host
  const places=new Map(), halls=[],zones=[],streets=[]
  function add(key,name,parent,point,locate) {
    const place={key,name,parent,point,locate,children:[],booth:key.startsWith('b')}
    places.set(key,place)
    if(parent)places.get(parent).children.push(key)
    return place
  }
  const world=add('all','全场留言板',null,[plaza[0],plaza[1]+103],()=>go(-1))
  axes.forEach((_,h)=>{
    const point=h===7?middles[h]:uv(h,338,h%2?106:60)
    halls.push(add('h'+h,title(h)+' 馆',null,point,()=>go(h)))
  })
  const laneIds=new Map()
  for(const z of zoneIndex){
    const key='z'+z.id
    const zone=add(key,z.name,'h'+z.h,z.tags[0]||z.box.mid,()=>jumpIP(z.id))
    zone.zone=z
    zones.push(zone)
    for(const lane of z.streets){
      let street=zone
      if(lane.name!==z.name){
        street=add(streetBoardKey(z.id,lane.n,lane.name),lane.name,'h'+z.h,lane.box.mid,()=>jumpIP(z.id,lane.n))
        street.zone=z
      }
      laneIds.set(lane,street.key)
      streets.push({place:street,lane})
    }
  }
  for(const p of arr)add('b'+p.id,displayName(p),laneIds.get(p.lane)||'h'+p.h,p.pt,()=>{host.expose();focusBooth(displayName(p))})

  let enabled=false, totals=new Map(), activeBooths=[], readAt=0
  const empty={messages:0,threads:0,people:0,intensity:0}
  const stats=key=>totals.get(key)||empty
  const ui=createBoardUI({host,places,stats,refresh:published})
  const tools=el('linkedView').querySelector('.lkTop')
  const toggle=document.createElement('button')
  toggle.id='cbToggle'
  toggle.type='button'
  toggle.setAttribute('aria-pressed','false')
  toggle.setAttribute('aria-label','打开留言地图')
  toggle.innerHTML='<span class="cbChatIcon"></span><span><span class="cbVerb">打开</span>留言地图</span>'
  tools.append(toggle)
  tools.classList.add('cbToolbar')
  el('transport').setAttribute('aria-label','进出场指南')
  el('transport').title='进出场指南'
  const layer=document.createElement('div')
  layer.className='cbLayer'
  el('linkedView').append(layer)
  toggle.onclick=()=>{
    enabled=!enabled
    toggle.setAttribute('aria-pressed',String(enabled))
    toggle.querySelector('.cbVerb').textContent=enabled?'关闭':'打开'
    toggle.setAttribute('aria-label',enabled?'关闭留言地图':'打开留言地图')
    if(!enabled){layer.replaceChildren();nodes.clear()}
    sync(true)
    paint()
  }
  // Keep exactly one public summary, bounded by the map's known places.
  let timer, expiry, pending, watching=false, afterPost=0
  const maxAge=60000
  const fresh=()=>readAt && Date.now()-readAt<maxAge
  const people=key=>fresh()?stats(key).people+' 人在聊':'查看讨论'
  function summary(key){
    if(navigator.onLine===false)return '当前离线'
    if(fresh())return ui.previewText(stats(key))
    return pending?'正在加载讨论统计…':'讨论统计暂不可用'
  }
  function updateCounts(){
    for(const node of document.querySelectorAll('[data-cb-count]'))node.textContent=people(node.dataset.cbCount)
    // Update the current results only. Don't replace the query, focus or scroll position.
    for(const node of document.querySelectorAll('#lkMatches [data-cb-summary]'))node.textContent=summary(node.dataset.cbSummary)+' · 查看与定位'
  }
  function invalidate(){
    clearTimeout(expiry)
    readAt=0
    totals.clear()
    activeBooths=[]
    updateCounts()
    if(enabled)paint()
  }
  const needsStats=()=>!document.hidden && (enabled || !!document.querySelector(
    '#dlg[open] [data-cb-count],#bubble:not([hidden]) [data-cb-count],#dlg[open] .cbRelated,#dlg[open] .cbBoardTools'))
  function schedule(){
    clearTimeout(timer)
    if(!watching||pending||navigator.onLine===false)return
    // Spread background reads across visitors. Keep the fast read after posting.
    const delay=afterPost?Math.max(0,afterPost-Date.now()):27000+Math.random()*6000
    timer=setTimeout(()=>refresh(),delay)
  }
  function published(){
    // The server shares an aggregate for up to two seconds. Coalesce rapid replies.
    afterPost=Date.now()+2100
    schedule()
  }
  function sync(force=false){
    const visible=needsStats()
    if(watching===visible&&!force)return
    watching=visible
    clearTimeout(timer)
    if(!visible)return
    if(readAt&&!fresh())invalidate()
    refresh(force)
  }
  async function refresh(warn=false){
    if(pending||!needsStats())return
    if(navigator.onLine===false){
      if(warn&&enabled)host.toast('当前离线，联网后可查看留言')
      return
    }
    if(afterPost<=Date.now())afterPost=0
    let reading=true, failed=false, request
    try {
      pending=request=ui.request('stats')
      if(!fresh())updateCounts()
      const rows=await request
      if(request!==pending)return
      reading=false
      if(!Array.isArray(rows))throw Error('无效的留言统计')
      totals=new Map()
      activeBooths=[]
      for(const row of rows){
        if(typeof row.board!=='string'||![row.messages,row.threads,row.people].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('无效的留言统计')
        let item=places.get(row.board)
        if(item?.booth)activeBooths.push(item)
        while(item){
          const prev=stats(item.key)
          totals.set(item.key,{messages:prev.messages+row.messages,threads:prev.threads+row.threads,people:row.people})
          item=places.get(item.parent)
        }
      }
      applyBoardHeat(totals)
      readAt=Date.now()
      clearTimeout(expiry)
      expiry=setTimeout(invalidate,maxAge)
      updateCounts()
      if(enabled)paint()
    }catch(err){
      if(request!==pending)return
      failed=true
      if(warn&&enabled)host.toast(!reading?'留言标记加载失败，请刷新地图':!navigator.onLine?'当前离线，联网后可查看留言':err.status?'留言服务暂时不可用（'+err.status+'），请稍后重试':'留言连接失败，请检查网络后重试')
    }finally{
      if(request===pending){
        pending=null
        if(failed)invalidate()
        schedule()
      }
    }
  }
  window.addEventListener('offline',()=>{
    // A late response from the old connection must not replace the new snapshot.
    pending=null
    clearTimeout(timer)
    invalidate()
  })
  window.addEventListener('online',()=>sync(true))
  const observer=new MutationObserver(()=>sync())
  observer.observe(el('dlg'),{attributes:true,attributeFilter:['open']})
  observer.observe(el('inner'),{childList:true})
  observer.observe(el('bubble'),{attributes:true,attributeFilter:['hidden'],childList:true})
  document.addEventListener('visibilitychange',()=>sync())
  function entry(id){
    if(!id)return ''
    const key='b'+id
    return host.button('cbBoard','<span class="cbChatIcon"></span>摊位留言<span data-cb-count="'+esc(key)+'">'+people(key)+'</span>'+ic('ChevronRight'),'cbEntry','',key)
  }
  function searchRows(z,match){
    const keys=new Set(match.map(g=>laneIds.get(g)))
    keys.add('z'+z.id)
    return [...keys].map(key=>{
      const place=places.get(key)
      const prefix=title(z.h)+' 馆 · '+(place.name===z.name?'':z.name+' · ')
      return host.button('cbBoard','<span><b>'+esc(prefix+place.name)+'</b><small data-cb-summary="'+esc(key)+'">'+summary(key)+' · 查看与定位</small></span>'+ic('ChevronRight'),'lkRow','',key)
    }).join('')
  }
  host.bind({cbBoard:key=>ui.board(key,true),cbProfile:()=>ui.account(),cbAdmin:ui.admin})
  function heat(){
    if(!enabled)return
    const {vw,vh,zoom,level}=view()
    function glow(place,radius,point=place.point){
      const k=stats(place.key).intensity
      if(!k)return
      const [x,y]=screen(point)
      if(x < -radius||y < -radius||x>vw+radius||y>vh+radius)return
      const gradient=ctx.createRadialGradient(x,y,0,x,y,radius)
      gradient.addColorStop(0,'rgba(255,'+Math.round(113+112*k)+',65,'+(.95*k)+')')
      gradient.addColorStop(.45,'rgba(255,88,36,'+(.545*k)+')')
      gradient.addColorStop(1,'rgba(255,128,46,0)')
      ctx.fillStyle=gradient
      ctx.fillRect(x-radius,y-radius,radius*2,radius*2)
    }

    if(zoom<2.5)halls.forEach((place,h)=>glow(place,Math.min(105,32+zoom*78),middles[h]))
    if(level&&zoom<5)for(const place of zones)glow(place,40)
    if(zoom>=5)for(const {place,lane} of streets)if(place.key.includes('.'))glow(place,32,lane.box.mid)
    if(zoom>=2.5&&zoom<5)for(const booth of activeBooths)glow(booth,Math.min(52,10+zoom*1.5))
  }
  const nodes=new Map()
  // Choose aisle anchors once in map coordinates, even for offscreen streets.
  // Zoom controls visibility. Panning and changes in popularity never change an anchor.
  const zoneOrder=zones.slice().sort((a,b)=>b.zone.points.length-a.zone.points.length)
  let anchored=false
  function anchorLanes(){
    const bins=new Map(), placed=[]
    const cell=(x,y)=>x+','+y
    for(const {pt} of arr){
      const key=cell(Math.floor(pt[0]/32),Math.floor(pt[1]/32))
      if(!bins.has(key))bins.set(key,[])
      bins.get(key).push(pt)
    }
    function clear(x,y,z){
      for(let i=Math.floor((x-21)/32);i<=Math.floor((x+21)/32);i++){
        for(let j=Math.floor((y-8)/32);j<=Math.floor((y+8)/32);j++){
          const points=bins.get(cell(i,j))
          if(points?.some(([u,v])=>Math.abs(u-x)*z<101&&Math.abs(v-y)*z<35))return false
        }
      }
      return !placed.some(([u,v])=>Math.abs(u-x)*z<160&&Math.abs(v-y)*z<51)
    }
    for(const item of streets){
      const {points}=item.lane
      if(!points.length)continue
      outer:for(const z of [5,7,9,11]){
        for(const f of [.5,.25,.75,0,1]){
          const [u,v]=points[Math.floor((points.length-1)*f)].pt
          for(const [dx,dy] of [[0,-78],[0,78],[65,-83],[-65,83],[-65,-83],[65,83],[112,-58],[-112,58],[112,58],[-112,-58],[0,122],[0,-122]]){
            const x=u+dx/z,y=v+dy/z
            if(!clear(x,y,z))continue
            item.target=[u,v]
            item.anchor=[x,y]
            item.min=z
            placed.push(item.anchor)
            break outer
          }
        }
      }
    }
    anchored=true
  }
  let previousZoom=0
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
  function pointToLane(anchor,target,small){
    const [x,y]=screen(anchor),[tx,ty]=screen(target)
    const dx=tx-x,dy=ty-y,d=Math.hypot(dx,dy)
    if(!d)return
    const ux=dx/d,uy=dy/d
    const inset=Math.min((small?64:77)/Math.abs(ux),(small?22:25)/Math.abs(uy))
    const end=Math.min(d-13,inset+Math.min(84,(d-inset)*.78))
    if(end<=inset+4)return
    ctx.save()
    ctx.beginPath();ctx.moveTo(x+ux*inset,y+uy*inset);ctx.lineTo(x+ux*end,y+uy*end)
    ctx.lineWidth=3;ctx.strokeStyle='rgba(255,255,255,.85)';ctx.stroke()
    ctx.lineWidth=1.3;ctx.strokeStyle='rgba(14,115,106,.65)';ctx.stroke()
    ctx.beginPath();ctx.arc(x+ux*end,y+uy*end,2.7,0,Math.PI*2)
    ctx.fillStyle='#19877c';ctx.fill();ctx.strokeStyle='white';ctx.stroke()
    ctx.restore()
  }
  function labels(){
    if(!enabled){nodes.clear();previousZoom=0;return}
    const {zoom,minZoom,level,vw,vh,chosen,lanePick,active,hits}=view()
    const fromZoom=previousZoom
    previousZoom=zoom
    const used=new Set(),boxes=[]
    if(level)for(const hall of halls){
      const [x,y]=screen(hall.point)
      boxes.push([x-92,y-24,x+92,y+24])
    }
    const parent=layer.getBoundingClientRect()
    for(const item of [tools,el('lkBack'),el('maptools'),el('openMap'),document.querySelector('.lkBottom')]){
      if(!item||!item.offsetWidth)continue
      const r=item.getBoundingClientRect()
      boxes.push([r.left-parent.left,r.top-parent.top,r.right-parent.left,r.bottom-parent.top])
    }
    function badge(place,point,kind,offsets){
      const {key,name}=place
      if(used.has(key))return
      const [cx,cy]=screen(point)
      const count=stats(key)
      const booth=kind==='booth',small=vw<520||vh<440
      const compact=kind==='world'&&zoom<.36
      const w=kind==='world'?(compact?112:164):booth?22:small?128:154,h=kind==='world'?(compact?40:54):booth?22:small?40:46
      for(const [dx,dy] of offsets){
        const x=cx+dx-w/2,y=cy+dy-h/2
        if(kind==='street'){
          if(x+w < -24||x>vw+24||y+h < -24||y>vh+24)continue
          hits.push({x:x+w/2,y:y+h/2,w,h,click:()=>ui.board(key,true)})
        }else{
          if(x<4||x+w>vw-4||y<4||y+h>vh-4)continue
          if(!booth&&boxes.some(b=>x<b[2]+4&&x+w>b[0]-4&&y<b[3]+4&&y+h>b[1]-4))continue
        }
        if(!booth)boxes.push([x,y,x+w,y+h])
        used.add(key)
        let node=nodes.get(key)
        if(!node){
          node=document.createElement('button')
          node.type='button'
          node.dataset.place=key
          if(kind==='street'){
            // Reuse the map's pointer capture and tap threshold, including pinch zoom.
            const surface=el('linkedSurface')
            node.onpointerdown=e=>surface.onpointerdown(e)
            node.onwheel=e=>surface.onwheel(e)
            node.onclick=e=>{if(!e.detail)ui.board(key,true)}
          }else node.onclick=()=>ui.board(key)
          nodes.set(key,node)
          layer.append(node)
        }
        node.style.transform='translate('+x+'px,'+y+'px)'
        // During a drag only the transform changes. Avoid re-parsing the label or
        // repainting its backdrop while the text, count and dimensions are unchanged.
        const intensity=count.intensity.toFixed(4)
        const state=[w,h,count.messages,count.threads,intensity,!!fresh()].join('/')
        if(node.dataset.state===state)return
        node.dataset.state=state
        node.style.width=w+'px'
        node.style.height=h+'px'
        node.className='cbBadge '+kind+(compact?' compact':'')
        const t=name+(kind==='hall'?'留言板':'')
        const sub=fresh()?ui.previewText(count):'点击查看讨论'
        const markup=booth?'':'<b>'+esc(t)+'</b><small>'+sub+'</small>'
        if(node.innerHTML!==markup)node.innerHTML=markup
        node.setAttribute('aria-label',name+' · '+sub)
        if(booth)node.title=name+' · '+sub
        node.style.setProperty('--intensity',intensity)
        return
      }
    }
    const byHeat=(a,b)=>stats(b.key).messages-stats(a.key).messages
    // At fit-to-screen zoom there used to be no clickable board at all.
    if(!level||zoom<Math.max(.36,minZoom*1.35)){
      badge(world,world.point,'world',zoom<.36?[[0,14],[0,-54],[0,0]]:[[0,64],[0,-116],[0,0]])
    }else badge(world,world.point,'world',[[0,0]])
    if(level&&(zoom>=.64||active>=0)){
      const order=halls.slice().sort((a,b)=>Number(b.key==='h'+active)-Number(a.key==='h'+active)||byHeat(a,b))
      for(const hall of order){
        const h=Number(hall.key.slice(1))
        if(active>=0&&h!==active&&zoom<1.18)continue
        const dy=h%2?68:-68
        badge(hall,hall.point,'hall',[[0,dy],[0,-dy],[-50,dy],[50,dy]])
      }
    }
    if(zoom>=5){
      for(const booth of activeBooths)badge(booth,booth.point,'booth',[[0,0]])
      if(zoom<13.6){
        if(!anchored)anchorLanes()
        for(const {place,lane,anchor,min,target} of streets){
          if(!anchor||zoom<min||chosen&&place.zone!==chosen||lanePick&&lane!==lanePick)continue
          badge(place,anchor,'street',[[0,0]])
          if(!used.has(place.key))continue
          const node=nodes.get(place.key)
          pointToLane(anchor,target,vw<520||vh<440)
          // Animate only on crossing a zoom threshold. Panning must never replay it.
          if(fromZoom>0&&fromZoom<min&&!reducedMotion.matches&&place.zone.streets.length>1){
            const origin=places.get('z'+place.zone.id).point
            const dx=(origin[0]-anchor[0])*zoom,dy=(origin[1]-anchor[1])*zoom
            const k=Math.min(1,160/Math.max(1,Math.hypot(dx,dy)))
            node.animate([{translate:dx*k+'px '+dy*k+'px',opacity:0,scale:'.72'},
              {translate:'0px 0px',opacity:1,scale:'1'}],{duration:330,easing:'cubic-bezier(.2,.78,.18,1)'})
          }
        }
      }
    }else if(zoom>=1.18||chosen&&zoom>=.65){
      const occupied=halls.map(h=>h.point)
      for(const place of zoneOrder){
        if(chosen&&place.zone!==chosen)continue
        if(place.zone!==chosen&&place.zone.points.length*zoom<65)continue
        const [x,y]=place.point
        if(!chosen&&occupied.some(([u,v])=>Math.abs(x-u)*zoom<160&&Math.abs(y-v)*zoom<54))continue
        occupied.push(place.point)
        badge(place,place.point,'street',[[0,0]])
      }
    }
    for(const [key,node] of nodes)if(!used.has(key)){node.remove();nodes.delete(key)}
  }
  const boothHeatMarker=id=>enabled&&view().zoom>=5&&stats('b'+id).messages>0
  return {heat,labels,entry,wishEntry:b=>entry(resolve(b)),searchRows,boothHeatMarker,get enabled(){return enabled}}
}
