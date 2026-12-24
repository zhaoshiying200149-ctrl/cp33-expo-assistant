'use strict';
// On-device reader for the white CPP "想看" list. Font exemplars come
// from the current browser, never from the user's entries or a booth list.
const CPPShot = (() => {
  const halls='壹贰叁肆伍陆柒捌玖', digits='0123456789', zones='ABCDEFGHIJKLMNOPQRSTUVWXYZ甲乙丙丁戊己庚辛壬癸创';
  const exemplars=new Map();
  function canvas(w,h){
    const c=document.createElement('canvas');c.width=w;c.height=h;return c;
  }
  function spans(count,hit,gap){
    const groups=[];
    for(let i=0;i<count;i++)if(hit(i)){
      const last=groups[groups.length-1];
      if(last&&i<=last[1]+gap)last[1]=i+1;
      else groups.push([i,i+1]);
    }
    return groups;
  }
  function raster(c,limit,pixels,buffer){
    const width=c.width,height=c.height;
    const raw=pixels||c.getContext('2d').getImageData(0,0,width,height).data;
    const mask=buffer||new Uint8Array(width*height);
    for(let j=0,i=0;j<mask.length;j++,i+=4)mask[j]=+(raw[i]<limit&&raw[i+1]<limit&&raw[i+2]<limit);
    return {width,height,mask};
  }
  function shape(src,x0,x1,y0,y1){
    const {width,mask}=src;
    let l=x1,r=x0,t=y1,b=y0;
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(mask[y*width+x]){
      if(x<l)l=x;if(x>=r)r=x+1;if(y<t)t=y;if(y>=b)b=y+1;
    }
    if(r<=l||b<=t)return null;
    const w=r-l,h=b-t,N=16,v=new Float32Array(N*N);
    // Integrate cell coverage to compare glyphs with different point sizes.
    for(let j=0;j<N*3;j++){
      const py=t+Math.floor((j+.5)*h/(N*3));
      for(let i=0;i<N*3;i++){
        const px=l+Math.floor((i+.5)*w/(N*3));
        v[Math.floor(j/3)*N+Math.floor(i/3)]+=mask[py*width+px]/9;
      }
    }
    let norm=0;
    for(let k=0;k<v.length;k++)norm+=v[k]*v[k];
    return {v,norm,ratio:w/h};
  }
  function samples(ch){
    if(exemplars.has(ch))return exemplars.get(ch);
    const templates=[],c=canvas(64,64),g=c.getContext('2d',{willReadFrequently:true});
    const fonts=/[A-Z0-9]/.test(ch)?['600 Arial','600 system-ui','bold Roboto','bold Arial']:['500 "PingFang SC", "Microsoft YaHei", sans-serif','600 "Noto Sans SC", sans-serif','bold sans-serif'];
    for(const font of fonts){
      g.fillStyle='#fff';g.fillRect(0,0,64,64);
      g.font=font.replace(' ',' 40px ');g.fillStyle='#000';g.fillText(ch,5,47);
      const ref=shape(raster(c,135),0,64,0,64);
      if(ref)templates.push(ref);
    }
    exemplars.set(ch,templates);return templates;
  }
  function similarity(v,ch){
    if(!v)return 0;
    let best=0;
    for(const ref of samples(ch)){
      let product=0;
      for(let k=0;k<256;k++)product+=v.v[k]*ref.v[k];
      const score=2*product/(ref.norm+v.norm)-.20*Math.abs(Math.log(v.ratio/ref.ratio));
      best=Math.max(best,score);
    }
    return best;
  }
  function classify(v,options){
    const scores=Array.from(options,ch=>[ch,similarity(v,ch)]).sort((a,b)=>b[1]-a[1]);
    const top=scores[0];
    return {ch:top[1]>.53?top[0]:'?',score:top[1],delta:top[1]-scores[1][1]};
  }
  function pass(c,threshold,raw,buffer){
    const src=raster(c,threshold,raw,buffer),{mask,width:w,height:h}=src;
    const x0=Math.floor(w*.243),x1=Math.floor(w*.903);
    const rows=spans(h,y=>{
      let sum=0;
      for(let x=x0;x<x1;x++)if(mask[y*w+x]&&++sum>=Math.max(2,w*.003))return true;
      return false;
    },Math.max(1,Math.floor(w*.002)));
    const out=[];
    for(let n=0;n<rows.length;n++){
      const [y,z]=rows[n],s=z-y;
      if(s<w*.016||s>w*.048||s<10)continue;
      const cols=spans(x1,x=>{
        if(x<x0)return false;
        for(let j=y;j<z;j++)if(mask[j*w+x])return true;
        return false;
      },0);
      if(cols.length<14||cols.length>26||cols[0][0]<w*.265||cols[0][0]>w*.405)continue;
      const glyph=col=>shape(src,col[0],col[1],y,z);
      const chars=cols.map(glyph);
      const prefix='COMICUP';
      let sim=0;
      for(let i=0;i<7;i++)sim+=similarity(chars[i],prefix[i]);
      if(sim/7<.69)continue;
      const event=chars.slice(7,9).map(v=>classify(v,digits));
      if(event.some(v=>v.ch!=='3'||v.score<.68||v.delta<.019))continue;
      const end=cols.length-1;
      if(cols[9][1]-cols[9][0]>.52*s||cols[end][1]-cols[end][0]>.52*s)continue;
      // The left/right components of some Chinese characters are disjoint.
      let i=10;
      const cell=()=>{
        const start=cols[i][0];
        i++;
        while(i<end&&cols[i][1]-start<=1.04*s&&cols[i-1][1]-start<.81*s)i++;
        return glyph([start,cols[i-1][1]]);
      };
      const codes=[classify(cell(),halls)];
      if(i>=end)continue;
      const first=cols[i];
      let zone=chars[i];
      if(first[1]-first[0]<s*.76&&i+1<end&&cols[i+1][0]-first[1]<=s*.075&&cols[i+1][1]-first[0]<=s*1.03)zone=cell();
      else i++;
      codes.push(classify(zone,zones));
      for(;i<end;i++)codes.push(classify(chars[i],digits));
      const booth=codes.map(v=>v.ch).join('');
      const uncertain=s<19||codes.some(v=>v.score<.73||v.delta<.045)||/[IQO己]/.test(booth)||codes.length!==4;
      // Only treat a dark headline followed by a separate original-work
      // line as a title. Never fingerprint just the event label or a cut row.
      const lines=[];
      const headline=idx=>{
        if(idx<0)return false;
        const [a,b]=rows[idx];
        if(a<s*.45||b-a<s*.9||b-a>s*1.62)return false;
        let ink=0;
        for(let j=a;j<b;j++)for(let k=x0;k<x1;k++)if(raw[(j*w+k)*4+1]<84)ink++;
        return ink>.9*s*s;
      };
      if(n>1&&y-rows[n-1][1]<s*1.9&&y-rows[n-1][0]>s*1.4&&
         y-rows[n-2][0]<s*5.5&&y-rows[n-2][0]>s*3.2&&headline(n-2)){
        lines.push(rows[n-2]);
        if(n>2&&lines[0][0]-rows[n-3][1]<.72*s){
          if(y-rows[n-3][0]<s*7.5&&headline(n-3))lines.unshift(rows[n-3]);
          else lines.length=0;
        }
      }
      out.push({booth,uncertain,y,z,lines});
    }
    return out;
  }
  // Measure the text band between the previous two blank gutters. Keep
  // relative x coordinates, including trailing whitespace, to retain title length.
  const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
  const columns=66,bands=6;
  function fingerprintLine(raw,w,top,end){
    let result='',last=-1;
    const left=w*.243,right=w*.903;
    const dx=(right-left)/columns,dy=(end-top)/bands;
    for(let x=0;x<columns;x++){
      let code=0;
      for(let y=0;y<bands;y++){
        const a=left+x*dx,b=top+y*dy;
        let ink=0;
        for(let j=Math.floor(b);j<b+dy;j++){
          const hh=Math.min(j+1,b+dy)-Math.max(j,b);
          for(let k=Math.floor(a);k<a+dx;k++){
            const ww=Math.min(k+1,a+dx)-Math.max(k,a);
            ink+=hh*ww*(255-raw[(j*w+k)*4+1]);
          }
        }
        const value=Math.min(3,Math.round(ink/(dx*dy*48)));
        if(value)last=x;
        code=4*code+value;
        if(y%3===2){result+=alphabet[code];code=0}
      }
    }
    return last>=6?result:'';
  }
  function same(a,b){
    const perLine=columns*2;
    if(!a||!b||typeof a!=='string'||typeof b!=='string'||a.length!==b.length||
       (a.length!==perLine&&a.length!==2*perLine))return false;
    if(a===b)return true;
    // Refuse a localized change even when most of a long title is identical.
    for(let pos=0;pos<a.length;pos+=perLine){
      let diff=0,ink=0,local=0,peak=0;
      const colDiff=[];
      for(let x=0;x<columns;x++){
        let err=0;
        for(let k=0;k<2;k++){
          const i=pos+x*2+k;
          let p=alphabet.indexOf(a[i]),q=alphabet.indexOf(b[i]);
          if(p<0||q<0)return false;
          for(let j=0;j<3;j++){
            err+=Math.abs((p&3)-(q&3));ink+=Math.max(p&3,q&3);p>>=2;q>>=2;
          }
        }
        colDiff.push(err);diff+=err;local+=err-(x>=4?colDiff[x-4]:0);
        if(local>9||err>6)return false;
        peak=Math.max(peak,local);
      }
      // Most of the discrepancy in one short span is likely a different
      // volume/part number. JPEG and resampling noise tends to be dispersed.
      if(!ink||diff>ink*.10||(peak>=3&&peak>=diff*.70))return false;
    }
    return true;
  }
  function clip(c,left,top,right,bottom,maxW){
    const width=Math.min(maxW,right-left),height=Math.max(1,Math.round((bottom-top)*width/(right-left)));
    const dest=canvas(width,height);
    dest.getContext('2d').drawImage(c,left,top,right-left,bottom-top,0,0,width,height);
    return dest;
  }
  function extract(c,raw,item){
    const {booth,uncertain,y,z,lines}=item;
    const s=z-y,w=c.width,left=Math.floor(w*.243),right=Math.floor(w*.903);
    const margin=Math.ceil(s*.23);
    const top=lines.length?lines[0][0]:y;
    const bottom=Math.min(c.height,z+margin);
    const preview=clip(c,left,Math.max(0,top-margin),right,bottom,520);
    let titleCanvas=null,fingerprint='';
    if(lines.length){
      const end=lines[lines.length-1][1];
      titleCanvas=clip(c,left,Math.max(0,top-margin),right,Math.min(y,end+margin),480);
      const signatures=lines.map(line=>fingerprintLine(raw,w,line[0],line[1]));
      if(signatures.every(Boolean))fingerprint=signatures.join('');
    }
    const glyphs=lines.length&&typeof WishNames!=='undefined'?WishNames.split(c,raw,lines):null;
    return {booth,uncertain,y,preview,titleCanvas,fingerprint,glyphs};
  }
  function scan(c){
    const raw=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    const buffer=new Uint8Array(c.width*c.height);
    // Small screenshots have fewer pixels between strokes. Compare several
    // binarizations at the same vertical position, never across different rows.
    const groups=[];
    for(const threshold of c.width<950?[175,148,190]:[175,150]){
      for(const item of pass(c,threshold,raw,buffer)){
        const group=groups.find(list=>Math.abs(item.y-list[0].y)<c.width*.012);
        if(group)group.push(item);else groups.push([item]);
      }
    }
    return groups.map(list=>{
      const votes=row=>list.filter(other=>other.booth===row.booth).length;
      let winner=list[0];
      for(const item of list)if(votes(item)>votes(winner))winner=item;
      if(list.length===1||votes(winner)!==list.length)winner.uncertain=true;
      if(c.width<650&&votes(winner)!==list.length){
        // Do not silently turn an ambiguous glyph into a valid, different stop.
        const guess=winner.booth;
        winner.booth=Array.from(guess,(ch,i)=>list.every(row=>row.booth[i]===ch)?ch:'?').join('');
      }
      return extract(c,raw,winner);
    }).sort((a,b)=>a.y-b.y);
  }
  async function read(file,active=()=>true,tick=()=>{}){
    if(!file||!file.size||(file.type&&!/^image\/(jpe?g|png|webp)$/i.test(file.type)))throw Error('请选 JPG、PNG 或 WebP 截图。');
    if(file.size>18*1024*1024)throw Error('图片超过 18 MB，请分段截图。');
    const image=new Image(),url=URL.createObjectURL(file);
    try{
      await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('请换一张清晰的 PNG 或 JPG 截图。'));image.src=url});
      const w=image.naturalWidth,h=image.naturalHeight;
      if(w*h>36000000||h/w>11||w<360)throw Error('请用完整宽度的手机截图，超长图请分段选择。');
      const width=Math.min(w,1280,Math.floor(Math.sqrt(5200000*w/h))),c=canvas(width,Math.round(h*width/w));
      const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(image,0,0,c.width,c.height);
      image.removeAttribute('src');
      try{
        if(!active())return [];
        const fields=typeof WishFields!=='undefined'&&WishFields.scan(c);
        if(!fields)return scan(c);
        // Name suggestions are optional. A missing font or unavailable
        // character decoder must not discard the booth and heat columns.
        try{await WishLabels.fill(c,fields,active,tick)}
        catch{for(const r of fields.rows)if(!r.circle)r.nameUncertain=true}
        return active()?makeFieldShots(c,fields,file):[];
      }finally{c.width=c.height=0}
    }finally{URL.revokeObjectURL(url)}
  }
  return {read,scan,same,canvas,raster,shape,spans};
})();
const readWishScreenshot=CPPShot.read;
const sameWishFingerprint=CPPShot.same;
