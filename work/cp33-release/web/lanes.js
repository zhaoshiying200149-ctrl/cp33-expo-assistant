// Screen-width route strokes. Offsets belong only to the illustration, never to the route.
(function(root){
  'use strict';
  const blue='#146ef5',rose='#df3a61';
  const key=p=>Math.round(p.x*1000)+','+Math.round(p.y*1000);
  const finite=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y);
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

  // Sweep the endpoints of each common line. A long edge can share only part
  // of its run with another leg. Counts avoid enumerating pairs of trips.
  function sections(legs){
    const lines=new Map(),nodes=new Map(),pins=[];
    function vertex(p){
      const k=key(p);
      let v=nodes.get(k);
      if(!v){v={p,turns:new Map(),starts:new Map()};nodes.set(k,v)}
      return v;
    }
    function add(line,v,dir,delta){
      let item=line.events.get(v);
      if(!item){
        item={v,t:line.x*v.p.x+line.y*v.p.y,change:[0,0,0,0]};
        line.events.set(v,item);
      }
      item.change[dir]+=delta;
    }
    legs.forEach((leg,i)=>{
      const pts=leg?.points||[];
      if(pts.length<2)return;
      if(finite(pts[0]))pins.push(pts[0]);
      if(finite(pts.at(-1)))pins.push(pts.at(-1));
      let a=null,prev=null;
      for(const p of pts){
        if(!finite(p)){a=prev=null;continue}
        const b=vertex(p);
        if(!a||a===b){a=b;continue}
        const dx=b.p.x-a.p.x,dy=b.p.y-a.p.y;
        const sign=(Math.abs(dx)<1e-7?dy:dx)>0?1:-1;
        const length=Math.hypot(dx,dy),x=dx/length*sign,y=dy/length*sign;
        const id=[Math.round(x*1e6),Math.round(y*1e6),Math.round((x*a.p.y-y*a.p.x)*1000)].join(',');
        let line=lines.get(id);
        if(!line){line={x,y,index:lines.size,events:new Map()};lines.set(id,line)}
        // Slots are first-forward, first-reverse, later-forward, later-reverse.
        const slot=(i?2:0)+(sign<0?1:0),tag=line.index*4+slot;
        add(line,a,slot,sign);add(line,b,slot,-sign);
        if(prev!==null){
          const old=a.turns.get(prev);
          a.turns.set(prev,old===undefined||old===tag?tag:-1);
        }
        a=b;prev=tag;
      }
    });
    const edges=[];
    for(const line of lines.values()){
      const sorted=[...line.events.values()].sort((a,b)=>a.t-b.t),counts=[0,0,0,0];
      for(let i=0;i<sorted.length-1;i++){
        const {v,change}=sorted[i],other=sorted[i+1].v;
        for(let s=0;s<4;s++)counts[s]+=change[s];
        const both=(counts[0]||counts[2])&&(counts[1]||counts[3]);
        for(let s=0;s<4;s++){
          if(!counts[s])continue;
          // Maximum two tracks. A blue direction also represents all later
          // passages in that direction when the opposite track is occupied.
          if(both&&s>=2&&counts[s-2])continue;
          const side=both?1:counts[s^2]?(s<2?1:-1):0;
          const reverse=s%2,a=reverse?other:v,b=reverse?v:other,sign=reverse?-1:1;
          const edge={a,b,x:sign*line.x,y:sign*line.y,tag:line.index*4+s,side,next:s<2};
          a.starts.set(edge.tag,edge);
          edges.push(edge);
        }
      }
    }
    // Join the same track through a split, then only turns present in the
    // original walk. Ambiguous junctions terminate without invented turns.
    for(const e of edges){
      const next=e.b.starts.get(e.tag)||e.b.starts.get(e.b.turns.get(e.tag));
      if(next&&next!==e){
        if(!next.prev){e.after=next;next.prev=e}
        else if(next.prev.tag!==next.tag&&e.tag===next.tag){
          next.prev.after=null;e.after=next;next.prev=e;
        }
      }
    }
    return {edges,pins};
  }

  // On bends, intersect the neighbouring offset lines. At a lane split
  // taper over a few pixels, and return to the true pin at both endpoints.
  function drawTrack(start,u){
    const path=[start.a.p];
    let e=start;
    while(e&&!e.used){
      e.used=true;
      const next=e.after&&!e.after.used?e.after:null;
      const a=e.a.p,b=e.b.p,off=e.side*4.3*u;
      const taper=Math.min(9*u,dist(a,b)*.3);
      const shifted=(p,t)=>({x:p.x-e.y*off+e.x*t,y:p.y+e.x*off+e.y*t});
      const last=path.at(-1);
      if(off&&last.x===a.x&&last.y===a.y)path.push(shifted(a,taper));
      const cos=next?next.x*e.x+next.y*e.y:-1;
      if(off&&next?.side===e.side&&cos>-.45){
        const m=off/(1+cos);
        path.push({x:b.x-(e.y+next.y)*m,y:b.y+(e.x+next.x)*m});
      }else{
        if(off)path.push(shifted(b,-taper));
        path.push(b);
      }
      e=next;
    }
    return path;
  }

  // Place directional chevrons along each track, leaving room for pins and
  // neighbouring chevrons. Layout uses display pixels even when zoomed.
  function arrowsFor(paths,u,reserve){
    const arrows=[];
    for(const path of paths){
      const ends=[0];
      for(let i=1;i<path.length;i++)ends.push(ends[i-1]+dist(path[i-1],path[i]));
      const length=ends.at(-1);
      if(length<40*u||!Number.isFinite(length))continue;
      const n=Math.min(140,Math.ceil(length/(155*u)));
      // Opposite arrows often have the same midpoint. Stagger them along
      // each walk if a nearby arrow or pin is already occupying that space.
      for(let k=0;k<n;k++){
        for(const shift of [0,24,-24,16,-16,36,-36]){
          const target=(k+.5)*length/n+shift*u;
          if(target<13*u||target>length-13*u)continue;
          let lo=0,hi=path.length-1;
          while(hi-lo>1){
            const mid=(lo+hi)>>1;
            if(ends[mid]<target)lo=mid;else hi=mid;
          }
          const a=path[lo],b=path[hi],d=ends[hi]-ends[lo];
          if(d<5*u)continue;
          const dx=(b.x-a.x)/d,dy=(b.y-a.y)/d,pos=target-ends[lo];
          const x=a.x+pos*dx,y=a.y+pos*dy;
          if(!reserve(x,y))continue;
          arrows.push([-1,0,1].map(side=>{
            const t=side?-3.6:3.6;
            return {x:x+(dx*t-dy*side*4.1)*u,y:y+(dy*t+dx*side*4.1)*u};
          }));
          if(arrows.length>=140)return arrows;
          break;
        }
      }
    }
    return arrows;
  }
  function prepare(legs,u){
    const {edges,pins}=sections(legs);
    const near=[],later=[],cells=new Map(),grid=24*u;
    const bucket=(x,y)=>x+','+y;
    function occupy(x,y,avoid){
      const col=Math.floor(x/grid),row=Math.floor(y/grid);
      if(avoid)for(let a=col-1;a<=col+1;a++)for(let b=row-1;b<=row+1;b++){
        const list=cells.get(bucket(a,b));
        if(list&&list.some(p=>(p.x-x)**2+(p.y-y)**2<p.radius**2))return false;
      }
      const k=bucket(col,row);
      if(!cells.has(k))cells.set(k,[]);
      cells.get(k).push({x,y,radius:18*u});
      return true;
    }
    const pinned=new Set();
    for(const p of pins)if(!pinned.has(key(p))){pinned.add(key(p));occupy(p.x,p.y,false)}
    for(const cycles of [false,true])for(const e of edges){
      if(e.used||!cycles&&e.prev)continue;
      (e.next?near:later).push(drawTrack(e,u));
    }
    const reserve=(x,y)=>occupy(x,y,true);
    const first=arrowsFor(near,u,reserve),rest=arrowsFor(later,u,reserve);
    return [{paths:later,marks:rest,color:rose,w:3.1,dash:[7,5]},
            {paths:near,marks:first,color:blue,w:4.3,dash:[]}];
  }

  // Share the same paths, draw order and contrast between SVG and print.
  function paint(legs,u,stroke){
    for(const {paths,marks,color,w,dash} of prepare(legs,u)){
      if(!paths.length)continue;
      // The white casing separates crossing routes. Cap the number of
      // drawable layers even for very large imported wishlists.
      const group=Math.ceil(paths.length/16);
      for(let i=0;i<paths.length;i+=group){
        const batch=paths.slice(i,i+group);
        stroke(batch,'#fff',(w+3.5)*u,[]);
        stroke(batch,color,w*u,dash.map(v=>v*u));
      }
      if(marks.length){
        stroke(marks,'#fff',5.5*u,[]);
        stroke(marks,color,2.7*u,[]);
      }
    }
  }
  const round=n=>Math.round(n*1000)/1000;
  function svg(legs,scale){
    if(!Number.isFinite(scale)||scale<=0)return '';
    const out=[];
    // Strengthen the main line, white casing and direction arrows together.
    // This is a display adjustment only. Export resolution is independent.
    const weight=1+.24*Math.min(1,Math.max(0,(scale-1.1)/2.4));
    paint(legs,weight/scale,(paths,color,width,dash)=>{
      const d=paths.map(p=>p.map(({x,y},i)=>(i?'L':'M')+round(x)+' '+round(y)).join('')).join('');
      out.push('<path d="'+d+'" stroke="'+color+'" stroke-width="'+round(width)+'"'+
        (dash.length?' stroke-dasharray="'+dash.map(round).join(' ')+'"':'')+'/>');
    });
    return out.length?'<g fill="none" stroke-linejoin="round" stroke-linecap="round" pointer-events="none">'+out.join('')+'</g>':'';
  }
  function print(ctx,legs,scale,px,py){
    if(!Number.isFinite(scale)||scale<=0)return;
    ctx.save();
    try{
      ctx.lineCap=ctx.lineJoin='round';
      paint(legs,1.8/scale,(paths,color,width,dash)=>{
        ctx.beginPath();
        for(const points of paths)points.forEach((p,i)=>i?ctx.lineTo(px(p),py(p)):ctx.moveTo(px(p),py(p)));
        ctx.strokeStyle=color;ctx.lineWidth=width*scale;
        ctx.setLineDash(dash.map(v=>v*scale));ctx.stroke();
      });
    }finally{ctx.restore()}
  }
  root.RouteLanes=Object.freeze({svg,print});
})(typeof window==='undefined'?globalThis:window);
