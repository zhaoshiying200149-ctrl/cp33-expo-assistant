'use strict';
// All rectangles use [x,y,width,height] in the decoded screenshot, before
// any review-thumbnail resampling. Nothing here depends on a saved wishlist.
const WishFields=(()=>{
  const {spans,shape,canvas,raster}=CPPShot;
  const digits='0123456789', halls='壹贰叁肆伍陆柒捌玖';
  const zones='ABCDEFGHIJKLMNOPQRSTUVWXYZ甲乙丙丁戊己庚辛壬癸创企游';
  const bank=new Map();
  const rounded=Math.round;
  // The export uses a different font for Latin and Han. Build a small font
  // bank on first use, including serifs, unlike the bold CPP list reader.
  function templates(ch){
    if(bank.has(ch))return bank.get(ch);
    const refs=[],c=canvas(64,64),g=c.getContext('2d',{willReadFrequently:true});
    const fonts=/[A-Z0-9]/.test(ch)?
      ['24px "Times New Roman",serif','40px "Times New Roman",serif','36px Arial','bold 36px Arial','600 36px system-ui']:
      ['24px "Microsoft YaHei",sans-serif','36px "PingFang SC","Microsoft YaHei",sans-serif','bold 36px sans-serif','36px "SimHei",sans-serif','36px "SimSun",serif'];
    for(const f of fonts){
      g.fillStyle='#fff';g.fillRect(0,0,64,64);g.fillStyle='#000';
      g.font=f;g.fillText(ch,5,47);
      const ref=shape(raster(c,155),0,64,0,64);
      if(ref)refs.push(ref);
    }
    c.width=c.height=0;
    bank.set(ch,refs);return refs;
  }
  function confidence(v,ch){
    if(!v)return 0;
    let best=0;
    for(const ref of templates(ch)){
      const penalty=.16*Math.abs(Math.log(ref.ratio/v.ratio));
      if(1-penalty<=best)continue;
      let sum=0;
      for(let i=0;i<256;i++)sum+=v.v[i]*ref.v[i];
      best=Math.max(best,2*sum/(v.norm+ref.norm)-penalty);
    }
    return best;
  }
  function readGlyph(v,choices){
    let best=0,second=0,ch='?';
    for(const c of choices){
      const score=confidence(v,c);
      if(score>best){ch=c;second=best;best=score}
      else second=Math.max(score,second);
    }
    return {ch:best<.49?'?':ch,weak:best<.64||best-second<.035,score:best};
  }
  function lines(src,x0,x1,y0,y1,gap,min){
    const {width,mask}=src;
    return spans(y1-y0,i=>{
      let count=0;
      for(let j=(y0+i)*width+x0,end=j+x1-x0;j<end;j++)if(mask[j]&&++count>=min)return true;
      return false;
    },gap).map(([a,b])=>[y0+a,y0+b]);
  }
  function columns(src,x0,x1,t,b){
    const {width,mask}=src;
    const profile=new Uint16Array(x1-x0);
    for(let y=t;y<b;y++)for(let x=x0;x<x1;x++)profile[x-x0]+=mask[y*width+x];
    return spans(profile.length,i=>profile[i]>0,0).map(([i,j])=>[i+x0,j+x0]);
  }
  // Find the lowest-ink boundary when downsampling joined adjacent glyphs.
  function boundary(src,t,b,target,radius){
    let point=rounded(target),best=Infinity;
    for(let x=Math.max(1,Math.ceil(target-radius));x<=Math.min(src.width-1,target+radius);x++){
      let score=.62*Math.abs(target-x);
      for(let y=t;y<b;y++)score+=src.mask[y*src.width+x]+src.mask[y*src.width+x-1];
      if(score<best){best=score;point=x}
    }
    return point;
  }
  function numbers(src,left,right,t,b,em){
    const cols=columns(src,left,right,t,b),out=[];
    for(const [a,z] of cols){
      const n=z-a<.64*em?1:Math.max(2,rounded((z-a)/(.5*em)));
      let x=a;
      for(let i=1;i<=n;i++){
        const end=i===n?z:boundary(src,t,b,a+(z-a)*i/n,.105*em);
        out.push(readGlyph(shape(src,x,end,t,b),digits));
        x=end;
      }
    }
    return out;
  }
  function heatValue(src,left,right,t,b,em){
    const list=numbers(src,left,right,t,b,em);
    if(!list.length||list.length>8||list.some(d=>d.ch==='?'))return {heat:null,weak:true};
    return {heat:Number(list.map(d=>d.ch).join('')),weak:list.some(d=>d.weak)};
  }
  function boothValue(src,left,right,t,b,em){
    const spans=columns(src,left,right,t,b);
    if(!spans.length)return null;
    const x=spans[0][0];
    const latin=spans[0][1]-x<.83*em&&confidence(shape(src,x,spans[0][1],t,b),'C')>.66;
    const first=latin?spans[0][1]:boundary(src,t,b,x+.95*em,.12*em);
    const hall=latin?{ch:'C'}:readGlyph(shape(src,x,first,t,b),halls+'创企');
    const parts=[hall];
    let start=first;
    if(hall.ch==='C'||hall.ch==='创'||hall.ch==='企'){
      const rest=columns(src,first,right,t,b);
      if(!rest.length)return null;
      if(hall.ch==='C'){
        for(let i=0;i<2;i++){
          const group=columns(src,start,right,t,b)[0];if(!group)return null;
          const end=group[1]-group[0]>.9*em?
            boundary(src,t,b,group[0]+em*(i ? .69 : .55),.135*em):group[1];
          parts.push(readGlyph(shape(src,group[0],end,t,b),i?'SABG':'P'));
          start=end;
        }
      }else{
        const end=boundary(src,t,b,rest[0][0]+.95*em,.12*em);
        const suffix=hall.ch==='创'?'摊':'业';
        const height=lines(src,first,end,t,b,2,1)[0];
        if(height&&height[1]-height[0]>.77*em&&confidence(shape(src,first,end,t,b),suffix)>.60){
          parts.push({ch:suffix});start=end;
        }
      }
    }else{
      const rest=columns(src,first,right,t,b);
      if(!rest.length)return null;
      const [a,z]=rest[0];
      let end=z;
      if(z-a>em*1.02)end=boundary(src,t,b,a+.715*em,.22*em);
      else if(z-a<.68*em&&rest.length>1&&rest[1][1]-a<1.02*em){
        const ink=lines(src,a,z,t,b,2,1)[0];
        if(ink&&ink[1]-ink[0]>.8*em)end=rest[1][1];
      }
      const zone=readGlyph(shape(src,a,end,t,b),zones);
      parts.push(zone);start=end;
    }
    const rest=columns(src,start,right,t,b);
    if(!rest.length)return null;
    // A repeated hall or text cut off by the next cell is not another
    // number. Preserve only the fully visible first code for manual review.
    let truncated=false,end=right;
    for(let i=1;i<rest.length;i++){
      const [a,z]=rest[i];
      if(z-a>em*.78&&readGlyph(shape(src,a,z,t,b),halls).score>.55){
        truncated=true;end=a;break;
      }
    }
    const suffix=numbers(src,start,end,t,b,em);
    if(!suffix.length||suffix.length>5)return null;
    parts.push(...suffix);
    const booth=parts.map(p=>p.ch).join('');
    return {booth,truncated,uncertain:truncated||em<19||parts.some(p=>p.weak)||/[?IQO己]/.test(booth)};
  }
  function label(src,text,x0,x1,t,b){
    const em=(x1-x0)/text.length;
    let score=0;
    for(let i=0;i<text.length;i++){
      score+=confidence(shape(src,rounded(x0+em*i),rounded(x0+em*(i+1)),t,b),text[i]);
    }
    return score/text.length;
  }
  // Only reject another event when both its prefix and its two numerals
  // are legible. Cropped headers and uncertain glyphs stay reviewable.
  function checkEvent(src,left,right,t,b){
    const cols=columns(src,left,right,t,b);
    if(cols.length<8)return false;
    const prefix='COMICUP',glyph=([x,z])=>shape(src,x,z,t,b);
    // Some serif fonts put the adjacent bases of U and P in one run.
    if(cols[5][1]-cols[5][0]>1.5*(cols[0][1]-cols[0][0])){
      const [x,z]=cols[5],cut=boundary(src,t,b,x+(z-x)*.55,(z-x)*.12);
      cols.splice(5,1,[x,cut],[cut,z]);
    }
    if(cols.length<9)return false;
    let score=0;
    for(let i=0;i<7;i++)score+=confidence(glyph(cols[i]),prefix[i]);
    if(score/7<.73)return false;
    const values=cols.slice(7,9).map(c=>readGlyph(glyph(c),digits));
    if(values.some(d=>d.score<.70))return false;
    const code=values.map(d=>d.ch).join('');
    if(code==='33')return true;
    if(values.some(d=>d.weak&&d.ch!=='3'))return false;
    throw Error('截图显示 COMICUP '+code+'，请换成 COMICUP 33 截图');
  }
  const mid=span=>rounded((span[0]+span[1]-1)/2);
  // The worksheet can sit anywhere inside a screenshot. Detect horizontal
  // and vertical grid rulings; use their intersections instead of slicing
  // the screen into fixed percentages. Allow variable-height data rows.
  function table(src,raw){
    const {width:w,height:h}=src;
    const grey=i=>raw[4*i+1]>183&&raw[4*i+1]<238&&Math.abs(raw[4*i]-raw[4*i+2])<27;
    const bars=spans(h,y=>{
      let n=0;
      for(let j=y*w,end=j+w;j<end;j+=2)if(grey(j)&&++n>w*.18)return true;
      return false;
    },0).filter(([a,b])=>b-a<=Math.max(5,w*.009));
    const groups=[];
    for(const bar of bars){
      const list=groups[groups.length-1],step=list?mid(bar)-mid(list[list.length-1]):0;
      if(!list||step<11||step>w*.12)groups.push([bar]);
      else list.push(bar);
    }
    for(const linesY of groups){
      if(linesY.length<3)continue;
      const y0=mid(linesY[0]),y1=mid(linesY[linesY.length-1]);
      const xs=spans(w,x=>{
        let n=0;
        for(let y=y0;y<y1;y++)if(grey(y*w+x)&&++n>(y1-y0)*.68)return true;
        return false;
      },0).filter(([a,b])=>b-a<=Math.max(5,w*.009)).map(mid);
      if(xs.length<8||xs.slice(1,8).some((x,i)=>x-xs[i]<12))continue;
      const rows=[];
      let headerEm=0,eventUncertain=true;
      for(let i=0;i<linesY.length-1;i++){
        const a=mid(linesY[i]),z=mid(linesY[i+1]),t=linesY[i][1],b=linesY[i+1][0];
        const cols=columns(src,xs[0]+2,xs[1]-2,t,b);
        if(!headerEm){
          if(!cols.length||i>5)continue;
          const first=cols[0][0],end=cols[cols.length-1][1],em=(end-first)/3;
          if(em<.46*(z-a)||em>.88*(z-a)||label(src,'摊位号',first,end,t,b)<.59)continue;
          const heat=columns(src,xs[3]+2,xs[4]-2,t,b);
          if(heat.length<1||label(src,'热度',heat[0][0],heat[heat.length-1][1],t,b)<.56)continue;
          const circle=columns(src,xs[6]+2,xs[7]-2,t,b);
          if(!circle.length||label(src,'社团名称',circle[0][0],circle[circle.length-1][1],t,b)<.55)continue;
          for(let n=0;n<i;n++)if(checkEvent(src,xs[0]+2,xs[2]-2,linesY[n][1],linesY[n+1][0])){
            eventUncertain=false;break;
          }
          headerEm=em;continue;
        }
        if(!cols.length)continue;
        const text=lines(src,xs[0]+2,xs[1]-2,t,b,2,1)[0];
        if(!text)continue;
        const measured=(text[1]-text[0])*1.085;
        const em=measured<headerEm*.85||measured>headerEm*1.19?headerEm:measured;
        const val=boothValue(src,xs[0]+2,xs[1]-2,t,b,em)||{booth:'',uncertain:true};
        const heat=heatValue(src,xs[3]+2,xs[4]-2,t,b,headerEm);
        rows.push(Object.assign(val,{eventUncertain,heat:heat.heat,heatUncertain:heat.weak,
          nameRect:[xs[6]+4,t,w-xs[6]-4,b-t],nameEm:em,
          rowRect:[xs[0],a,w-xs[0],z-a],heatRect:[xs[3]+2,t,xs[4]-xs[3]-4,b-t],
          titleRect:[xs[1]+2,t,xs[2]-xs[1]-4,b-t]}));
      }
      if(rows.length)return {kind:'table',rows};
    }
    return null;
  }
  // Gold badge in CPP artwork. Require the white 总热度 prefix before
  // accepting any digits, so battery, time and date cannot become a heat.
  function badge(src,raw,top){
    const {width:w}=src,x0=rounded(w*.44),x1=rounded(w*.99);
    const gold=j=>{
      const r=raw[j],g=raw[j+1],b=raw[j+2];
      return r>210&&g>174&&g<236&&b>100&&b<190&&r-g>8&&r-g<57&&g-b>37&&g-b<88;
    };
    const bands=spans(top,y=>{
      let count=0;
      for(let x=x0;x<x1;x+=2)if(gold(4*(y*w+x))&&++count>w*.044)return true;
      return false;
    },Math.max(1,rounded(w*.003)));
    for(const [u,v] of bands){
      const h=v-u;
      if(h<w*.033||h>w*.102)continue;
      const cells=spans(x1-x0,x=>{
        let n=0;
        for(let y=u;y<v;y++)if(gold(4*(y*w+x+x0))&&++n>h*.23)return true;
        return false;
      },rounded(h*.23));
      for(const [i,j] of cells){
        const l=x0+i,r=x0+j,width=r-l;
        if(width<2.28*h||width>6.5*h)continue;
        const mask=new Uint8Array(width*h),text={mask,width,height:h};
        for(let y=0;y<h;y++)for(let x=0;x<width;x++){
          const p=((y+u)*w+x+l)*4;
          if(raw[p]>235&&raw[p+1]>234&&raw[p+2]>207)mask[y*width+x]=1;
        }
        const lo=rounded(h*.28),hi=width-lo;
        const rows=lines(text,lo,hi,rounded(h*.14),rounded(h*.86),1,2);
        if(rows.length!==1)continue;
        const [a,b]=rows[0],em=(b-a)*1.095;
        const cols=columns(text,lo,hi,a,b);
        if(cols.length<4||cols[0][0]+3*em>hi)continue;
        const left=cols[0][0],start=boundary(text,a,b,left+3.16*em,.18*em);
        const prefixEnd=cols.filter(pair=>pair[1]<=start).pop();
        if(!prefixEnd||label(text,'总热度',left,prefixEnd[1],a,b)<.79)continue;
        const heat=heatValue(text,start,hi,a,b,em);
        return {heat:heat.heat,weak:heat.weak,heatRect:[l,u,width,h]};
      }
    }
    return {heat:null,weak:true,heatRect:null};
  }
  function detail(src,raw){
    const {width:w,height:h}=src;
    const x0=rounded(w*.54),x1=rounded(w*.965);
    const groups=lines(src,x0,x1,0,h,rounded(w*.002),Math.max(1,rounded(w*.002)));
    for(let i=1;i<groups.length;i++){
      const [a,b]=groups[i-1],[t,z]=groups[i],s=b-a;
      if(s<Math.max(10,w*.018)||s>w*.052||z-t<s*.8||z-t>s*1.2||t-b<s*.27||t-b>s*1.7)continue;
      const cols=columns(src,x0,x1,a,b),next=columns(src,x0,x1,t,z);
      if(cols.length<4||next.length<3||Math.abs(cols[0][0]-next[0][0])>.22*s)continue;
      const x=cols[0][0];
      const colon=cols.find(([l,r])=>l-x>2.94*s&&r-x<3.86*s&&r-l<.28*s);
      if(!colon||!next.some(([l,r])=>Math.abs(l-colon[0])<.14*s&&r-l<.28*s))continue;
      const em=Math.min(s*1.08,(colon[1]-x)/3.26);
      if(x+4*em>x1||label(src,'摊位号',x,x+3*em,a,b)<.62||label(src,'摊位名',x,x+3*em,t,z)<.62)continue;
      const eventUncertain=!checkEvent(src,rounded(.08*w),rounded(.52*w),Math.max(0,a-rounded(.38*s)),rounded((b+t)/2));
      const nameStart=next.find(c=>c[0]-x>3.63*em);
      const start=rounded(Math.min(x+3.89*em,nameStart?nameStart[0]-.1*em:x1)),pad=rounded(s*.2);
      const val=boothValue(src,start,x1,a,b,em)||{booth:'',uncertain:true};
      const heat=badge(src,raw,a);
      let titleRect=null;
      if(heat.heatRect){
        const from=heat.heatRect[1]+heat.heatRect[3],left=rounded(w*.027),right=rounded(w*.973);
        const headings=lines(src,left,right,from,Math.min(a,from+rounded(w*.32)),2,3);
        for(const [u,v] of headings){
          if(u-from<s||v-u<s*1.1||v-u>s*2.4)continue;
          const title=columns(src,left,right,u,v);
          if(title.length<3||title[0][0]>w*.12)continue;
          titleRect=[left,u-pad,right-left,v-u+2*pad];break;
        }
      }
      const y=Math.max(0,a-pad);
      return {kind:'detail',rows:[Object.assign(val,{eventUncertain,heat:heat.heat,heatRect:heat.heatRect,
        heatUncertain:heat.weak,nameEm:em,nameRect:[start,t-pad,x1-start,Math.min(h,z+pad)-t+pad],
        rowRect:[x-pad,y,x1-x+pad,Math.min(h,z+pad)-y],titleRect})]};
    }
    return null;
  }
  function scan(c){
    const raw=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    const src=raster(c,175,raw);
    return table(src,raw)||detail(src,raw);
  }
  return {scan};
})();
