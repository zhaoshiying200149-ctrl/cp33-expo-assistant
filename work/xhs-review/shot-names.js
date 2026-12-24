'use strict';
// Optional title suggestions. Only the glyphs from the heading are read.
// Build common Han templates in small batches on demand in the device's fonts.
// No model download or recognition service. Discard with the review dialog.
const WishNames=(()=>{
  const {canvas,raster,shape,spans}=CPPShot;
  const yieldFrame=()=>new Promise(r=>setTimeout(r,8));
  const latin='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!:?&+-/|#()[]《》【】「」『』（）';
  const font='bold 41px "PingFang SC","Microsoft YaHei",sans-serif';
  // A blurred grid alone can confuse similar radicals. Compare how many
  // separate strokes a line crosses in each eighth of the original glyph.
  function crossings(src,x0,x1,y0,y1){
    const {width,mask}=src;
    let l=x1,r=x0,t=y1,b=y0;
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(mask[y*width+x]){
      l=Math.min(l,x);r=Math.max(r,x+1);t=Math.min(t,y);b=Math.max(b,y+1);
    }
    const result=new Float32Array(16);
    for(let axis=0;axis<2;axis++)for(let k=0;k<8;k++){
      const start=axis?t:l,length=axis?b-t:r-l;
      const lo=Math.round(start+k*length/8),hi=Math.round(start+(k+1)*length/8);
      let total=0;
      for(let j=lo;j<hi;j++){
        let prev=0;
        for(let i=axis?l:t;i<(axis?r:b);i++){
          const on=mask[axis?j*width+i:i*width+j];
          if(on&&!prev)total++;
          prev=on;
        }
      }
      result[axis*8+k]=total/Math.max(1,hi-lo);
    }
    return result;
  }
  function split(c,raw,lines){
    const width=c.width,x0=Math.floor(width*.243),x1=Math.floor(width*.903);
    const em=(lines[0][1]-lines[0][0])*1.07,parts=[];
    for(const [y,z] of lines){
      const height=z-y,mask=new Uint8Array(width*height);
      for(let j=0;j<height;j++)for(let x=x0;x<x1;x++)mask[j*width+x]=+(raw[((y+j)*width+x)*4+1]<150);
      const src={width,height,mask};
      const groups=spans(x1,x=>{
        for(let j=0;j<height;j++)if(mask[j*width+x])return true;
        return false;
      },0);
      let last=-1;
      for(let i=0;i<groups.length;i++){
        let [a,b]=groups[i];
        // Join disconnected left and right radicals if they fit a single cell.
        while(i+1<groups.length&&b-a<.74*em&&groups[i+1][1]-a<1.015*em&&
              groups[i+1][1]-a>.65*em&&groups[i+1][0]-b<.19*em){
          // A digit next to a closing bracket can also fit a square.
          let full=false;
          for(let x=a;x<b;x++)if(mask[x]||mask[width+x]||mask[width*2+x]){full=true;break}
          if(!full&&groups[i+1][0]-b>.065*em)break;
          b=groups[++i][1];
        }
        let top=height,bot=0;
        for(let j=0;j<height;j++)for(let x=a;x<b;x++)if(mask[j*width+x]){
          top=Math.min(top,j);bot=Math.max(bot,j+1);
        }
        const w=(b-a)/em,h=(bot-top)/em,mid=(top+bot)/2/em;
        // The two-character type label is separated by a centered dot.
        if(y===lines[0][0]&&parts.length>=2&&parts.length<=4&&w<.26&&h<.26&&
           mid>.3&&mid<.64&&(a-groups[0][0])/em>1.75&&(a-groups[0][0])/em<2.73){
          parts.length=0;last=-1;continue;
        }
        const ink=shape(src,a,b,top,bot);
        if(!ink)continue;
        if(height>=29)ink.crossings=crossings(src,a,b,top,bot);
        parts.push({ink,w,h,mid,gap:last<0?0:(a-last)/em});
        last=b;
      }
    }
    return parts.length&&parts.length<=90?parts:null;
  }
  function ref(src,x,y){
    return shape(src,x,x+41,y,y+48);
  }
  async function prepare(active,tick){
    // GB2312 levels 1 and 2, using the WebView's built-in character mapping.
    const decoder=new TextDecoder('gb18030');
    const han=[],small=[],c=canvas(840,960),g=c.getContext('2d',{willReadFrequently:true});
    const clear=()=>{
      g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
      g.fillStyle='#333';g.font=font;
    };
    try{
      if(decoder.decode(new Uint8Array([176,161]))!=='啊')throw Error();
      for(let base=0;base<72*94;base+=400){
        if(!active())return null;
        tick(Math.round(base/67.68));
        await yieldFrame();if(!active())return null;
        const n=Math.min(400,72*94-base),bytes=new Uint8Array(2*n);
        for(let j=0;j<n;j++){bytes[2*j]=176+Math.floor((base+j)/94);bytes[2*j+1]=161+(base+j)%94}
        clear();
        const chars=decoder.decode(bytes);
        for(let j=0;j<n;j+=20){
          const text=chars.slice(j,j+20),y=Math.floor(j/20)*48+39;
          if(Math.abs(g.measureText(text).width-41*text.length)<.5)g.fillText(text,3,y);
          else for(let k=0;k<text.length;k++)g.fillText(text[k],3+41*k,y);
        }
        const src=raster(c,150);
        for(let j=0;j<n;j++){
          const ch=chars[j];
          if(!/[\u4e00-\u9fff]/.test(ch))continue;
          const x=3+(j%20)*41,y=Math.floor(j/20)*48;
          const v=ref(src,x,y);
          if(v){v.crossings=crossings(src,x,x+41,y,y+48);han.push({ch,v})}
        }
      }
      for(const f of [font,'bold 41px Arial']){
        clear();g.font=f;
        for(let j=0;j<latin.length;j++)g.fillText(latin[j],3+(j%20)*41,Math.floor(j/20)*48+39);
        const src=raster(c,150);
        for(let j=0;j<latin.length;j++){
          const v=ref(src,3+(j%20)*41,Math.floor(j/20)*48);
          if(v)small.push({ch:latin[j],v});
        }
      }
      return {han,small};
    }finally{c.width=c.height=0}
  }
  function identify(part,bank){
    const {ink,w,h,mid}=part;
    if(h<.36&&w<.31)return mid<.62?'·':h>.22?'，':w>.2?'。':'.';
    if(h<.22&&w>.64)return '一';
    let best=0,choice='';
    function look(refs,category){
      for(let n=0;n<refs.length;n++){
        const {ch,v}=refs[n];
        const ratio=ink.ratio/v.ratio;
        if(ratio<.55||ratio>1.85)continue;
        let p=0;
        for(let j=0;j<256;j++)p+=v.v[j]*ink.v[j];
        let score=2*p/(ink.norm+v.norm)-.14*Math.abs(Math.log(ratio));
        if(category==='small'){
          if(/[a-z]/.test(ch)&&!/[bdfghjklpqty]/.test(ch)&&h>.67)score-=.1;
          if(/[pgqy]/.test(ch)&&mid<.52)score-=.10;
          if(/[A-Z]/.test(ch)&&mid>.55)score-=.10;
          if(/[A-Z0-9]/.test(ch)&&h<.64)score-=.11;
          if(/[《》【】「」『』（）]/.test(ch)&&h<.82)score-=.14;
          if(w>.76&&h>.84)score-=.07;
        }else{
          if(n>=3755)score-=.012;
          if(score<.74||score<best)continue;
          if(ink.crossings){
            let d=0;
            for(let j=0;j<16;j++)d+=Math.abs(v.crossings[j]-ink.crossings[j]);
            score-=.033*Math.max(0,d-3.5);
          }
        }
        if(score>best){choice=ch;best=score}
      }
    }
    if(w>.59&&h>.46)look(bank.han,'han');
    if(w<.88||h<.83)look(bank.small,'small');
    return best>=.73?choice:'□';
  }
  function read(parts,bank){
    let text='';
    for(const p of parts){
      let ch=identify(p,bank);
      if(ch===']'&&text.lastIndexOf('【')>Math.max(text.lastIndexOf('】'),text.lastIndexOf('[')))ch='】';
      if(p.gap>.29&&/[a-zA-Z0-9]$/.test(text)&&/[a-zA-Z0-9]/.test(ch))text+=' ';
      text+=ch;
    }
    return text.includes('□')?'':text;
  }
  return {split,prepare,read};
})();
