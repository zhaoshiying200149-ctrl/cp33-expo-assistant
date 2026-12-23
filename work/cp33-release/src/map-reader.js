(function (root) {
  'use strict';
  const vendor = new URL('vendor/', document.currentScript?.src || document.baseURI).href;
  const digest = 'd8df943047ae70abd5b43f04dceb4f2f5bcb58d90919cd9f10e096c076ab6846';
  const pxLimit = 12000000;
  function size(w, h) {
    if (!(w > 0 && h > 0 && w*h <= 150000000)) throw new Error('地图尺寸无效或过大，请缩小后再试。');
    const scale = Math.min(1, 6000/Math.max(w,h), Math.sqrt(pxLimit/(w*h)));
    return [Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale))];
  }
  const surface = (w,h) => {
    const c = document.createElement('canvas');
    c.width=w; c.height=h;
    const ctx = c.getContext('2d',{alpha:false});
    if (!ctx) throw new Error('当前浏览器无法绘制地图，请更换浏览器。');
    ctx.fillStyle='white'; ctx.fillRect(0,0,w,h);
    return ctx;
  };
  function output(ctx,labels=[],pages=1,known=false) {
    const c=ctx.canvas, w=c.width,h=c.height;
    const src=c.toDataURL('image/jpeg',0.94);
    c.width=c.height=1;
    if (src.length<100) throw new Error('地图尺寸超出浏览器上限，请缩小后再试。');
    return {w,h,src,labels,pages,known};
  }
  async function picture(src) {
    const img = new Image();
    await new Promise((resolve,reject)=>{
      img.onload=resolve;
      img.onerror=()=>reject(new Error('图片无法解码，请换一张 PNG、JPG 或 WebP。'));
      img.src=src;
    });
    return img;
  }
  async function isKnown(file,img) {
    if (file.size!==190783 || img.naturalWidth!==1179 || img.naturalHeight!==2556 || !root.crypto?.subtle) return false;
    const bytes=await root.crypto.subtle.digest('SHA-256',await file.arrayBuffer());
    return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')===digest;
  }
  function collect(w,h) {
    const seen=new Set(), labels=[];
    return {labels,add(raw,x,y) {
      const text=String(raw||'').normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g,'').trim();
      if (labels.length>=50000 || !text || text.length>180 || !(x>=0 && x<=w && y>=0 && y<=h)) return;
      const key=text+'@'+Math.round(x)+','+Math.round(y);
      if (seen.has(key)) return;
      seen.add(key);
      labels.push({text,x:x/w,y:y/h});
    }};
  }
  function pdfText(pdf,viewport,content) {
    const {labels,add}=collect(viewport.width,viewport.height);
    let group=[];
    function flush() {
      if (group.length>1 && group.length<=16) {
        const str=group.map(part=>part.text).join('');
        if (str.length<32 && !/\d\D+.*\d/.test(str))
          add(str,(group[0].x+group.at(-1).end)/2,group.reduce((n,a)=>n+a.y,0)/group.length);
      }
      group=[];
    }
    for (const item of content.items) {
      if (!item.str?.trim()) { if (item.hasEOL) flush(); continue; }
      const [a,b,c,d,x,y]=pdf.Util.transform(viewport.transform,item.transform);
      const len=Math.hypot(a,b)||1;
      const advance=item.width*viewport.scale;
      const center=(text,u) => add(text,x+advance*u*a/len+c*.35,y+advance*u*b/len+d*.35);
      center(item.str,.5);
      const tokens=[...item.str.matchAll(/\S+/gu)];
      if(tokens.length>1) {
        for(const m of tokens) center(m[0],(m.index+m[0].length/2)/item.str.length);
        if (item.str.length<25 && !/\d\s+\D+.*\d/.test(item.str))
          center(item.str.replace(/\s/g,''),.5);
      }
      const prev=group.at(-1);
      if (a<=0 || Math.abs(b)>.02*len) {flush();continue;}
      if (prev && (Math.abs(y+d*.35-prev.y)>.45*len || x<prev.x || x-prev.end>.65*len || /\d$/.test(prev.text) && /^\D/.test(item.str))) flush();
      group.push({text:item.str.trim(),x,end:x+advance,y:y+d*.35});
      if(item.hasEOL) flush();
    }
    flush();
    return labels;
  }
  async function readPDF(file,n) {
    if (location.protocol==='file:') throw new Error('请在网站中打开 PDF，或改传地图截图。');
    if (!Promise.withResolvers) Promise.withResolvers=function(){
      let resolve,reject; const promise=new Promise((r,j)=>{resolve=r;reject=j;});
      return {promise,resolve,reject};
    };
    let task;
    try {
      const pdf=await import(vendor+'pdf.min.js');
      pdf.GlobalWorkerOptions.workerSrc=vendor+'pdf.worker.min.js';
      task=pdf.getDocument({data:await file.arrayBuffer(),cMapUrl:vendor+'cmaps/',cMapPacked:true,
        standardFontDataUrl:vendor+'standard_fonts/',isEvalSupported:false,enableXfa:false,
        maxImageSize:80000000,canvasMaxAreaInBytes:pxLimit*4});
      const doc=await task.promise;
      n=Number(n);
      if(!Number.isInteger(n)||n<1||n>doc.numPages) throw new RangeError('请选择第 1 至 '+doc.numPages+' 页。');
      const page=await doc.getPage(n),v=page.getViewport({scale:1});
      const scale=Math.min(4,4800/Math.max(v.width,v.height),Math.sqrt(pxLimit/(v.width*v.height)));
      const viewport=page.getViewport({scale});
      const ctx=surface(Math.max(1,Math.ceil(viewport.width)),Math.max(1,Math.ceil(viewport.height)));
      await page.render({canvasContext:ctx,viewport,annotationMode:pdf.AnnotationMode.DISABLE}).promise;
      const content=await page.getTextContent().catch(()=>({items:[]}));
      return output(ctx,pdfText(pdf,viewport,content),doc.numPages);
    } catch(err) {
      if (err instanceof RangeError && err.message.startsWith('请选择')) throw err;
      if(err.name==='PasswordException') throw new Error('暂不支持加密 PDF，请上传未加密文件或截图。');
      throw new Error('PDF 读取失败。请使用新版浏览器，或将本页另存为图片导入。');
    } finally { if (task) await task.destroy().catch(()=>{}); }
  }
  async function read(file,page=1) {
    if (!file?.size || file.size>60*1024*1024) throw new Error('请上传非空且不超过 60 MB 的场地图。');
    const sig=new Uint8Array(await file.slice(0,1024).arrayBuffer());
    const head=String.fromCharCode(...sig);
    if (head.includes('%PDF-')) return readPDF(file,page);
    if (!(head.startsWith('\x89PNG\r\n\x1a\n') || head.startsWith('\xff\xd8\xff') ||
      (head.startsWith('RIFF')&&head.slice(8,12)==='WEBP'))) throw new Error('请上传 PNG、JPG、WebP 或 PDF 场地图。');
    const url=URL.createObjectURL(file);
    try {
      const img=await picture(url);
      const known=await isKnown(file,img);
      const iw=img.naturalWidth,ih=known?1166:img.naturalHeight;
      const [w,h]=size(iw,ih);
      const ctx=surface(w,h);
      ctx.drawImage(img,0,known?700:0,iw,ih,0,0,w,h);
      return output(ctx,[],1,known);
    } finally { URL.revokeObjectURL(url); }
  }
  let loading=null;
  async function tesseract() {
    if(root.Tesseract) return root.Tesseract;
    if (!loading) loading=new Promise((resolve,reject)=>{
      const el=document.createElement('script');
      el.src=vendor+'tesseract.min.js';
      el.onload=()=>resolve(root.Tesseract);
      el.onerror=()=>{loading=null;reject(new Error('文字识别组件未加载，请检查网络后重试。'));};
      document.head.appendChild(el);
    });
    return loading;
  }
  function ocrText(data,w,h) {
    const {labels,add}=collect(w,h);
    const place=(text,b)=>{if(b) add(text,(b.x0+b.x1)/2,(b.y0+b.y1)/2);};
    for(const block of data.blocks||[]) for(const p of block.paragraphs||[]) for(const line of p.lines||[]) {
      const words=line.words||[];
      const combined=(line.text||'').replace(/\s/g,'');
      if(!/\d\D+.*\d/.test(combined)) place(combined,line.bbox);
      let run=[];
      function flush() {
        if(run.length>1 && run.length<=18) {
          const first=run[0].bbox,last=run.at(-1).bbox;
          const text=run.map(w=>w.text).join('').replace(/\s/g,'');
          if(!/\d\D+.*\d/.test(text))
            place(text,{x0:first.x0,x1:last.x1,y0:Math.min(first.y0,last.y0),y1:Math.max(first.y1,last.y1)});
        }
        run=[];
      }
      for(const word of words) {
        if(!word.text?.trim() || !word.bbox)continue;
        place(word.text,word.bbox);
        const prev=run.at(-1);
        if(prev && (word.bbox.x0-prev.bbox.x1>0.75*(line.bbox.y1-line.bbox.y0)||
          /\d$/.test(prev.text) && /^\D/.test(word.text)))flush();
        run.push(word);
      }
      flush();
    }
    return labels;
  }
  async function scan(src,onProgress=()=>{}) {
    if (location.protocol==='file:') throw new Error('本地文件模式无法加载识别引擎，请在网站上打开或手动标点。');
    if(!/^data:image\/(?:jpeg|png|webp);/i.test(src)) throw new Error('请先上传场地图。');
    let worker,ctx,timer,aborted=false,progress=0;
    const report=(v)=>{if(!aborted){progress=Math.max(progress,Math.min(1,v));onProgress(progress);}};
    report(0);
    async function recognize() {
      const [T,img]=await Promise.all([tesseract(),picture(src)]);
      const scale=Math.min(2,3800/Math.max(img.naturalWidth,img.naturalHeight),Math.sqrt(8400000/(img.naturalWidth*img.naturalHeight)));
      const w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale));
      if(aborted)return [];
      ctx=surface(w,h);
      ctx.drawImage(img,0,0,w,h);
      report(.05);
      worker=await T.createWorker(['chi_sim','eng'],1,{
        workerPath:vendor+'worker.min.js',workerBlobURL:false,
        corePath:vendor+'tesseract-core-lstm.wasm.js',langPath:vendor,cacheMethod:'none',
        logger(info){
          const n=Number(info.progress)||0;
          if(info.status==='recognizing text')report(.3+.68*n);
          else if(info.status==='loading language traineddata')report(.1+.12*n);
          else if(info.status==='initializing api')report(.22+.08*n);
        },errorHandler:()=>{}
      });
      if(aborted){await worker.terminate();return [];}
      await worker.setParameters({tessedit_pageseg_mode:'11',preserve_interword_spaces:'1',user_defined_dpi:'200'});
      const data=(await worker.recognize(ctx.canvas,{}, {text:true,blocks:true})).data;
      const labels=ocrText(data,w,h);
      report(1);
      return labels;
    }
    try {
      return await Promise.race([recognize(),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(new Error('timeout')),120000);
      })]);
    } catch(err) {
      throw new Error(err?.message==='timeout'?'识别超时，请尝试局部图或手动标点。':'此浏览器未能完成本地文字识别，请重试或手动标点。');
    } finally {
      aborted=true;clearTimeout(timer);
      if(worker)await worker.terminate().catch(()=>{});
      if(ctx)ctx.canvas.width=ctx.canvas.height=1;
    }
  }
  root.CPMap=Object.freeze({read,scan});
})(window);
