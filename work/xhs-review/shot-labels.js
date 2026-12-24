'use strict';
// On-device suggestions for a single value, never for a whole screenshot.
// The reader has already found the name column or the 摊位名 label.
const WishLabels=(()=>{
  const {canvas,spans,raster,shape}=CPPShot;
  const wait=()=>new Promise(resolve=>setTimeout(resolve,5));
  const letters="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.&'()!";
  // Count enclosed spaces in each side of a glyph. In small fonts this
  // helps separate e/c, h/b and Chinese radicals with similar outlines.
  const sessions=new WeakMap();
  const pending=new Int32Array(4800),visited=new Uint8Array(4800);
  function counters(src,x0,y0,w,h){
    if(w*h>pending.length)return -1;
    visited.fill(0,0,w*h);
    const {mask,width}=src;
    let left=0,right=0;
    for(let i=0;i<h*w;i++){
      if(visited[i])continue;
      const x=i%w,y=Math.floor(i/w);
      if(mask[(y0+y)*width+x0+x])continue;
      let n=1,closed=true,sx=0;
      pending[0]=i;visited[i]=1;
      for(let j=0;j<n;j++){
        const u=pending[j],a=u%w,b=Math.floor(u/w);
        if(!a||a===w-1||!b||b===h-1)closed=false;
        sx+=a;
        const off=(b+y0)*width+x0+a;
        if(a&&!visited[u-1]&&!mask[off-1]){visited[u-1]=1;pending[n++]=u-1}
        if(a+1<w&&!visited[u+1]&&!mask[off+1]){visited[u+1]=1;pending[n++]=u+1}
        if(b&&!visited[u-w]&&!mask[off-width]){visited[u-w]=1;pending[n++]=u-w}
        if(b+1<h&&!visited[u+w]&&!mask[off+width]){visited[u+w]=1;pending[n++]=u+w}
      }
      if(closed&&n>=Math.max(2,w*h*.005)){
        if(sx/n<w*.4)left++;else right++;
      }
    }
    return left*32+right;
  }
  function vector(src,a,b,t,z){
    const {width,mask,pixels}=src;
    let x0=b,x1=a,y0=z,y1=t;
    for(let y=t;y<z;y++)for(let x=a;x<b;x++)if(mask[y*width+x]){
      x0=Math.min(x,x0);x1=Math.max(x+1,x1);y0=Math.min(y,y0);y1=Math.max(y+1,y1);
    }
    if(x1<=x0||y1<=y0)return null;
    const w=x1-x0,h=y1-y0,grid=new Float32Array(256);
    // Accumulate gray coverage so that thin strokes, e.g. in a 20px table,
    // don't blink out when a subpixel shift changes the binary mask.
    const edges=new Float32Array(6*6*8);
    let area=0;
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
      const p=Math.max(0,215-pixels[(y*width+x)*4+1]);
      const pos=(y*width+x)*4+1;
      const gx=(x>x0?pixels[pos-4]:255)-(x+1<x1?pixels[pos+4]:255);
      const gy=(y>y0?pixels[pos-width*4]:255)-(y+1<y1?pixels[pos+width*4]:255);
      if(Math.abs(gx)+Math.abs(gy)>80){
        const i=Math.min(5,Math.floor(6*(x-x0+.5)/w));
        const j=Math.min(5,Math.floor(6*(y-y0+.5)/h));
        const o=(j*6+i)*8;
        const ax=Math.abs(gx),ay=Math.abs(gy),diagonal=Math.min(ax,ay);
        edges[o+(gx<0?0:1)]+=ax-diagonal;edges[o+(gy<0?2:3)]+=ay-diagonal;
        edges[o+4+(gx<0?2:0)+(gy<0?1:0)]+=diagonal*1.414;
      }
      if(!p)continue;
      area+=p;
      const u=(x-x0+.5)*16/w-.5,v=(y-y0+.5)*16/h-.5;
      const i=Math.floor(u),j=Math.floor(v),dx=u-i,dy=v-j;
      const l=Math.max(0,i),r=Math.min(15,i+1),top=16*Math.max(0,j),bot=16*Math.min(15,j+1);
      grid[top+l]+=p*(1-dx)*(1-dy);grid[bot+l]+=p*(1-dx)*dy;
      grid[top+r]+=p*dx*(1-dy);grid[bot+r]+=p*dx*dy;
    }
    const binary=shape(src,a,b,t,z).v,strokes=new Float32Array(16);
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(mask[y*width+x]){
      if(x===x0||!mask[y*width+x-1])strokes[Math.floor((y-y0+.5)*8/h)]+=8/h;
      if(y===y0||!mask[(y-1)*width+x])strokes[Math.floor((x-x0+.5)*8/w)+8]+=8/w;
    }
    const bands=new Uint8Array(8);
    for(let i=0;i<4;i++){
      let across=0,down=0;
      for(let y=y0+Math.floor(h*i/4);y<y0+Math.floor(h*(i+1)/4);y++){
        let n=0;
        for(let x=x0;x<x1;x++)if(mask[y*width+x]&&(x===x0||!mask[y*width+x-1]))n++;
        across=Math.max(across,n);
      }
      for(let x=x0+Math.floor(w*i/4);x<x0+Math.floor(w*(i+1)/4);x++){
        let n=0;
        for(let y=y0;y<y1;y++)if(mask[y*width+x]&&(y===y0||!mask[(y-1)*width+x]))n++;
        down=Math.max(down,n);
      }
      bands[i]=across;bands[i+4]=down;
    }
    let sum=0;
    const f=256/(w*h*215);
    for(let i=0;i<256;i++){
      const q=binary[i]*4+(i%16?binary[i-1]:0)+(i%16<15?binary[i+1]:0)+(i>=16?binary[i-16]:0)+(i<240?binary[i+16]:0);
      grid[i]=q+grid[i]*f*(w<19?1:5);sum+=grid[i]*grid[i];
    }
    const scale=1/Math.sqrt(sum||1);
    for(let k=0;k<256;k++)grid[k]*=scale;
    let norm=0;
    for(let i=0;i<edges.length;i++)norm+=edges[i]*edges[i];
    const strength=1/Math.sqrt(norm||1);
    for(let i=0;i<edges.length;i++)edges[i]*=strength;
    // Distance to the nearest stroke, using 1-pixel neighbourhoods.
    const near=new Float32Array(256);
    for(let k=0;k<256;k++){
      near[k]=Math.max(grid[k],.95*Math.max(k%16?grid[k-1]:0,k%16<15?grid[k+1]:0,k>15?grid[k-16]:0,k<240?grid[k+16]:0));
    }
    return {grid,near,edges,strokes,bands,holes:counters(src,x0,y0,w,h),ratio:Math.log(w/h),density:area/(w*h*215)};
  }
  async function bank(active,tick){
    // Generate only while the review is active. No name dictionary or
    // external lookup. 400 cells per frame bounds temporary pixel buffers.
    const dec=new TextDecoder('gb18030'),han=[],latin=[];
    const c=canvas(900,960),ctx=c.getContext('2d',{willReadFrequently:true});
    function render(chars,font,refs){
      ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
      ctx.font=font;ctx.fillStyle='#000';
      for(let i=0;i<chars.length;i++){
        ctx.fillText(chars[i],2+i%20*45,Math.floor(i/20)*48+39);
      }
      const pixels=ctx.getImageData(0,0,c.width,c.height).data,src=raster(c,146,pixels);
      src.pixels=pixels;
      for(let i=0;i<chars.length;i++){
        const x=i%20*45,y=Math.floor(i/20)*48;
        const ref=vector(src,x,x+45,y,y+48);
        if(ref)refs.push({ch:chars[i],...ref});
      }
    }
    try{
      for(const family of ['"Times New Roman",serif','Arial,sans-serif'])for(const size of [24,40])render(letters,size+'px '+family,latin);
      for(let j=0;j<72*94;j+=400){
        tick(Math.round(50*j/(72*94)));await wait();if(!active())return null;
        const n=Math.min(400,72*94-j),bytes=new Uint8Array(n*2);
        for(let i=0;i<n;i++){bytes[2*i]=176+Math.floor((j+i)/94);bytes[2*i+1]=161+(j+i)%94}
        const chars=dec.decode(bytes).replace(/[^\u4e00-\u9fff]/g,'');
        render(chars,'400 40px "PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif',han);
      }
      return {han,latin};
    }finally{c.width=c.height=0}
  }
  function identify(src,left,right,em,refs){
    let t=src.height,b=0;
    for(let y=0;y<src.height;y++)for(let x=left;x<right;x++)if(src.mask[y*src.width+x]){
      t=Math.min(t,y);b=y+1;
    }
    const h=(b-t)/em,w=(right-left)/em;
    if(h<.19&&w>.7)return {ch:'一',score:1,gap:1};
    if(h<.19&&w>.19&&w<.58)return {ch:'-',score:.95,gap:.5};
    const ink=vector(src,left,right,t,b);
    if(!ink)return {ch:'',score:0,gap:0};
    let score=0,next=0,ch='';
    function look(list,isHan){
      for(let i=0;i<list.length;i++){
        const test=list[i],diff=Math.abs(ink.ratio-test.ratio);
        if(diff>(isHan ? .45 : .85))continue;
        let p=0;
        for(let k=0;k<256;k++)p+=ink.grid[k]*test.grid[k];
        p-=.105*diff;
        if(isHan){
          // Prefer common GB2312 level-one characters for near ties.
          if(i>=3755)p-=.031;
          if(p<score-.18)continue;
          let peaks=0;
          for(let j=0;j<8;j++)peaks+=Math.min(2,Math.abs(test.bands[j]-ink.bands[j]));
          p-=.014*Math.max(0,peaks-2);
          let delta=0;
          for(let j=0;j<16;j++)delta+=Math.min(1.75,Math.abs(test.strokes[j]-ink.strokes[j]));
          p-=.008*Math.max(0,delta-4);
          p-=Math.max(0,Math.abs(ink.density-test.density)-.035)*.46;
          let match=0;
          for(let k=0;k<288;k++)match+=ink.edges[k]*test.edges[k];
          p+=.31*(match-.64);
          if(p<score-.08)continue;
          let loss=0,largest=0,missing=0;
          for(let k=0;k<256;k++){
            const d=Math.max(0,ink.grid[k]-test.near[k],test.grid[k]-ink.near[k]);
            loss+=d*d;largest=Math.max(largest,d);
            if(test.near[k]<.019&&ink.grid[k]>.047||ink.near[k]<.019&&test.grid[k]>.047)missing++;
          }
          p+=.04-.65*loss-.57*largest-.003*Math.min(9,missing);
        }else{
          const short=/[acemnorsuvwxz]/.test(test.ch);
          if(short&&h>.59||!short&&h<.55)p-=.075;
          if(h>.8)p-=.09;
          if(short&&/[ce]/.test(test.ch)){
            let bridge=false;
            for(let y=t+Math.round((b-t)*.3);y<t+(b-t)*.68;y++){
              let width=0;
              for(let x=left;x<right;x++)if(src.pixels[(y*src.width+x)*4+1]<196)width++;
              if(width>.60*(right-left))bridge=true;
            }
            if(bridge!==(test.ch==='e'))p-=.12;
          }
          let match=0;
          for(let k=0;k<288;k++)match+=ink.edges[k]*test.edges[k];
          p+=(w<.24 ? .05 : .26)*(match-.65);
          if(w<.29&&h>.55){
            let dot=false;
            for(let y=t+1;y<b-1;y++){
              let count=0;
              for(let x=left;x<right;x++)if(src.mask[y*src.width+x])count++;
              if(!count)dot=true;
            }
            if(dot&&test.ch==='i'&&h<.8)p=Math.max(.94,p);
            if(dot&&test.ch==='j'&&h<.79)p-=.07;
            if(!dot&&/[ij]/.test(test.ch))p-=.12;
          }
        }
        if(ink.holes>=0&&test.holes>=0&&ink.holes!==test.holes){
          const diff=Math.abs((ink.holes>>5)-(test.holes>>5))+Math.abs((ink.holes&31)-(test.holes&31));
          if(!isHan){
            if(!!ink.holes!==!!test.holes&&!/[ceo]/.test(test.ch))p-=.13;
          }else if(em>=21&&!src.light)p-=((ink.holes>>5)!==(test.holes>>5) ? .083 : .04*Math.min(1.45,diff));
        }
        if(p>score){
          if(test.ch!==ch)next=score;
          score=p;ch=test.ch;
        }else if(test.ch!==ch&&p>next)next=p;
      }
    }
    if(w>.56&&h>.55)look(refs.han,true);
    if(h<.81||w<.7)look(refs.latin,false);
    return {ch,score,gap:score-next};
  }
  function read(ctx,rect,table,refs,nameEm){
    const [x,y,width,height]=rect.map(Math.round);
    const bytes=ctx.getImageData(x,y,width,height).data;
    const src=raster({width,height},table?147:173,bytes);
    src.pixels=bytes;src.light=!table;
    const cols=spans(width,k=>{
      for(let j=0;j<height;j++)if(src.mask[j*width+k])return true;
      return false;
    },0);
    const em=nameEm||height*(table ? .74 : .79);
    if(!Number.isFinite(em)||em<8||cols.length>160)return {circle:'',nameUncertain:true};
    let circle='',uncertain=em<19,last=0;
    for(let i=0;i<cols.length;i++){
      let [a,b]=cols[i];
      if(table&&i===0&&a===0){
        uncertain=true;a=Math.round(em*.09);if(b<=a+1)continue;
      }
      // A name and a preceding cell can overprint one another.
      if(b-a>1.14*em){
        let mid=Math.round(a+em);
        if(b-a<1.5*em&&i>0)mid=Math.round(b-em*.9);
        cols.splice(i+1,0,[mid,b]);b=mid;uncertain=true;
      }
      // Chinese letters share a square advance, but left and right
      // radicals can be disconnected. Latin text has a lower x-height.
      let t=height,z=0;
      for(let j=0;j<height;j++)for(let k=a;k<Math.min(width,a+Math.round(.92*em));k++)if(src.mask[j*width+k]){t=Math.min(t,j);z=j+1}
      if(z-t>.76*em){
        const spanTall=cols.slice(i,i+3).some(([l,r])=>{
          if(r-a>em*1.03)return false;
          let top=height,bottom=0;
          for(let j=0;j<height;j++)for(let k=l;k<r;k++)if(src.mask[j*width+k]){top=Math.min(top,j);bottom=j+1}
          return bottom-top>.75*em;
        });
        while(spanTall&&i+1<cols.length&&b-a<.78*em&&cols[i+1][1]-a<=em*1.015&&cols[i+1][0]-b<.19*em)b=cols[++i][1];
      }
      if(b-a>1.18*em){uncertain=true;continue}
      const {ch,score,gap}=identify(src,a,b,em,refs);
      if(b>=width-1||score<.78||gap<.023)uncertain=true;
      if(circle&&a-last>.207*em&&(/[a-zA-Z0-9]$/.test(circle)||/[a-zA-Z0-9]/.test(ch)))circle+=' ';
      circle+=score<.72?'□':ch;
      last=b;
    }
    // Show unreadable fragments only as hints. Never save placeholder
    // glyphs or guess the part of a name hidden under the preceding column.
    if(circle.includes('□'))return {circle:'',nameUncertain:true,fragment:circle.replace(/□+/g,'…')};
    return {circle,nameUncertain:!circle||uncertain};
  }
  async function fill(c,result,active,tick){
    if(!result.rows.some(r=>r.nameRect))return;
    const ctx=c.getContext('2d'),refs=sessions.get(active)||await bank(active,tick);
    if(!refs||!active())return;
    sessions.set(active,refs);
    for(let i=0;i<result.rows.length;i++){
      if(!active())return;
      const row=result.rows[i];
      if(row.nameRect)Object.assign(row,read(ctx,row.nameRect,result.kind==='table',refs,row.nameEm));
      tick(50+Math.round(50*(i+1)/result.rows.length));
      await wait();
    }
  }
  return {fill,release:active=>sessions.delete(active)};
})();
