'use strict';
// Reuse the original browser-local guest record. No identity is needed.
// The unmodified guest key is day one, including older installations.
// Picking a date is explicit. Do not guess a date from a mixed wishlist.
function linkedReadDay(){
  const day=new URLSearchParams(location.search).get('day');
  const key='book-hunt-33:active-day';
  if(day==='26'||day==='27'){
    try{localStorage.setItem(key,day)}catch{}
    return day
  }
  try{if(localStorage.getItem(key)==='27')return '27'}catch{}
  return '26'
}
const linkedDay=linkedReadDay();
const Profiles=(()=>{
  const prefix='book-hunt-33:v2:'+(linkedDay==='27'?'day27:':''),key=prefix+'guest',mapKey=key+':map';
  // This preference belongs to the device, never to an imported or shared list.
  const noticeKey='cp33.notice.read.v1';
  async function noticeRead(){
    return read(noticeKey)===true||await get(current?.db,noticeKey)===true
  }
  async function acceptNotice(){
    return put(noticeKey,true)||write(current?.db,store=>store.put(true,noticeKey))
  }
  const clone=o=>JSON.parse(JSON.stringify(o));
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const valid=s=>s&&Array.isArray(s.items)&&s.items.every(x=>x&&typeof x.booth==='string'&&typeof x.uid==='string');
  const latest=(a,b)=>!valid(a?.state)?b:!valid(b?.state)||a.at>=b.at?a:b;
  function read(key){
    try{return JSON.parse(localStorage.getItem(key))}catch{return null}
  }
  function put(key,value){
    try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}
  }
  const notify=t=>{if(typeof toast==='function')toast(t)};
  function connect(){
    return new Promise(resolve=>{
      let done=false;
      const finish=db=>{
        if(done){db?.close();return}
        done=true;clearTimeout(timer);resolve(db)
      };
      const timer=setTimeout(()=>finish(null),2500);
      try{
        const req=indexedDB.open('book-hunt-33');
        req.onupgradeneeded=()=>req.result.createObjectStore('data');
        req.onsuccess=()=>finish(req.result);
        req.onerror=req.onblocked=()=>finish(null)
      }catch{finish(null)}
    })
  }
  function get(db,key){
    if(!db)return Promise.resolve(null);
    return new Promise(resolve=>{
      try{
        const q=db.transaction('data').objectStore('data').get(key);
        q.onsuccess=()=>resolve(q.result);q.onerror=()=>resolve(null)
      }catch{resolve(null)}
    })
  }
  // Apply only fields changed in this tab. A stale tab must not resurrect
  // deleted works or undo check-ins made in another tab.
  function changes(base,local,remote,skip=[]){
    const out={...remote};
    for(const k of new Set([...Object.keys(base),...Object.keys(local)])){
      if(skip.includes(k)||k==='__proto__'||equal(base[k],local[k]))continue;
      if(Object.hasOwn(local,k))out[k]=local[k];else delete out[k]
    }
    return out
  }
  function merge(base,local,remote){
    if(!valid(remote)||equal(remote,base))return local;
    if(!valid(local)||equal(local,base))return remote;
    if(remote.demo&&!local.demo)return local;
    if(local.demo&&!remote.demo)return remote;
    if(!valid(base))base={items:[]};
    const result=changes(base,local,remote,['items','pins','visitTrail','deferred','mapId','custom']);
    const byId=items=>new Map(items.map(a=>[a.uid,a]));
    const old=byId(base.items),ours=byId(local.items);
    const mapChanged=(base.mapId||'')!==(local.mapId||'');
    const useLocal=mapChanged||(base.mapId||'')===(remote.mapId||'');
    if(useLocal){
      result.mapId=local.mapId||'';
      result.pins=mapChanged?local.pins||{}:changes(base.pins||{},local.pins||{},remote.pins||{});
      if(mapChanged||!equal(base.custom,local.custom))result.custom=local.custom||null
    }else result.gate=remote.gate;
    const rows=[],seen=new Map(),aliases=new Map(),byUid=new Map();
    function add(a){
      const key=sameItem(a),previous=byUid.get(a.uid)||seen.get(key);
      if(previous){
        // The same CPP row might have been independently added in two tabs.
        // Neither an unchecked import nor a different local UID erases progress.
        for(const flag of ['done','must','urgent'])if(a[flag])previous[flag]=true;
        if(previous.heat==null&&a.heat!=null)previous.heat=a.heat;
        aliases.set(a.uid,previous.uid);return
      }
      const next={...a};
      rows.push(next);seen.set(key,next);byUid.set(next.uid,next)
    }
    for(const a of remote.items){
      const prior=old.get(a.uid),current=ours.get(a.uid);
      if(!prior)add(a);
      else if(current)add(changes(prior,current,a))
    }
    for(const a of local.items)if(!old.has(a.uid))add(a);
    result.items=rows;
    const ids=new Set(rows.map(a=>a.uid));
    for(const field of ['manualOrder','rankBackup'])if(Array.isArray(result[field]))
      result[field]=[...new Set(result[field].map(k=>aliases.get(k)||k).filter(k=>ids.has(k)))];
    const all=new Set(rows.map(a=>a.booth)),open=new Set(rows.filter(a=>!a.done).map(a=>a.booth));
    for(const field of ['deferred','visitTrail']){
      const prior=new Set(base[field]||[]),here=new Set(local[field]||[]),there=new Set(remote[field]||[]);
      const allowed=b=>field==='deferred'?open.has(b):all.has(b)&&(!open.has(b)||result.deferred.includes(b));
      const retained=[...there].filter(b=>!prior.has(b)||here.has(b));
      const added=[...here].filter(b=>!prior.has(b)&&!there.has(b));
      result[field]=retained.concat(added).filter(allowed)
    }
    return result
  }
  let current=null;
  function persistence(){
    const ctx=current;
    return {
      saved:!!ctx?.saved&&!ctx.clearing,
      mapSaved:!!ctx?.mapSaved&&!ctx.clearing,
      pending:!ctx||ctx.opening||ctx.clearing||ctx.pending>0
    }
  }
  function status(){
    const ctx=current;
    if(!ctx||ctx.opening)return '正在读取本机记录';
    if(ctx.clearing)return '正在清除本机记录';
    if(ctx.pending)return '正在保存到本机';
    if(!ctx.saved)return '本次改动无法保存，请在退出前备份';
    if(!ctx.mapSaved)return '清单已保存，旧底图未能保存';
    if(!ctx.db)return '清单与进度可保存，旧底图仅在本页有效';
    return ctx.last?'已保存到本机':'已开启本机自动保存'
  }
  function broadcast(){
    const label=document.getElementById('profileStatus');
    if(label)label.textContent=status();
    window.dispatchEvent(new Event('cp33-storage'))
  }
  function removeLocal(k){
    try{localStorage.removeItem(k);return true}catch{return false}
  }
  function write(db,fn){
    if(!db)return Promise.resolve(false);
    return new Promise(resolve=>{
      let tx;
      try{
        tx=db.transaction('data','readwrite');
        tx.oncomplete=()=>resolve(true);tx.onabort=()=>resolve(false);
        fn(tx.objectStore('data'))
      }catch{tx?.abort();resolve(false)}
    })
  }
  async function writable(db){
    // Empty first run: test an actual write and removal. Do not persist a placeholder wishlist.
    const probe=key+':test';
    if(put(probe,1)&&removeLocal(probe))return true;
    return write(db,store=>{store.put(1,probe);store.delete(probe)})
  }
  async function open(){
    current?.db?.close();
    const ctx=current={db:null,base:null,last:null,pending:0,opening:true,clearing:false,saved:false,mapSaved:true};
    const db=ctx.db=await connect();
    if(ctx!==current){db?.close();return null}
    if(db)db.onversionchange=()=>{db.close();ctx.db=null};
    const disk=await get(db,key);
    const cached=read(key);
    let rec=latest(cached,disk),legacy=false;
    removeLocal(prefix+'visitor');
    if(linkedDay==='26'&&!valid(rec?.state)){
      const old=await get(db,'state'),backup=read('book-hunt-fallback');
      const state=valid(old)&&(!old.demo||!valid(backup))?old:backup;
      if(valid(state)){rec={state,at:0};legacy=true}
    }
    if(ctx!==current)return null;
    if(!valid(rec?.state)){
      ctx.saved=await writable(db);ctx.opening=false;
      if(!ctx.saved)notify('本浏览器无法保存改动，请在退出前备份。');
      broadcast();return null
    }
    const state=clone(rec.state);
    let map=null;
    if(state.mapId){
      const raw=await get(db,legacy?'map':mapKey);
      map=legacy?raw:raw?.mapId===state.mapId?raw.map:null;
      if(!map){
        ctx.mapSaved=false;
        Object.assign(state,{mapId:'',pins:{},custom:null,gate:state.ticket||'0'});
        notify('已恢复清单。旧底图无法读取，已显示场馆示意图。')
      }
    }
    if(ctx!==current)return null;
    ctx.base=clone(state);ctx.last=rec;
    ctx.opening=false;
    // Rewrite the old guest envelope once, leaving unrelated namespaces alone.
    if(legacy||cached?.name||disk?.name){
      await save(rec.state,map,!!map,true);
      ctx.base=clone(state)
    }else{
      ctx.saved=true;
      if(disk===rec)put(key,rec);
      if(cached===rec&&db&&(!disk||disk.at<rec.at)){
        // A suspended tab may have closed just before its IDB transaction committed.
        await write(db,store=>{
          const q=store.get(key);
          q.onsuccess=()=>{if(!ctx.clearing&&(!q.result||q.result.at<rec.at))store.put(rec,key)}
        })
      }
    }
    broadcast();
    return {state,map:map||null,at:ctx.last.at||0}
  }
  // Write the small state synchronously before starting the IDB transaction.
  // A mobile browser may suspend the page immediately after a tap.
  async function save(state,map,mapChanged=false,replace=false){
    const ctx=current;
    if(!ctx||ctx.clearing||ctx.opening||!valid(state))return false;
    const local=clone(state),base=ctx.base,prior=latest(read(key),ctx.last);
    const next=replace?local:merge(base,local,prior?.state);
    const rec={state:next,at:Math.max(Date.now(),(prior?.at||0)+1),token:uid()};
    ctx.base=local;ctx.last=rec;
    const mirrored=put(key,rec);
    ctx.saved=mirrored;
    ctx.pending++;
    // A subsequent check-in must not discard the result of a pending map write.
    if(mapChanged){ctx.mapWrite=rec.token;ctx.mapSaved=!map}
    broadcast();
    const ok=ctx.db&&await new Promise(resolve=>{
      try{
        const tx=ctx.db.transaction('data','readwrite'),store=tx.objectStore('data');
        tx.oncomplete=()=>resolve(true);tx.onabort=()=>resolve(false);
        const q=store.get(key);
        q.onsuccess=()=>{
          if(ctx.clearing){tx.abort();return}
          try{
            const dbCopy=q.result;
            if(!replace&&valid(dbCopy?.state)&&dbCopy.token!==prior?.token&&dbCopy.at>=(prior?.at||0)){
              rec.state=merge(base,local,dbCopy.state);
              rec.at=Math.max(rec.at,dbCopy.at+1);
              if(!ctx.clearing&&read(key)?.token===rec.token)put(key,rec)
            }
            store.put(rec,key);
            if(mapChanged){
              if(map)store.put({mapId:local.mapId,map},mapKey);
              else store.delete(mapKey)
            }
          }catch{tx.abort()}
        }
      }catch{resolve(false)}
    });
    ctx.pending--;
    if(ctx===current&&!ctx.clearing){
      if(ctx.last===rec)ctx.saved=!!(ok||mirrored);
      if(mapChanged&&ctx.mapWrite===rec.token)ctx.mapSaved=!map||!!ok;
      if(!ctx.pending){
        if(!ctx.saved)notify('本机无法保存，请在退出前备份清单。');
        else if(!ctx.mapSaved)notify('已保存清单。旧底图未能保存。')
      }
      broadcast()
    }
    return !!(mirrored||ok)
  }
  async function clearLocal(){
    const ctx=current;
    if(!ctx||ctx.clearing)return;
    ctx.clearing=true;broadcast();
    // Queue after pending writes. Only remove the guest record and its backups.
    const db=ctx.db||await connect();
    const disk=await write(db,store=>{
      for(const k of [key,mapKey,...(linkedDay==='26'?['state','map']:[])])store.delete(k)
    });
    if(db!==ctx.db)db?.close();
    const local=[key,prefix+'visitor',...(linkedDay==='26'?['book-hunt-fallback','cp33-public-additions-v1']:[])].map(removeLocal).every(Boolean);
    if(!disk||!local){
      ctx.saved=false;ctx.mapSaved=false;ctx.clearing=false;broadcast();
      modal('未能确认全部清除','<p>浏览器限制了部分存储操作。请关闭其他逛本地图页面，检查本机存储权限后重试。</p>'+
        end(button('close','关闭'),button('profiles','返回本机备份','btn primary')));
      return
    }
    resetView()
  }
  function resetView(){
    if(!current)return;
    current.clearing=true;
    // Do not let another open tab re-save the list after clearing.
    if(navigator.onLine||navigator.serviceWorker?.controller){
      location.reload();return
    }
    // With no offline page installed, never force a disconnected navigation.
    close();forgetRemoval();dismiss();loadId++;
    S=fresh();M=null;indexMap();refresh(false,true);
    open().then(()=>notify('已清除当天数据，可以重新导入心愿单。'))
  }
  window.addEventListener('storage',e=>{
    if(e.key===key&&e.newValue===null&&current&&!current.clearing)resetView()
  });
  function menu(){
    if(!ready)return;
    const count=S.demo?0:S.items.length;
    const progress=S.demo?0:S.items.filter(a=>a.done).length;
    const backup=count?'<button class="btn ink" id="profileBackup" type="button">'+ic('FileDown')+'备份清单</button>':'';
    modal('本机备份 · 12 月 '+linkedDay+' 日','<section class="profileCard"><strong id="profileStatus" role="status">'+esc(status())+'</strong>'+
      '<p>'+(count?count+' 件展品 · 已逛 '+progress+' 件':'尚未导入心愿单')+'</p></section>'+
      (count&&S.items.some(a=>a.pickup)?'<p><strong>备份含场取时间、场取码、手机号和场取图片，请勿转发。</strong></p>':'')+
      (count&&S.items.some(a=>memoOf(a)||a.memoImages?.length)?'<p><strong>备份也含备注和备注图片。</strong></p>':'')+
      '<div class="profileButtons">'+backup+button('loadPocket','导入备份','btn','FileUp')+'</div>'+
      '<div class="profileNotes"><p>请在同一台设备、同一个浏览器中打开原网址。微信与系统浏览器的记录通常不互通。无痕浏览、切换网址或清除网站数据都可能让记录丢失。</p>'+
      '<p>清单和进度只保存在本机。备份文件包含清单、优先级与逛展进度，'+(M?'不含旧底图，':'')+'请勿公开分享个人备份。</p></div>'+
      end('<button type="button" class="link del" id="clearLocalProfile">清除本机数据</button>',button('close','完成','btn primary')));
    if(count)$('profileBackup').onclick=()=>{
      const pack=MobilePack.pack(S,M);
      download(new Blob([JSON.stringify(pack)],{type:'application/json'}),'逛本地图-个人备份.cp33.json')
    };
    $('clearLocalProfile').onclick=()=>question('清除当天数据？','仅删除本机 12 月 '+linkedDay+' 日的心愿单、进度、场地图、手动标记和偏好设置，无法撤销。已下载的备份、CPP 收藏和离线程序不受影响。','确认清除',clearLocal)
  }
  return Object.freeze({open,save,status,persistence,menu,noticeRead,acceptNotice})
})();
