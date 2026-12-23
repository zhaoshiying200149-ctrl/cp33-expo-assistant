'use strict';
// A map key identifies a place, not an itinerary number. Every open work has
// its own index row, including works sharing a booth or a coarse area marker.
const ExportMap=(()=>{
  const width=1680,margin=48,inner=width-2*margin;
  const navy='#162d47',muted='#506982',rose='#ce3059',jade='#007661',blue='#175bd3';
  const collator=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
  function code(i){
    let s='';
    for(let n=i+1;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;
    return s
  }
  function entries(list,itinerary,only){
    const rank=new Map(itinerary.map((g,i)=>[g.booth,i+1]));
    const rows=[];
    const open=list.filter(g=>!g.done&&g.items.some(a=>!a.done));
    if(only)open.sort((a,b)=>collator.compare(a.booth,b.booth));
    else open.sort((a,b)=>(rank.get(a.booth)??Infinity)-(rank.get(b.booth)??Infinity));
    for(const g of open){
      for(const a of g.items)if(!a.done)rows.push({g,a,order:only?null:rank.get(g.booth)})
    }
    return {open,rows}
  }
  // Reserve space for hall names on the built-in map. All coordinates below
  // are final image pixels; at phone width badges stay about 18 pixels across.
  function place(open,px,py,rect,blocked=[]){
    const pins=[],keys=new Map(),r=39;
    const within=(x,y)=>x>=rect.left+r&&x<=rect.right-r&&y>=rect.top+r&&y<=rect.bottom-r;
    const clear=(x,y)=>within(x,y)&&blocked.every(b=>
      Math.hypot(Math.max(0,Math.abs(x-b.x)-b.w/2),Math.max(0,Math.abs(y-b.y)-b.h/2))>=r+6);
    const positions=new Map();
    for(const g of open){
      if(!g.pos||!Number.isFinite(g.x)||!Number.isFinite(g.y))continue;
      const x=px(g),y=py(g),id=x+','+y;
      let pin=positions.get(id);
      if(!pin){
        const nearest=pins.find(p=>Math.hypot(p.x-x,p.y-y)<2*r+16);
        if(nearest)pin=nearest;
        else{
          // Small corrections keep a pin off an adjacent caption or border.
          let cx=x,cy=y,chosen=false;
          for(let d=0;d<=108&&!chosen;d+=6){
            for(let j=0;j<(d?16:1);j++){
              const angle=j*Math.PI/8,sx=x+d*Math.cos(angle),sy=y+d*Math.sin(angle);
              if(clear(sx,sy)&&pins.every(p=>Math.hypot(p.x-sx,p.y-sy)>=2*r+16)){
                cx=sx;cy=sy;chosen=true;break
              }
            }
          }
          if(!chosen){
            // Never lay one badge over another, even on extreme aspect ratios.
            cx=Math.max(rect.left+r,Math.min(rect.right-r,x));
            cy=Math.max(rect.top+r,Math.min(rect.bottom-r,y));
            pin=pins.find(p=>Math.hypot(p.x-cx,p.y-cy)<2*r+16);
          }
          if(!pin){
            pin={x:cx,y:cy,r,key:code(pins.length),count:0};
            pins.push(pin);
          }
        }
        positions.set(id,pin)
      }
      pin.count++;keys.set(g.booth,pin.key)
    }
    return {pins,keys}
  }
  function pages(rows){
    const result=[];
    for(let i=0;i<rows.length;){
      const count=i?64:36;
      result.push(rows.slice(i,i+count));i+=count
    }
    return result
  }
  function capture(only){
    const {open,rows}=entries(groups,only?[]:trip,only);
    const route=only?null:journey(),info=only?null:tripInfo;
    const from=only?null:{...start,x:start.x*W,y:start.y*H};
    const mapW=W,mapH=H,sc=Math.min(inner/W,1480/H);
    const x0=(width-mapW*sc)/2,y0=178,px=p=>x0+p.x*sc,py=p=>y0+p.y*sc;
    const rect={top:y0-24,left:margin-24,bottom:y0+mapH*sc+24,right:width-margin+24};
    const reserve=[];
    const plaques=[];
    if(!M){
      Atlas.halls.forEach((h,i)=>{
        const p=Atlas.hallLabel(i);
        plaques.push(p);reserve.push({x:px(p),y:py(p),w:94*sc,h:64*sc})
      });
      if(!only)for(const [x,y] of [[90,423],[112,104]])
        reserve.push({x:px({x}),y:py({y}),w:146*sc,h:54*sc});
    }
    const closed=info?.time.peak&&info.known?{x:M?W*341/1179:315,y:M?H*643/1166:423}:null;
    if(closed)reserve.push({x:px(closed),y:py(closed),w:44,h:44});
    if(route?.points?.length){
      const [x,y]=route.points[0];
      reserve.push({x:px({x}),y:py({y})-36,w:218,h:95})
    }
    const {keys,pins}=place(open,px,py,rect,reserve);
    const placed=keys.size,unplaced=open.length-placed;
    const nextKey=only?null:keys.get(trip[0]?.booth);
    const notes=route&&!route.shortcut?Journey.notes(route,start):[];
    const origin=from&&(from.booth?'从 '+from.booth+' 出发':from.name);
    const caption=only?'摊位分布':modeTitle()+'  ·  '+origin;
    const poster=S.demo?'示例清单':S.event||'COMICUP 33';
    const label=only?'摊位图':'路线图';
    const summary=only?'':Passages.summary(info);
    let source=M?.src;
    if(!M){
      // Zone text at the centre of a marked block would sit under the badge.
      // The complete zone and hall are printed alongside each booth below.
      let svg=Atlas.pic(!only,route)
        .replace(/<text [^>]*font-size="21"[^>]*paint-order="stroke">(?:[A-Z]–[A-Z]|创)<\/text>/g,'')
        .replace(/stroke="#fff" stroke-width="[456]" paint-order="stroke"/g,'')
        .replace(/stroke="white" stroke-width="[456]" paint-order="stroke"/g,'')
        .replace('width="1120" height="840"','width="2240" height="1680"');
      if(from&&Math.abs(from.x-560)<68&&Math.abs(from.y-62)<45)
        svg=svg.replace('x="560" y="72">北广场','x="459" y="72">北广场');
      if(only)svg=svg.replace(/<path d="M(?:97 105|28 423)[^>]+\/>/g,'');
      source='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
    }
    return {only,route,info,from,notes,nextKey,caption,poster,label,summary,placed,unplaced,
      source,mapW,mapH,sc,x0,y0,px,py,closed,keys,pins,plaques,sheets:pages(rows),total:rows.length}
  }
  function pen(c){
    const font=(size,weight)=>{c.font=(Math.round(weight/100)*100)+' '+size+'px "Microsoft YaHei","PingFang SC",sans-serif'};
    function text(value,x,y,size,color=navy,max=inner,weight=550,align='left'){
      let s=String(value??'').replace(/[\r\n\t]/g,' ').trim();
      if(!s)return;
      c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';font(size,weight);
      if(c.measureText(s).width>max){
        let a=0,b=s.length;
        while(a+1<b){
          const i=(a+b)>>1;
          if(c.measureText(s.slice(0,i)+'…').width<=max)a=i;else b=i
        }
        s=s.slice(0,a).replace(/[\ud800-\udbff]$/,'')+'…'
      }
      c.fillText(s,x,y,max)
    }
    function box(x,y,w,h,color,r=0){
      c.fillStyle=color;
      if(r&&c.roundRect){c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
      else c.fillRect(x,y,w,h)
    }
    function dot(x,y,r,color){
      c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
    }
    function badge(key,x,y,r,color){
      dot(x,y,r+4,'#fff');dot(x,y,r,color);
      text(key,x,y+1,key.length>1?r*.93:r*1.19,'#fff',r*1.72,800,'center')
    }
    return {text,box,dot,badge}
  }
  function map(c,v,img,draw){
    const {only,route,from,info,nextKey,px,py,pins,sc,x0,y0,mapW,mapH,closed}=v;
    const {text,box,dot,badge}=draw;
    c.drawImage(img,x0,y0,mapW*sc,mapH*sc);
    if(!only){
      c.save();c.textBaseline='alphabetic';
      printApproach(c,route,sc,px,py);RouteLanes.print(c,info.legs,sc,px,py);
      c.restore();
      // On the default plan, the north approach runs under the NH caption.
      // Restore the interior of each label above the strokes, like map signs.
      for(const p of v.plaques)if(img.width&&img.height){
        const sx=img.width/mapW,sy=img.height/mapH;
        c.drawImage(img,(p.x-41)*sx,(p.y-26)*sy,82*sx,52*sy,
          px(p)-41*sc,py(p)-26*sc,82*sc,52*sc)
      }
      if(closed){
        const x=px(closed),y=py(closed);
        dot(x,y,23,'white');dot(x,y,19,'#bd3a1a');box(x-12,y-3,24,6,'white',3)
      }
      if(!pins.some(pin=>Math.hypot(pin.x-px(from),pin.y-py(from))<86))
        badge('起',px(from),py(from),31,jade)
    }
    for(const pin of pins){
      const {x,y,r,key}=pin;
      badge(key,x,y,r,only?jade:key===nextKey?blue:rose);
      if(key===nextKey){
        const sx=x+28,sy=y-27;
        dot(sx,sy,20,'white');dot(sx,sy,17,'#643c00');
        c.fillStyle='#ffda52';c.beginPath();
        for(let i=0;i<10;i++){
          const a=i*Math.PI/5-Math.PI/2,b=i%2?6:14;
          if(i)c.lineTo(sx+b*Math.cos(a),sy+b*Math.sin(a));else c.moveTo(sx+b*Math.cos(a),sy+b*Math.sin(a))
        }
        c.fill()
      }
    }
    let y=Math.ceil(y0+mapH*sc)+33;
    if(!only){
      box(margin,y,inner,92,'#edf4ff',18);
      text('蓝线下一段  ·  虚线后续  ·  以现场通行为准',margin+24,y+25,28,blue,inner-48,700);
      text(v.summary,margin+24,y+65,28,navy,inner-48);y+=103
    }
    return y
  }
  function index(c,v,chunk,y,columns,draw){
    const {text,box,badge}=draw;
    const {only,keys,nextKey}=v;
    const gap=24,w=(inner-gap*(columns-1))/columns;
    text('摊位索引',margin,y+39,37,navy,236,800);
    text('按字母找图中圆点  ·  相邻或同片区摊位共用一个圆点',margin+202,y+40,29,muted,inner-210,500);
    y+=81;
    chunk.forEach(({g,a,order},i)=>{
      const xx=margin+i%columns*(w+gap),yy=y+Math.floor(i/columns)*106;
      const k=keys.get(g.booth),tone=only?jade:k===nextKey?blue:rose;
      box(xx,yy,w,98,'#f1f5fa',17);
      if(k)badge(k,xx+46,yy+49,31,tone);
      else text('待标',xx+47,yy+50,26,muted,82,700,'center');
      const col=columns===1?517:315;
      text(g.booth,xx+98,yy+30,37,navy,col-111,800);
      const hall=g.pos?Journey.hall(g):'待定位';
      const detail=columns===1?hall:(g.pos?.zone?g.pos.zone+' 区':g.pos?.level||'待定位');
      text((order?'第 '+order+' 站 · ':'')+detail,xx+99,yy+72,24,muted,col-106,550);
      const max=w-col-20;
      text(a.title,xx+col,yy+30,33,navy,max,660);
      const labels=[!only&&g.slot?g.slot.arrive+'–'+g.slot.end:'',a.must?'必买':'',a.urgent?'限量':'',a.price!=null?'¥'+format(a.price):'',
        !only&&g.deferred?'回访':'',!only&&g.passageNote||'',a.circle||'',a.heat!=null?'热度 '+a.heat:''];
      text(labels.filter(Boolean).join(' · '),xx+col,yy+72,26,a.must?rose:muted,max,500)
    });
    return y+Math.ceil(chunk.length/columns)*106
  }
  async function paint(v,img,i){
    const chunk=v.sheets[i],columns=chunk.length<=12?1:2;
    const more=i?0:Math.ceil(v.mapH*v.sc)+33+(v.only?0:103);
    const notes=i?[]:v.notes;
    const cn=document.createElement('canvas');
    cn.width=width;
    cn.height=178+more+81+Math.ceil(chunk.length/columns)*106+(notes.length?212:0)+75;
    try{
      const c=cn.getContext('2d'),draw=pen(c),{text,box}=draw;
      box(0,0,width,cn.height,'white');
      box(margin,37,170,64,navy,19);text('CP33',margin+85,71,41,'white',145,800,'center');
      text('逛本地图  ·  '+v.label,margin+196,70,46,navy,710,800);
      text(v.caption,width-margin,69,34,jade,650,700,'right');
      text(v.poster,margin,132,29,muted,720,600);
      text('已标 '+v.placed+' 摊'+(v.unplaced?'  ·  待定位 '+v.unplaced+' 摊':'')+'  ·  共 '+v.total+' 件',
        width-margin,132,31,muted,816,600,'right');
      let y=index(c,v,chunk,i?178:map(c,v,img,draw),columns,draw);
      if(notes.length){
        box(margin,y+10,inner,193,'#eff9f7',16);
        notes.slice(0,4).forEach((line,n)=>text(line,margin+24,y+40+44*n,n?26:29,n?navy:jade,inner-48,n?500:700));
        y+=212
      }
      text('图中位置按片区示意，具体摊位以现场为准。',margin,y+32,26,muted);
      text((i+1)+' / '+v.sheets.length,width-margin,y+32,29,muted,230,650,'right');
      const blob=await new Promise(resolve=>cn.toBlob(resolve,'image/png'));
      if(!blob)throw Error('png');
      return blob
    }finally{
      // Release large canvases between pages on memory-constrained phones.
      cn.width=cn.height=1
    }
  }
  let busy=false;
  async function save(only=!!S.boothsOnly){
    if(busy)return;
    const btn=$('inner').querySelector(only?'[data-do=boothPng]':'[data-do=png]');
    if(btn)btn.disabled=true;
    busy=true;
    try{
      if(!only&&(!start||!trip.length))return error('请先确认路线起点，或保存摊位图。');
      const data=capture(only);
      if(!data.total)return error('没有待逛展品。');
      const img=new Image();img.src=data.source;await img.decode();
      const name='逛本地图-'+data.label;
      if(phoneWidth())return await OfflineTools.images(data.sheets.length,name,i=>paint(data,img,i));
      if(data.sheets.length===1)download(await paint(data,img,0),name+'.png');
      else{
        const files={};
        for(let i=0;i<data.sheets.length;i++){
          const blob=await paint(data,img,i);
          files[name+'-'+String(i+1).padStart(2,'0')+'.png']=new Uint8Array(await blob.arrayBuffer())
        }
        download(new Blob([fflate.zipSync(files,{level:0})],{type:'application/zip'}),name+'.zip')
      }
      close()
    }catch{error('当前浏览器无法生成图片，请改用文字清单。')}
    finally{busy=false;if(btn)btn.disabled=false}
  }
  return Object.freeze({save,entries,place,pages})
})();
