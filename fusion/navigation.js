// Decorative geometry is in screen pixels, independent of map zoom.
// The itinerary and the actual booth coordinates never move to avoid overlaps.
const navRose='#f43f5e',navHere='#007965'
// At booth scale keep the badge centered on its own diamond. An offset
// balloon would cover the next booth in the diagonal row.
function tileBadge(p,t,c,focus,x,y){
 const size=clamp(zoom*.72,11,15)
 font(size,800)
 const w=Math.ceil(ctx.measureText(t).width)+9,h=size+6
 if(focus)poly(p.tile.map(screen),'#fff1f3',c,2.6)
 round(x-w/2-1,y-h/2-1,w+2,h+2,h/2,'white')
 round(x-w/2,y-h/2,w,h,h/2,c)
 txt(x,y,t,size,'white',800)
 hits.push({x,y,w,h,click:()=>detail(p.id,true)})
}
let navPins=[],navCaptions=[]
function hallBox(){
 const s=clamp(zoom*54,13,23),sub=zoom>.163?clamp(zoom*33,9.5,14):0
 return {s,sub,w:Math.ceil(Math.max(sub*3,s*1.45))+7,h:Math.ceil(s+sub)+6}
}
// Slide the hall title along its long axis, away from the plotted stops.
function routeCaptions(rr){
 const box=hallBox(),here=by.get(rr.start),points=here?[here,...rr.order]:rr.order
 return middles.map((pt,h)=>{
   const set=points.filter(p=>p.h===h).map(p=>screen(p.pt))
   let best=Infinity,target=screen(pt)
   if(!set.length)return target
   for(const offset of [0,-28,28,-56,56]){
     const [x,y]=screen(uv(h,175+offset,83))
     let cost=Math.abs(offset)*.04
     for(const [sx,sy] of set){
       const d=Math.hypot(Math.max(0,Math.abs(sx-x)-box.w/2),Math.max(0,Math.abs(sy-y)-box.h/2))
       cost+=Math.max(0,17-d)
     }
     if(cost<best){target=[x,y];best=cost}
   }
   return target
 })
}
function hallBadge(h,x,y){
 if(navCaptions[h])[x,y]=navCaptions[h]
 const {s,sub,w,h:height}=hallBox(),color=h===7?'#496280':strokeColor(h)
 round(x-w/2,y-height/2,w,height,6,'#fff')
 txt(x,y-sub*.52,title(h),s,color,870)
 if(sub)txt(x,y+s*.51,h===7?'缓冲区':kind(h),sub,color,720)
 space(x,y,w,height,true)
}
function drawLines(rr,print=false){
 navCaptions=rr?.order.length&&!print&&!level?routeCaptions(rr):[]
 if(!rr?.order.length)return
 if(!rr.traces)rr.traces=linkedTraces(rr)
 const w=print?8:clamp(2.8+zoom*.95,2.9,4.6)
 // Join consecutive legs before dashing. A long path made of tiny grid
 // segments must not turn into a solid stripe at the overview scale.
 const path=[]
 for(const t of rr.traces)for(const p of t.points){
   const pt=screen(p)
   if(!path.length||dist(path.at(-1),pt)>.48)path.push(pt)
 }
 if(path.length<2)return
 ctx.save()
 line(path,'#fffffffa',w+(print?8:3.4))
 line(path,navRose,w,print?[19,14]:[w*2.1,w*1.85])
 if(zoom>.77&&rr.legs.some(leg=>leg.entry.detour)){
   label([587,912],'散场绕行',12,'#a02b46','#fff1f4')
 }
 // Fine dotted leaders link the nearest walkable aisle to the desk at high zoom.
 if(zoom>=2&&!print){
   function leader(p,target){
     const a=screen(p.pt),b=screen(local(p.h,...target))
     if(!within(a,90)||dist(a,b)<17)return
     line([a,b],'#fff',4.4);line([a,b],navRose,2.2,[1,4]);circle(b,3.5,navRose,'#fff',1.4)
   }
   for(const leg of rr.legs)for(const step of leg.steps)if(step.path?.length)leader(step.p,step.path.at(-1))
   const start=by.get(rr.start),path0=rr.leave?.path||rr.legs[0]?.lines[0]
   if(start&&path0?.length)leader(start,path0[0])
 }
 ctx.restore()
}
function drawPins(rr){
 navPins=[]
 if(!rr)return drawWishlist(null)
 const small=vw<500&&zoom<.6,tiny=small&&(vh<345||vw<355)
 const r=tiny?9.6:small?11.2:zoom>.86?15:13.7
 const circles=[],boxes=[],labels=[],stars=[]
 const pad=(small?42:52),bottom=vh-(small?48:55)
 const blocked=(x,y,rx,ry)=>boxes.some(([l,t,u,v])=>x-rx<u&&x+rx>l&&y-ry<v&&y+ry>t)
 const block=(x,y,rx,ry)=>boxes.push([x-rx,y-ry,x+rx,y+ry])
 // Keep room for hall numbers, the central plaza and the route controls.
 if(!level){
   for(let i=0;i<middles.length;i++){
     const [x,y]=navCaptions[i]||screen(middles[i]),b=hallBox()
     block(x,y,b.w/2+1,b.h/2+1)
   }
   block(...screen(plaza),zoom<.19?16:27,9)
 }else{
   for(const h of hits)if(h.w>=43&&zoom<3)block(h.x,h.y,h.w/2,h.h/2)
 }
 const fits=(x,y,a)=>x>a+2&&x<vw-a-2&&y>pad+a&&y<bottom-a
 const free=(x,y,a)=>!blocked(x,y,a+1,a+1)&&!circles.some(p=>Math.hypot(p.x-x,p.y-y)<a+p.r+5)
 function add(at,n,id,title,current=false){
   const [sx,sy]=screen(at)
   if(!within([sx,sy],r))return
   const a=r+(current||id===sel?1:0)+(n>=100?2:0)
   // For a tight group, small displacements get a thin leader and a dot
   // at the true position. Remaining stops can be opened from the + badge.
   const priority=current||n===1||id===sel||n<0
   const d=priority?4.3:n<=4?3.4:zoom<.48?2.4:zoom<3?2.8:3
   const firstAngle=Math.atan2(sy-vh/2,sx-vw/2)
   let px=sx,py=sy,placed=false,best=Infinity
   const nearest=circles.reduce((v,p)=>!p.current&&(!v||Math.hypot(p.x-sx,p.y-sy)<Math.hypot(v.x-sx,v.y-sy))?p:v,null)
   if(rr.order.length>12&&!priority&&nearest&&Math.hypot(nearest.x-sx,nearest.y-sy)<a*.87&&zoom<1.2){
     nearest.more.push({id,n});return
   }
   for(let j=0;j<=d*a;j+=3.6){
     for(let i=0;i<(j?16:1);i++){
       const theta=firstAngle+Math.PI*i/8,x=sx+j*Math.cos(theta),y=sy+j*Math.sin(theta)
       if(!fits(x,y,a)||!free(x,y,a))continue
       const score=j+(n===1&&blocked(x-a*.85,y-a,8,8)?8:0)
       if(score<best){best=score;px=x;py=y;placed=true}
     }
     if(placed&&best<=j)break
   }
   if(!placed&&!priority&&nearest&&Math.hypot(nearest.x-sx,nearest.y-sy)<a*3.4){
     nearest.more.push({id,n});return
   }
   if(!placed&&!fits(sx,sy,a)&&!priority&&level)return
   const item={x:px,y:py,sx,sy,r:a,current,title,n,id,more:[],color:current?navHere:navRose}
   circles.push(item)
   if(n===1){
     const sign=px<vw*.45?1:-1,b=a*1.03
     const side=blocked(px+sign*b,py-b,8,8)?-sign:sign
     const ty=py-b,tx=px+side*b
     stars.push([tx,ty,a*.69]);block(tx,ty,a*.7,a*.7)
   }
 }
 const start=by.get(rr.start)
 const at=start?.pt||rr.traces[0]?.points[0]
 if(at&&rr.order.length)add(at,0,rr.start,start?'当前':'起点',true)
 rr.order.forEach((p,i)=>add(p.pt,i+1,p.id,original(p.id)))
 if(sel&&by.has(sel)&&!rr.order.some(p=>p.id===sel)&&sel!==rr.start&&!community?.boothHeatMarker(sel))
   add(by.get(sel).pt,-1,sel,displayName(by.get(sel)))
 for(const p of circles){
   block(p.x,p.y,p.r+1.5,p.r+1.5)
   if(p.more.length)block(p.x+p.r*.74,p.y+p.r*.74,7,7)
 }
 function select(p){
   if(p.current){origin();return}
   if(!p.more.length)return detail(p.id)
   modal('相邻摊位','<div class="lkResults">'+[p,...p.more].map(q=>
     row('lkSpot',q.id,original(q.id),'第 '+q.n+' 站','MapPin')).join('')+'</div>')
 }
 for(const p of circles){
   const {x,y,r:a,title,current,id,n}=p
   const size=tiny?10.5:small?11.5:zoom>=1?13:12.5
   font(size,750)
   const w=Math.ceil(ctx.measureText(title).width)+(small?9:12),h=size+(small?8:11)
   const dx=a+w/2+4,dy=a+h/2+4,sign=x<vw*.5?-1:1
   const opts=[[dx*sign,0],[-dx*sign,0],[0,dy],[0,-dy],[dx*sign,5],[-dx*sign,5],[dx*sign,dy*.63],[-dx*sign,dy*.63],[dx*sign,-dy*.63],[-dx*sign,-dy*.63]]
   if(n===1||current)opts.push([0,dy*1.42],[0,-dy*1.42],[dx+5,0],[-dx-5,0]);
   if(zoom<.5&&!current&&n>2&&p.more.length)continue
   for(const [ox,oy] of opts){
     const u=x+ox,v=y+oy
     if(u-w/2<3||u+w/2>vw-3||v-h/2<pad||v+h/2>bottom||blocked(u,v,w/2+1,h/2+1))continue
     if(level&&n!==1&&id!==sel&&reserved.some(([l,t,r,b])=>u+w/2>l&&u-w/2<r&&v+h/2>t&&v-h/2<b))continue
     block(u,v,w/2+1,h/2+1);labels.push({p,u,v,w,h,size});break
   }
 }
 ctx.save()
 for(const {x,y,sx,sy,color,r:a} of circles){
   if(Math.hypot(sx-x,sy-y)<=a+1)continue
   if(!level&&navCaptions.some(([u,v])=>Math.abs(u-sx)<hallBox().w/2+2&&Math.abs(v-sy)<hallBox().h/2+2))continue
   const path=[[sx,sy],[x,y]]
   line(path,'#fff',4);line(path,color,1.8);circle([sx,sy],2.6,color,'#fff',1.2)
 }
 for(const {p,u,v,w,h,size} of labels){
   const {current,title}=p
   round(u-w/2,v-h/2,w,h,6,current?navHere:'#fff',current?'#fff':'#dce4ee')
   txt(u,v+.25,title,size,current?'white':'#162d47',780)
   hits.push({x:u,y:v,w,h,click:()=>select(p)})
 }
 for(const p of circles){
   const {x,y,n,r:a,id,current,color}=p
   if(id===sel)circle([x,y],a+5,color+'33')
   ctx.shadowColor='#25375440';ctx.shadowBlur=3;ctx.shadowOffsetY=1.4
   circle([x,y],a+2.1,'white')
   ctx.shadowColor='transparent';ctx.shadowOffsetY=0;ctx.shadowBlur=0
   circle([x,y],a,color)
   if(current){
     const t=a*.48
     circle([x,y],t,null,'#fff',1.65)
     for(let i=0;i<4;i++){
       const u=Math.cos(i*Math.PI/2),v=Math.sin(i*Math.PI/2)
       line([[x+t*u,y+t*v],[x+t*1.42*u,y+t*1.42*v]],'white',1.5)
     }
   }else if(n>0)txt(x,y+.25,String(n),a*(n>999?.62:n>99?.79:n>9?.95:1.12),'white',850)
   else circle([x,y],a*.39,'#fff')
   if(p.more.length){
     const u=x+a*.75,v=y+a*.75
     circle([u,v],6.9,'#1a3551','white',1.4)
     line([[u-2.9,v],[u+2.9,v]],'white',1.6)
     line([[u,v-2.9],[u,v+2.9]],'white',1.6)
   }
   hits.push({x,y,w:a*2+6,h:a*2+6,click:()=>select(p)})
 }
 for(const [x,y,a] of stars){
   const pts=[]
   for(let i=0;i<10;i++){
     const angle=i*Math.PI/5-Math.PI*.5,b=i%2?a*.49:a
     pts.push([x+b*Math.cos(angle),y+b*Math.sin(angle)])
   }
   poly(pts,'#ffbf14','#fff',3);poly(pts,'#ffbf14','#c87a00',.8)
 }
 ctx.restore()
 navPins=circles
}
