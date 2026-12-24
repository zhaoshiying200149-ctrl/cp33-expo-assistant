'use strict';
// Positions and clearances here are in screen pixels. Never alter a booth's
// calibrated map coordinates or the vertices used by the route planner.
const MarkerLayout=(()=>{
  const gap=4;
  const box=(x,y,w,h)=>({l:x-w/2,r:x+w/2,t:y-h/2,b:y+h/2});
  const shifted=(a,x,y)=>({l:a.l+x,r:a.r+x,t:a.t+y,b:a.b+y});
  const hits=(a,b,p=gap)=>a.r+p>b.l&&a.l-p<b.r&&a.b+p>b.t&&a.t-p<b.b;
  const inside=(a,b)=>a.l>=b.l&&a.r<=b.r&&a.t>=b.t&&a.b<=b.b;
  const clamp=(v,low,high)=>Math.max(low,Math.min(high,v));
  const near=new Map();

  // Find the smallest translation that clears the adjacent symbols. The
  // nearest valid centre lies on a neighbour's edge or the unshifted axis.
  function separate(body,blocks,bounds,limit){
    if(inside(body,bounds)&&!blocks.some(b=>hits(body,b)))return {x:0,y:0,body};
    const xs=new Set([0]),ys=new Set([0]);
    const xmin=bounds.l-body.l,xmax=bounds.r-body.r;
    const ymin=bounds.t-body.t,ymax=bounds.b-body.b;
    if(xmin>xmax||ymin>ymax)return null;
    xs.add(clamp(0,xmin,xmax));ys.add(clamp(0,ymin,ymax));
    for(const b of blocks){
      xs.add(b.l-body.r-gap);xs.add(b.r-body.l+gap);
      ys.add(b.t-body.b-gap);ys.add(b.b-body.t+gap);
    }
    let best=null,cost=limit*limit+.01;
    for(const x of xs){
      if(x<xmin||x>xmax||x*x>=cost)continue;
      for(const y of ys){
        const d=x*x+y*y;
        if(d>=cost||y<ymin||y>ymax)continue;
        const rect=shifted(body,x,y);
        if(!blocks.some(b=>hits(rect,b,gap-.001))){
          best={x,y,body:rect};cost=d;
        }
      }
    }
    return best;
  }
  function crosses(a,p,q){
    // Clip the segment to the candidate label's horizontal and vertical bands.
    let lo=0,hi=1;
    for(const [start,d,left,right] of [[p.x,q.x-p.x,a.l-4,a.r+4],[p.y,q.y-p.y,a.t-4,a.b+4]]){
      if(!d){if(start<left||start>right)return false;continue}
      const u=(left-start)/d,v=(right-start)/d;
      lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
      if(hi<lo)return false;
    }
    return true;
  }
  function textSpot(row,blocks,bounds,paths){
    const {item:m,body:r}=row,w=m.tw,h=m.th;
    const x=m.x+row.x,y=m.y+row.y,side=m.left?-1:1;
    const slots=[];
    function beside(dir,dy){
      const cx=dir<0?r.l-gap-w/2:r.r+gap+w/2;
      slots.push([cx,y+dy]);
    }
    function above(dx){
      slots.push([x+dx,r.t-gap-h/2],[x+dx,r.b+gap+h/2]);
    }
    beside(side,0);beside(-side,0);above(0);
    const shift=Math.max(0,(w-m.w)/2);
    above(side*shift);above(-side*shift);
    for(const d of [side,-side]){beside(d,-h*.45);beside(d,h*.45)}
    // Corner placements free the perimeter of crowded areas. Keep at least
    // eight pixels of the caption adjacent to its own pin.
    const tail=(w+m.w)/2-8,rise=(h+m.h)/2-8;
    for(const d of [side,-side]){above(d*tail);beside(d,-rise);beside(d,rise)}
    let fallback=null;
    for(const [cx,cy] of slots){
      const t=box(cx,cy,w,h);
      if(!inside(t,bounds)||blocks.some(b=>hits(t,b,gap-.01)))continue;
      const spot={x:cx-x,y:cy-y,body:t};
      if(!paths.some(([p,q])=>crosses(t,p,q)))return spot;
      if(!fallback)fallback=spot;
    }
    // Only an important name can take precedence over a line.
    return m.priority<4?fallback:null;
  }
  const free={l:-Infinity,r:Infinity,t:-Infinity,b:Infinity};
  function pack(items,{reserve=[],labels=[],bounds=free,paths=[],compact=false}={}){
    const occupied=[],result=[];
    // Place every icon before adding a single label. A nearby caption must
    // never push the next icon away from its booth.
    for(const item of items.slice().sort((a,b)=>a.priority-b.priority)){
      const {x,y,w,h}=item;
      const body=box(x,y,w,h);
      if(item.star){body.t-=15;if(item.left)body.l-=10;else body.r+=10}
      const radius=item.pin?(compact?29:38):item.priority<5?42:17;
      const close=b=>hits(body,b,radius+gap);
      const placed=occupied.filter(close),fixed=reserve.filter(close);
      let spot=separate(body,placed.concat(fixed),bounds,radius);
      // If the map itself leaves no room, show the booth above a static
      // caption. Never hide a selected pin, nor cover another marker.
      if(!spot&&(item.pin||item.priority<5)){
        spot=separate(body,placed,bounds,radius);
        // A fitted overview must not place a marker beyond the visible map.
        // Dense secondary pins can share their nearest visible neighbour.
        if(!spot&&!item.pin&&item.priority<5)spot=separate(body,placed,bounds,radius+10);
      }
      if(!spot&&item.pin){
        // Extreme density on imported floor plans. Keep the true points in
        // the wish list; zooming or selecting one directly expands the pile.
        let owner=null,cost=Infinity;
        for(const r of result)if(r.item.pin){
          const d=(r.item.x-x)**2+(r.item.y-y)**2;
          if(d<cost){owner=r;cost=d}
        }
        if(owner){owner.more.push(item);continue}
      }
      if(!spot)continue;
      occupied.push(spot.body);
      result.push({...spot,item,more:[]});
    }
    occupied.push(...reserve,...labels);
    for(const row of result){
      const m=row.item;
      if(!(m.tw>1&&m.th>1))continue;
      const around=occupied.filter(b=>hits(b,row.body,Math.max(m.tw,m.th)+gap*2));
      const spot=textSpot(row,around,bounds,paths);
      if(!spot)continue;
      row.label=spot;occupied.push(spot.body);
    }
    return result;
  }

  function layout(root,options){
    if(!root?.querySelectorAll)return;
    near.clear();
    const {scale:s,W,H,dx=0,dy=0,viewW=0,viewH=0,base,closed,legs,boothsOnly,simple}=options;
    if(!viewW||!viewH||!(s>0))return;
    const compact=W*s<520&&viewW<700;
    root.classList.toggle('pinCompact',compact);
    root.classList.toggle('pinSimple',!!simple);
    const nodes=[...root.querySelectorAll('.pin,.gate')];
    const records=nodes.map(el=>{
      const has=k=>el.classList.contains(k);
      const pin=has('pin'),star=has('nextStar'),label=el.querySelector('span');
      const priority=pin&&has('active')?0:star?1:has('herePin')?2:has('active')?3:pin?5:6;
      const title=label?.textContent||'';
      if(label&&pin&&compact&&title.includes(' / '))label.textContent=title.split(' / ')[0]+' +1';
      return {el,pin,star,left:has('left'),label,priority,title};
    });
    // Batch all DOM reads before writing the individual transforms. The
    // original button boxes stay centred on their geographic coordinates.
    const x=p=>dx+p*s,y=p=>dy+p*s;
    const mx=el=>x(Number(el.style.getPropertyValue('--map-x'))),my=el=>y(Number(el.style.getPropertyValue('--map-y')));
    const items=[];
    for(const r of records){
      const {el,label}=r,w=el.offsetWidth,h=el.offsetHeight;
      if(!w||!h)continue;
      items.push({...r,x:mx(el),y:my(el),w,h,tw:label?.offsetWidth||0,th:label?.offsetHeight||0});
    }
    const fitX=W*s<=viewW+1,fitY=H*s<=viewH+1;
    const bounds={l:fitX?3:-Infinity,r:fitX?viewW-3:Infinity,
                  t:fitY?3:-Infinity,b:fitY?viewH-3:Infinity};
    const reserve=[],labels=[],paths=[];
    if(base&&zoom<1.55){
      // Hall names remain part of the base image even without interactive
      // overlays. Keep the pin placement clear of their printed labels.
      for(let i=0;i<Atlas.halls.length;i++){
        const p=BoothScene.signPosition(i);
        reserve.push(box(x(p.x),y(p.y),Math.max(40,s*90),Math.max(31,s*64)));
      }
      labels.push(box(x(742),y(701),s*140,s*120));
      for(const [cx,cy,w] of [[560,423,116],[220,424,88],[915,394,88],[963,450,219],
        [560,64,76],[560,707,76],[560,15,124],[560,826,124]])
        labels.push(box(x(cx),y(cy),w*s,28*s));
    }
    if(closed&&!boothsOnly){
      const cx=x(base?315:W*341/1179),cy=y(base?423:H*643/1166);
      reserve.push(s>=1.15?box(cx+14,cy,51,21):box(cx,cy,21,21));
    }
    if(fitX&&fitY){
      const frame=root.closest('#view'),stage=root.closest('#stage');
      if(frame&&stage){
        const outer=frame.getBoundingClientRect();
        for(const el of stage.querySelectorAll('#mapkey,#maptools,#openMap,#layerSwitch,#compass')){
          const rect=el.getBoundingClientRect();
          if(rect.width&&rect.height)reserve.push({l:rect.left-outer.left,r:rect.right-outer.left,
            t:rect.top-outer.top,b:rect.bottom-outer.top});
        }
      }
    }
    if(!boothsOnly)for(const leg of (legs||[]).slice(0,6)){
      let last;
      for(const p of leg.points||[]){
        const point={x:x(p.x),y:y(p.y)};
        if(last)paths.push([last,point]);
        last=point;
      }
    }
    const result=pack(items,{bounds,compact,reserve,labels,paths});
    if(base&&typeof BoothScene!=='undefined')BoothScene.reservePins(result,dx,dy,zoom);
    const shown=new Set(result.map(r=>r.item.el));
    for(const {el} of items)if(!shown.has(el))el.hidden=true;
    for(const r of result){
      const {el,pin,label,title}=r.item;
      if(r.x||r.y){
        el.style.setProperty('--pin-shift',r.x+'px,'+r.y+'px');
        const d=Math.hypot(r.x,r.y);
        if(pin&&d>12&&!boothsOnly){
          el.classList.add('anchored');
          el.style.setProperty('--pin-length',d+'px');
          el.style.setProperty('--pin-angle',Math.atan2(-r.y,-r.x)+'rad');
        }
      }
      if(label){
        if(r.label)label.style.setProperty('--caption-shift',r.label.x+'px,'+r.label.y+'px');
        else label.hidden=true;
        if(title)el.title=pin&&boothsOnly?el.getAttribute('aria-label'):title;
      }
      if(r.more.length){
        near.set(el.dataset.v,r.more.map(m=>m.el.dataset.v));
        el.classList.add('withNearby');
        const tip='附近还有 '+r.more.length+' 处，点击查看或放大地图';
        el.title=(el.title||title)+' · '+tip;
        el.setAttribute('aria-label',el.getAttribute('aria-label')+'，'+tip);
      }
    }
  }
  return Object.freeze({pack,layout,nearby:booth=>near.get(booth)||[]});
})();
if(typeof module!=='undefined')module.exports=MarkerLayout;
