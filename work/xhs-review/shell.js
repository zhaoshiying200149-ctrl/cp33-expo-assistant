'use strict';
// Platform bridge calls default to a usable local UI, including denied album access.
const MiniUI=(()=>{
  function label(){
    const store=Profiles.persistence();
    if(store.pending)return '保存中';
    if(!store.saved)return '未保存';
    if(!store.mapSaved)return '底图未保存';
    return S.demo?'示例清单':'已存本机'
  }
  function paint(){
    const store=Profiles.persistence();
    const badge=$('offlineState');
    badge.dataset.state=store.pending?'busy':store.saved&&store.mapSaved?'ok':'warn';
    const status=label();
    badge.title=status+' · 查看本机记录';
    badge.setAttribute('aria-label',badge.title);
    for(const x of document.querySelectorAll('[data-offline-label]'))x.textContent=status;
  }
  async function fitWindow(){
    const api=window.xhs?.miniTool;
    if(!xhsVersionOK('9.49.0')||typeof api?.getWindowInfo!=='function')return;
    try{
      const info=await api.getWindowInfo(),safe=info.safeArea||{},btn=info.menuButtons||{};
      const visible=b=>b&&b.width>0&&b.height>0&&Number.isFinite(b.bottom);
      const controls=visible(btn.capsule)?[btn.capsule]:[btn.back,btn.share,btn.me].filter(visible);
      const top=controls.reduce((v,b)=>Math.max(v,b.bottom+5),Number(safe.top)||0);
      const bottom=Number.isFinite(safe.bottom)?Math.max(0,info.windowHeight-safe.bottom):0;
      const root=document.documentElement.style;
      if(top>=0&&top<innerHeight*.45)root.setProperty('--mini-safe-top',top+'px');
      if(bottom>=0&&bottom<innerHeight*.3)root.setProperty('--mini-safe-bottom',bottom+'px');
    }catch{}
  }
  function start(){
    window.addEventListener('cp33-storage',paint);paint();fitWindow();
    let timer=0;addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(fitWindow,160)});
    if(window.visualViewport){
      const update=()=>{
        const h=Math.min(innerHeight,window.visualViewport.height);
        document.documentElement.style.setProperty('--mini-vh',h+'px');
        if($('dlg').open&&document.activeElement?.matches('input,textarea'))document.activeElement.scrollIntoView({block:'nearest'})
      };
      window.visualViewport.addEventListener('resize',update);update()
    }
  }
  async function images(n,name,make){
    const api=window.xhs?.miniTool;
    const album=xhsVersionOK('9.42.0')&&typeof api?.saveImageToPhotosAlbum==='function';
    modal(name,'<div id="sheetPreview"><p>图片包含你的清单。路线改变后请重新生成。</p>'+
      '<div class="sheetControls"><button class="link" id="prevSheet">上一张</button><b id="sheetNumber"></b><button class="link" id="nextSheet">下一张</button></div>'+
      '<img id="sheetImage" alt="场馆图与摊位索引" hidden><p id="sheetInfo" role="status"></p>'+
      '<button id="sheetAlbum" type="button" class="btn ink wide" disabled>保存到相册</button>'+
      '<button type="button" class="btn wide" data-do="txt">查看文字清单</button></div>');
    const pic=$('sheetImage'),info=$('sheetInfo'),prev=$('prevSheet'),next=$('nextSheet'),down=$('sheetAlbum');
    down.hidden=!album;
    let generation=0,index=0;
    async function render(i){
      const id=++generation;index=i;prev.disabled=i===0;next.disabled=i===n-1;prev.hidden=next.hidden=n===1;
      $('sheetNumber').textContent=(i+1)+' / '+n;
      pic.hidden=true;down.disabled=true;info.textContent='正在生成图片…';
      try{
        const file=await make(i);if(!file)throw Error();
        const src=await new Promise((resolve,reject)=>{const fr=new FileReader();fr.onload=()=>resolve(fr.result);fr.onerror=reject;fr.readAsDataURL(file)});
        if(generation!==id||!pic.isConnected)return;
        pic.src=src;pic.hidden=false;down.disabled=false;
        info.textContent=album?(n>1?'请逐张保存。':''):'当前环境不支持保存到相册，可截屏留存。'
      }catch{if(generation===id)info.textContent='图片生成失败，可以先查看文字清单。'}
    }
    prev.addEventListener('click',()=>render(index-1));next.addEventListener('click',()=>render(index+1));
    down.addEventListener('click',async()=>{
      if(!album||down.disabled||pic.hidden)return;
      const id=generation;down.disabled=true;info.textContent='正在保存…';
      try{
        const result=await api.saveImageToPhotosAlbum({filePath:pic.src});
        if(result?.errCode||result?.success===false)throw Error();
        if(id===generation)info.textContent='已保存到相册'
      }catch{if(id===generation)info.textContent='未保存。请检查相册权限后重试，或截屏留存。'}
      finally{if(id===generation)down.disabled=false}
    });
    await render(0)
  }
  return {start,label,images}
})();
function showText(){
  const text=textOut(true);
  if(!text)return;
  modal('待逛清单','<p>可在文本框内选择内容，或截屏留存。</p><textarea id="plainList" rows="12" aria-label="待逛清单" readonly></textarea>');
  $('plainList').value=text;
}
function guide(){
  modal('怎么用逛本地图','<p>同好自制的非官方工具，免费使用，不盈利。示例仅用于试用。</p>'+
    '<h3>从 Excel 导入心愿单</h3><p>在 Excel 或 WPS 打开 CPP 导出的 .xlsx，选中表头和所需行，至少包含摊位号。复制单元格，回到「导入心愿单」用输入法粘贴，点「识别内容」核对后导入。表格较长时可带表头分批导入，保留默认合并选项。</p>'+
    '<p>也可以粘贴带摊号的 CPP 文字或点「手动添加」。点铅笔可勾选必买，搜索框只搜索自己的心愿单。</p>'+
    '<h3>规划路线和时间</h3><p>选好票种和入口，点「路线规划」。在地图左下角打开「时间规划」，设置出发时间、停留和休息，查看预计到达时间。通行与散场请以现场指引为准。</p>'+
    '<p>可按热度、距离、自定义优先级排序。智能排序在本机结合起点、距离、热度和必买标记安排先后。开启自动重排后，每次点「已逛完」都会从这一摊安排余下路线。</p>'+
    '<h3>逛摊与回访</h3><p>排队太久可以点「稍后再逛」，在「待回访」中查看。心愿单绿色代表已逛，红色代表未逛。内置地图只定位到馆或片区，点摊位号可手动校正。选用个人底图后请手动标记起点与摊位。</p>'+
    '<h3>本机记录</h3><p>心愿单和进度只保存在当前小工具内，不与网页版同步。请留意保存状态。清理数据前可在「更多」中备份清单。保存地图时可能需要相册权限，图片包含个人清单，请妥善保管。</p>'+end(button('privacy','非营利与隐私说明','link'),button('close','知道了','btn primary')))
}

