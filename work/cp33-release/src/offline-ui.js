'use strict';
const OfflineTools=(()=>{
  let phase='checking', message='', version='', running=0, blink, delay;
  const hasWorker=()=>window.isSecureContext&&'serviceWorker' in navigator&&'caches' in window;
  const saved=()=>Profiles.persistence();
  function label(){
    const s=saved();
    if(s.pending)return '保存中';
    if(!s.saved)return '未保存';
    if(!s.mapSaved)return '底图未保存';
    if(phase==='ready')return navigator.onLine?'离线可用':'离线使用中';
    if(phase==='checking')return '准备离线';
    return phase==='update'?'新版已备好':'离线未就绪'
  }
  function paint(){
    const status=label(),s=saved();
    const state=s.pending?'busy':!s.saved||!s.mapSaved?'warn':phase==='ready'?'ok':phase==='checking'?'busy':'warn';
    document.querySelectorAll('[data-offline-label]').forEach(x=>x.textContent=status);
    const tag=$('offlineState');
    tag.dataset.state=state;
    tag.title=(s.saved?(S.demo?'本机可保存':'已存本机'):'本机保存失败')+' · '+status+'，详情见更多';
    tag.setAttribute('aria-label',tag.title);
    if($('offlineDesc')){
      $('offlineDesc').dataset.state=state;
      $('localDetails').textContent=s.pending?'正在写入当前进度…':!s.saved?'浏览器存储不可用。请在退出前另存清单。':!s.mapSaved?'清单已保存，个人底图未能写入，请保留原图。':S.demo?'本机可保存。导入清单后会自动记录进度。':'心愿单与当前进度已保存在此浏览器。';
      $('offlineDetails').textContent=message;
      $('prepareBtn').hidden=phase==='ready'||phase==='checking'||phase==='unsupported';
      $('prepareBtn').textContent=phase==='update'?'刷新进入新版':'重新准备';
      $('prepareBtn').disabled=phase==='update'&&(s.pending||!s.saved||!s.mapSaved);
    }
  }
  function state(p,m){phase=p;message=m;clearTimeout(blink);paint()}
  function changed(){
    clearTimeout(blink);
    if(saved().pending)blink=setTimeout(paint,240);else paint()
  }
  function verify(repair=false){
    const active=navigator.serviceWorker.controller;
    if(!active)return Promise.reject(Error('未接管当前页面'));
    return new Promise((resolve,reject)=>{
      const bus=new MessageChannel();
      const timer=setTimeout(()=>{bus.port1.close();reject(Error('timeout'))},repair?25000:5000);
      bus.port1.onmessage=e=>{clearTimeout(timer);bus.port1.close();resolve(e.data)};
      active.postMessage(repair?'cp33-repair':'cp33-check',[bus.port2])
    })
  }
  async function check(repair=false){
    const id=++running;
    clearTimeout(delay);
    if(!hasWorker()){
      state('unsupported','此浏览器无法保存离线网页。请提前将路线图存入相册，或在系统浏览器重新导入。');return
    }
    if(!navigator.serviceWorker.controller){
      if(!navigator.onLine)return state('missing','尚未完成首次准备。请联网重试，或先保存路线图片。');
      state('checking','正在准备地图和本机排序程序，不用停留在这个窗口。');
      delay=setTimeout(()=>{if(id===running)state('missing','离线资源尚未全部就绪。请检查网络后再试。')},18000);
      try{
        const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
        const pending=reg.installing||reg.waiting;
        if(pending&&!navigator.serviceWorker.controller){
          await new Promise((resolve,reject)=>{
            const update=()=>{
              if(pending.state!=='redundant'&&pending.state!=='activated')return;
              pending.removeEventListener('statechange',update);
              if(pending.state==='redundant')reject(Error('offline cache unavailable'));else resolve()
            };
            pending.addEventListener('statechange',update);update()
          })
        }
        if(id!==running)return;
        if(!navigator.serviceWorker.controller)return;
      }catch{if(id===running){clearTimeout(delay);state('missing','离线网页未能保存。请检查网络和浏览器可用空间后重试，也可以先保存路线图。')}return}
    }
    if(repair)state('checking','正在核对并补齐离线资源…');
    try{
      const info=await verify(repair);
      if(id!==running)return;
      if(!info.ready)throw Error('missing');
      version=info.build;
      if(version!==document.querySelector('meta[name="cp33-build"]').content){
        // A fresh versioned link can run before the old controller is replaced.
        // Never offer to reload into an older offline shell.
        if(location.pathname.endsWith('/map-035.html')&&!info.release){
          return state('missing','新版网页已打开，旧版离线资源正在更新。请保持联网，等待显示「离线可用」。')
        }
        if(phase!=='update'&&!$('dlg').open)toast('新版已备好。保存编辑后，点离线状态刷新进入新版。');
        return state('update','新版离线资源已准备好。保存当前编辑后刷新即可使用。')
      }
      state('ready','场馆图、清单和排序程序已备好。可以断网查看、打卡、回访和重新规划。')
    }catch{
      if(id===running)state('missing','离线资源不完整。请联网重新准备，或将路线图保存到相册。')
    }
  }
  function start(){
    window.addEventListener('cp33-storage',changed);
    window.addEventListener('offline',()=>check());
    window.addEventListener('online',()=>check(true));
    window.addEventListener('pageshow',e=>{if(e.persisted)check()});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&phase!=='checking')check()});
    if(hasWorker()){
      navigator.serviceWorker.addEventListener('controllerchange',()=>check());
      if(navigator.onLine&&navigator.serviceWorker.controller){
        navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{})
      }
    }
    paint();check()
  }
  function menu(){
    modal('离线使用','<section id="offlineDesc"><strong data-offline-label></strong><p id="localDetails"></p><p id="offlineDetails"></p></section>'+
      '<p>出发前用常用浏览器打开一次。离线时请从同一浏览器的收藏重新进入，别清理网站数据。微信有时会拦截断网打开，建议另存图片。</p>'+
      '<p>访问 CPP 官网需要联网。离线时可查看地图和清单，导出的图片不会随打卡自动更新。</p>'+
      '<button id="prepareBtn" hidden class="btn ink wide" data-do="prepareOffline"></button>'+
      (S.items.length&&ordered.length?button('save',isPlanned()?'保存路线和清单':'保存摊位图与清单','btn primary wide','Download'):'')+
      (S.demo?'':button('profiles','本机备份','btn wide','Save')));
    paint();if(phase!=='checking')check()
  }
  function retry(){
    if(phase==='update'){
      const s=saved();
      if(s.pending||!s.saved||!s.mapSaved){paint();return}
      location.reload();return
    }
    check(true)
  }
  // On mobile render only the current sheet. The original PNG remains available
  // for the system long-press menu without retaining every large bitmap in RAM.
  async function images(n,name,make){
    let index=0,current=null,token=0;
    modal(name,'<div id="sheetPreview"><p>长按图片保存到相册。路线有变化时，请重新保存。</p>'+
      '<div class="sheetControls"><button type="button" class="link" id="prevSheet">上一张</button><b id="sheetNumber"></b><button type="button" class="link" id="nextSheet">下一张</button></div>'+
      '<img id="sheetImage" alt="离线查看的场馆图和摊位索引" hidden><p id="sheetInfo" role="status"></p>'+
      '<button id="sheetDownload" type="button" class="btn ink wide" disabled>下载图片</button></div>');
    const pic=$('sheetImage'),info=$('sheetInfo'),prev=$('prevSheet'),next=$('nextSheet'),down=$('sheetDownload');
    async function render(i){
      const id=++token;index=i;prev.disabled=i<=0;next.disabled=i>=n-1;
      prev.hidden=next.hidden=n===1;
      $('sheetNumber').textContent=(i+1)+' / '+n;
      pic.hidden=true;down.disabled=true;info.textContent='正在生成图片…';
      try{
        const file=await make(i);
        if(!file)throw Error();
        const src=await new Promise((resolve,reject)=>{const fr=new FileReader();fr.onload=()=>resolve(fr.result);fr.onerror=reject;fr.readAsDataURL(file)});
        if(id!==token||!pic.isConnected)return;
        current=file;pic.src=src;pic.hidden=false;down.disabled=false;
        info.textContent=n>1?'共 '+n+' 张，请逐张保存。':'';
      }catch{if(id===token)info.textContent='生成失败，请改用完整文字清单。'}
    }
    prev.onclick=()=>render(index-1);next.onclick=()=>render(index+1);
    down.onclick=()=>{if(current)download(current,name+(n>1?'-'+(index+1):'')+'.png')};
    await render(0)
  }
  async function copyList(){
    const text=isPlanned()&&!S.boothsOnly? textOut(true):BoothView.downloadText(true);
    if(!text)return;
    try{await navigator.clipboard.writeText(text);close();toast('已复制完整清单，可粘贴到备忘录')}
    catch{
      modal('复制待逛清单','<p>长按下方文字，选择「全选」再复制到备忘录。</p><textarea id="plainList" rows="10" readonly aria-label="待逛清单"></textarea>');
      $('plainList').value=text;$('plainList').select()
    }
  }
  return Object.freeze({start,menu,label,retry,images,copyList})
})();
