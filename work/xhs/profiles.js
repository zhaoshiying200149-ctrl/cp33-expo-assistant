'use strict';
// The platform supplies buildVersion = client version followed by 3 build digits.
let xhsClientCode=null;
function xhsVersionOK(minimum){
  const parts=String(minimum).split('.').map(Number);
  if(xhsClientCode===null||!parts.every(Number.isSafeInteger)||!parts.length)return false;
  return xhsClientCode>=parts[0]*1000+(parts[1]||0)*10+(parts[2]||0)
}
const Profiles=(()=>{
  const key='cp33.wish.v1',required='9.46.0',fsRequired='9.49.0';
  const clone=x=>JSON.parse(JSON.stringify(x));
  const noticeKey='cp33.notice.read.v1';
  async function noticeRead(){
    if(!xhsVersionOK(required)||!available('getStorage'))return false;
    try{
      const r=check(await bounded(tool().getStorage({key:noticeKey}),2000),'getStorage');
      return r.data==='1'
    }catch{return false}
  }
  async function acceptNotice(){
    if(!xhsVersionOK(required)||!available('setStorage'))return false;
    const r=await bounded(tool().setStorage({key:noticeKey,data:'1'}),2200);
    return r?.errMsg==='setStorage:ok'
  }
  const stateOk=s=>!!s&&Array.isArray(s.items)&&s.items.length<=2000&&s.items.every(r=>r&&typeof r.uid==='string'&&typeof r.booth==='string'&&typeof r.title==='string');
  const notify=t=>{if(typeof toast==='function')toast(t)};
  const tool=()=>window.xhs&&window.xhs.miniTool;
  function client(options){
    const n=options&&options.miniToolEnv&&options.miniToolEnv.buildVersion;
    return (typeof n==='number'||typeof n==='string')&&/^[1-9]\d{6,}$/.test(String(n))&&Number.isSafeInteger(Number(n))?Math.floor(Number(n)/1000):null
  }
  function bounded(request,ms=7000){
    return new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('timeout')),ms);
      Promise.resolve(request).then(r=>{clearTimeout(timeout);resolve(r)},e=>{clearTimeout(timeout);reject(e)})
    })
  }
  async function launch(){
    const opts=window.xhs&&window.xhs.launchOptions;
    const api=tool();
    if(client(opts)!==null&&(opts.miniToolEnv.userDataPath||client(opts)<9490))return opts;
    if(api&&typeof api.getLaunchOptions==='function'){
      try{
        const v=await bounded(api.getLaunchOptions(),2200);
        if(client(v)!==null)return v
      }catch{}
    }
    return opts
  }
  const check=(r,name)=>{if(!r||r.errMsg&&r.errMsg!==name+':ok')throw Error(name);return r};
  const available=(...names)=>tool()&&names.every(n=>typeof tool()[n]==='function');
  async function read(k){
    const result=check(await bounded(tool().getStorage({key:k})),'getStorage');
    if(result.data===null||result.data==='')return null;
    if(typeof result.data!=='string')throw Error('storage format');
    const value=JSON.parse(result.data);
    if(value===null)throw Error('storage format');
    return value
  }
  async function write(k,value){
    const data=JSON.stringify(value);
    const r=await bounded(tool().setStorage({key:k,data}));
    if(!r||r.errMsg!=='setStorage:ok')throw Error('write not confirmed')
  }
  async function remove(k){
    const r=await bounded(tool().removeStorage({key:k}));
    if(r&&r.errMsg&&r.errMsg!=='removeStorage:ok')throw Error('remove not confirmed')
  }
  const partKey=(slot,i)=>key+'.'+slot+'.'+i;
  function partsOf(rec){
    if(!rec||!rec.parts)return [];
    if(!Number.isSafeInteger(rec.parts)||rec.parts<1||rec.parts>40||![0,1].includes(rec.slot))throw Error('invalid parts');
    return Array.from({length:rec.parts},(_,i)=>partKey(rec.slot,i))
  }
  async function unpack(rec){
    const parts=partsOf(rec);
    let state=rec.state;
    if(parts.length){
      const data=await Promise.all(parts.map(read));
      if(data.some(x=>typeof x!=='string'))throw Error('missing part');
      state=JSON.parse(data.join(''))
    }
    if(rec.v!==1||!stateOk(state))throw Error('invalid state');
    return state
  }
  // Most wishes fit one key. Longer lists are split across an inactive slot,
  // then the manifest is committed last so a partial write is never displayed.
  async function commit(ctx,s,map){
    const old=ctx.record;
    const rec={v:1,at:Date.now(),map,state:s};
    const raw=JSON.stringify(rec);
    if(raw.length>200000&&new Blob([raw]).size>900000){
      const payload=JSON.stringify(s);
      delete rec.state;
      rec.slot=old&&old.slot===0?1:0;
      rec.parts=Math.ceil(payload.length/180000);
      const names=partsOf(rec);
      for(let i=0;i<names.length;i++)await write(names[i],payload.slice(i*180000,(i+1)*180000))
    }
    await write(key,rec);
    ctx.record=rec;
    for(const k of partsOf(old)){try{await remove(k)}catch{}}
    if(old&&old.map&&(!map||old.map.slot!==map.slot))await forgetMap(ctx,old.map)
  }
  const mapPath=(ctx,slot)=>{
    if(!ctx.root||![0,1].includes(slot))throw Error('map location');
    return ctx.root+'/cp33-wish-'+slot+'.jpg'
  };
  async function forgetMap(ctx,map){
    try{
      const r=await bounded(tool().unlink({filePath:mapPath(ctx,map.slot)}));
      if(r&&r.errMsg&&r.errMsg!=='unlink:ok')throw Error('map removal');
      ctx.leftovers.delete(map.slot)
    }catch{ctx.leftovers.add(map.slot)}
  }
  async function storeMap(ctx,s,m){
    if(!xhsVersionOK(fsRequired)||!ctx.root||!available('getFileStorageInfo','writeFile','appendFile','statFile','unlink'))throw Error('map unavailable');
    const info=check(await bounded(tool().getFileStorageInfo()),'getFileStorageInfo');
    const size=Math.floor(info.writeChunkMaxBytes/3)*4;
    if(!Number.isSafeInteger(size)||size<4||!/^data:image\/jpeg;base64,/.test(m.src))throw Error('map format');
    const data=m.src.slice(m.src.indexOf(',')+1);
    if(!data.length||data.length%4)throw Error('image');
    const prior=ctx.record&&ctx.record.map;
    const slot=prior&&prior.slot===0?1:0;
    const filePath=mapPath(ctx,slot);
    ctx.leftovers.add(slot);
    for(let i=0;i<data.length;i+=size){
      const method=i?'appendFile':'writeFile';
      const result=check(await bounded(tool()[method]({filePath,data:data.slice(i,i+size),encoding:'base64'})),method);
      if(!(result.writtenBytes>0))throw Error('map write')
    }
    const stat=check(await bounded(tool().statFile({filePath})),'statFile');
    const length=data.length/4*3-(data.endsWith('==')?2:data.endsWith('=')?1:0);
    if(stat.size!==length)throw Error('map incomplete');
    return {slot,mapId:s.mapId,name:m.name||'场地图',w:m.w,h:m.h,known:!!m.known,bytes:length}
  }
  async function restoreMap(ctx,s){
    const ref=ctx.record.map;
    if(!ref||!xhsVersionOK(fsRequired)||!available('statFile')||ref.mapId!==s.mapId||!(ref.w>0&&ref.h>0))throw Error('map unavailable');
    const src=mapPath(ctx,ref.slot);
    const stat=check(await bounded(tool().statFile({filePath:src})),'statFile');
    if(stat.size!==ref.bytes)throw Error('map missing');
    return {src,w:ref.w,h:ref.h,known:!!ref.known,name:ref.name,labels:[],pages:1,page:1}
  }
  function defaultMap(s){s.mapId='';s.pins={};s.custom=null;s.gate=s.ticket||'0'}
  let current=null;
  function persistence(){
    const c=current;
    return {saved:!!c&&c.saved&&!c.problem,mapSaved:!!c&&c.mapSaved,pending:!c||c.opening||c.clearing||c.pending>0}
  }
  function status(){
    const c=current;
    if(!c||c.opening)return '正在读取本机记录';
    if(c.clearing)return '正在清除记录';
    if(c.pending)return '正在保存到本机';
    if(c.problem)return c.problem;
    if(!c.saved)return '本次未保存，请备份清单';
    if(!c.mapSaved)return '清单已保存，底图未保存';
    return c.record?'已保存到本机':'已开启本机自动保存'
  }
  function broadcast(){
    const label=document.getElementById('profileStatus');
    if(label)label.textContent=status();
    window.dispatchEvent(new Event('cp33-storage'))
  }
  async function open(){
    const c=current={opening:true,clearing:false,pending:0,saved:false,mapSaved:true,problem:'',chain:Promise.resolve(),record:null,root:'',leftovers:new Set()};
    try{
      const options=await launch();
      if(current!==c)return null;
      xhsClientCode=client(options);
      if(xhsVersionOK(fsRequired)&&typeof options.miniToolEnv.userDataPath==='string')c.root=options.miniToolEnv.userDataPath;
      if(!xhsVersionOK(required)||!available('getStorage','setStorage','removeStorage')){
        c.problem=xhsClientCode!==null&&!xhsVersionOK(required)?'需更新小红书才能自动保存':'本机存储不可用，请备份清单';
        return null
      }
      if(available('getStorageInfo')){
        const info=check(await bounded(tool().getStorageInfo()),'getStorageInfo');
        if(Array.isArray(info.keys)&&!info.keys.includes(key)){c.saved=true;return null}
      }
      const rec=await read(key);
      if(rec===null){c.saved=true;return null}
      const s=await unpack(rec);
      c.saved=true;c.record=rec;
      let map=null;
      if(s.mapId){
        try{map=await restoreMap(c,s)}
        catch{defaultMap(s);c.mapSaved=false;notify('已恢复清单，旧地图无法读取，已改用场馆示意图。')}
      }
      return {state:clone(s),map,at:rec.at}
    }catch{
      c.problem='读取失败，已暂停保存';
      notify('未能读取记录。请退出重试，原记录不会被覆盖。');return null
    }finally{
      c.opening=false;
      if(current===c)broadcast()
    }
  }
  async function save(state,map,mapChanged=false){
    const c=current;
    if(!c||c.clearing||c.opening||!stateOk(state))return false;
    if(c.problem){if(!c.warned){c.warned=true;notify(c.problem)}return false}
    const s=clone(state);
    c.pending++;broadcast();
    const job=async()=>{
      if(current!==c||c.clearing)return false;
      let ref=c.record&&c.record.map;
      let ok=true;
      if(!s.mapId||!map)ref=null;
      else if(!ref||ref.mapId!==s.mapId||mapChanged){
        try{ref=await storeMap(c,s,map)}
        catch{
          ref=null;ok=false;defaultMap(s)
        }
      }
      try{
        await commit(c,s,ref);
        if(ref)c.leftovers.delete(ref.slot);
        c.saved=true;c.mapSaved=ok;
        return true
      }catch{c.saved=false;c.mapSaved=ok&&!s.mapId;return false}
    };
    const next=c.chain.then(job,job);
    c.chain=next;
    const confirmed=await next;
    c.pending--;
    if(current===c&&!c.clearing){
      if(!c.pending&&!confirmed)notify('本次改动未确认保存，请先备份清单。');
      else if(!c.pending&&!c.mapSaved&&!c.mapWarned){c.mapWarned=true;notify('底图仅本次可用，请保留原图。')}
      broadcast()
    }
    return confirmed
  }
  function install(s){
    close();forgetRemoval();dismiss();loadId++;
    S=s;M=null;indexMap();refresh(false,true)
  }
  async function clearLocal(){
    const c=current;
    if(!c||c.clearing||c.opening)return;
    c.clearing=true;broadcast();
    try{
      await c.chain;
      if(xhsVersionOK(required)&&available('removeStorage','getStorage')){
        const keys=new Set(partsOf(c.record));
        if(await noticeRead())keys.add(noticeKey);
        if(available('getStorageInfo')){
          const info=check(await bounded(tool().getStorageInfo()),'getStorageInfo');
          for(const k of info.keys||[])if(/^cp33\.wish\.v1\.[01]\.\d+$/.test(k))keys.add(k)
        }
        if(c.record&&c.record.map)c.leftovers.add(c.record.map.slot);
        if(c.record||c.problem||!c.saved)await remove(key);
        for(const k of keys)await remove(k);
        for(const slot of Array.from(c.leftovers))await forgetMap(c,{slot});
        if(c.leftovers.size)throw Error('map removal');
        if(c.problem){await open()}else{c.record=null;c.saved=true;c.mapSaved=true}
      }
      install(fresh());
      notify(c.problem?'已清空当前页面，未能确认本机记录。':'已清除清单与进度。')
    }catch{
      c.problem='未能确认全部清除';
      notify('请检查小红书版本及本机空间，再试一次。')
    }finally{c.clearing=false;broadcast()}
  }
  // A user can carry a private text record without any file picker or URL.
  // Rebuild known fields only; never accept storage keys, handles or markup.
  function backup(s){
    const ids=new Map(s.items.map((row,i)=>[row.uid,i]));
    const pickup=packPickup(s.items);
    return JSON.stringify({
      schema:'cp33-wish-1',event:s.event,routePlanned:s.routePlanned,panel:s.panel,mode:s.mode,
      pickup:pickup.length?pickup:undefined,
      gate:s.ticket,short:!!(s.smart&&s.smart.short),mustFirst:s.mustFirst!==false,
      autoRank:s.autoRank,followAI:s.followAI,style:s.iconStyle,
      order:(s.manualOrder||[]).map(id=>ids.get(id)).filter(Number.isInteger),
      visitTrail:s.visitTrail||[],deferred:s.deferred||[],dayPlan:s.dayPlan,
      custom:!s.mapId&&s.custom||null,pins:!s.mapId&&s.pins||{},
      rows:s.items.map(a=>[a.booth,a.title,a.circle||'',a.price,a.heat,(a.done?1:0)|(a.must?2:0)|(a.urgent?4:0),a.original||'',a.type||'',a.status||''])
    })
  }
  function restore(text){
    const requireOk=v=>{if(!v)throw Error('备份格式不完整，请重新复制全文。')};
    const str=(v,max=4096)=>{requireOk(typeof v==='string'&&v.length<=max);return v};
    const number=v=>{requireOk(v==null||Number.isFinite(v)&&v>=0&&v<=1e12);return v};
    const point=pt=>{
      requireOk(pt&&[pt.x,pt.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1));
      return {x:pt.x,y:pt.y}
    };
    requireOk(text&&text.length<=5000000);
    const p=JSON.parse(text);
    requireOk(p&&p.schema==='cp33-wish-1'&&Array.isArray(p.rows)&&p.rows.length>0&&p.rows.length<=2000);
    const s=fresh();
    s.items=p.rows.map(row=>{
      requireOk(Array.isArray(row)&&row.length===9);
      const [code,title,circle,price,heat,flags,original,type,status]=row;
      const booth=norm(str(code,64));
      requireOk(valid(booth)&&Number.isInteger(flags)&&flags>=0&&flags<=7);
      const item=mk({booth,title:str(title),circle:str(circle),price:number(price),heat:number(heat),must:!!(flags&2),urgent:!!(flags&4),original:str(original),type:str(type),status:str(status)});
      item.done=!!(flags&1);
      return item
    });
    restorePickup(p.pickup,s.items,requireOk);
    requireOk(['short','hot','custom'].includes(p.mode)&&typeof p.gate==='string'&&Journey.ok(p.gate));
    requireOk(Array.isArray(p.order)&&p.order.length<=s.items.length&&new Set(p.order).size===p.order.length);
    const manualOrder=p.order.map(i=>{requireOk(Number.isInteger(i)&&s.items[i]);return s.items[i].uid});
    const booths=new Set(s.items.map(a=>a.booth));
    function codes(v){
      requireOk(Array.isArray(v)&&v.length<=booths.size&&v.every(b=>booths.has(b)));
      return Array.from(new Set(v))
    }
    const custom=p.custom?point(p.custom):null,pins={};
    for(const b of Object.keys(p.pins||{}))if(booths.has(b))pins[b]=point(p.pins[b]);
    Object.assign(s,{
      demo:false,event:str(p.event||'CP33',500),routePlanned:p.routePlanned===true,panel:p.panel==='route'?'route':'wish',
      iconStyle:p.style==='bunny'?'bunny':'simple',mode:p.mode,ticket:p.gate,gate:custom?'own':p.gate,custom,pins,
      smart:{short:p.short===true},mustFirst:p.mustFirst!==false,manualOrder:manualOrder.length?manualOrder:null,
      visitTrail:codes(p.visitTrail),deferred:codes(p.deferred)
    });
    for(const k of ['autoRank','followAI'])if(typeof p[k]==='boolean')s[k]=p[k];
    if(p.dayPlan&&typeof Passages.clean==='function')s.dayPlan=Passages.clean(p.dayPlan,s.items);
    if(Array.isArray(S.catalogRows))s.catalogRows=S.catalogRows;
    return s
  }
  function backupMenu(importing){
    const instructions=importing?'在输入框粘贴完整的备份文字。可以尝试输入法的剪贴板。':'点下方输入框选中全文，用系统复制功能另存到备忘录。若设备不支持复制，请截屏保存行程。文字备份不含截图标题小图和图片去重信息，请保留原截图。';
    const field='<textarea id="wishRecord" spellcheck="false" rows="6" maxlength="5000000" aria-label="清单备份文字"'+(importing?'':' readonly')+'></textarea>';
    const warning=!importing&&S.items.some(a=>a.pickup)?'<p><strong>备份含场取时间、场取码和你填写的手机号，请勿转发。</strong></p>':'';
    modal(importing?'恢复清单':'备份清单','<div class="profileNotes">'+warning+'<p>'+instructions+'</p></div>'+field+
      end(button('profiles','返回'),button('confirm',importing?'核对备份':'选中全文','btn primary')));
    const input=$('wishRecord');
    if(!importing){
      input.value=backup(S);
      actions.confirm=()=>{input.focus();input.select()};
      input.onclick=actions.confirm;return
    }
    actions.confirm=()=>{
      let s;
      try{s=restore(input.value.trim())}catch{return error('未识别到完整备份。CPP 清单请从「导入心愿单」粘贴。')}
      question('恢复这份清单？','共 '+s.items.length+' 件展品，已逛 '+s.items.filter(a=>a.done).length+' 件。恢复后替换当前清单、进度与行程，切回分区示意图。','确认恢复',async()=>{
        install(s);
        if(await save(S,null,true))notify('已恢复清单和行程。')
        else notify('已恢复到当前页面，请保留备份。')
      })
    }
  }
  function menu(){
    if(!ready)return;
    const count=S.demo?0:S.items.length;
    const progress=S.demo?0:S.items.filter(a=>a.done).length;
    const canClear=xhsVersionOK(required)&&available('removeStorage','getStorage');
    const clearLabel=canClear?'清除本机数据':'清空本页记录';
    const out=count?'<button class="btn ink" id="profileBackup" type="button">备份文字</button>':'';
    modal('本机备份','<section class="profileCard"><strong id="profileStatus" role="status">'+esc(status())+'</strong>'+
      '<p>'+(count+' 件展品 · 已逛 '+progress+' 件')+'</p></section>'+
      '<div class="profileButtons">'+out+'<button type="button" id="profileRestore" class="btn">粘贴备份</button></div>'+
      '<div class="profileNotes"><p>清单和行程仅保存在这台设备的小红书内。清理数据或卸载可能导致记录丢失。备份文字含个人清单及你填写的场取码和手机号，请勿公开分享。</p>'+
      '<p>自动保存需要小红书 9.46 或以上版本，上传的底图需 9.49 或以上版本才能保存。文字备份不含个人底图、图上标记和展品库补充，请保留原图。</p></div>'+
      end('<button type="button" class="link del" id="clearLocalProfile">'+clearLabel+'</button>',button('close','完成','btn primary')));
    if(count)$('profileBackup').onclick=()=>backupMenu(false);
    $('profileRestore').onclick=()=>backupMenu(true);
    $('clearLocalProfile').onclick=()=>question(clearLabel+'？',canClear?'将删除这个小工具内的清单、行程、进度、场地图、展品库补充和偏好设置，无法撤销。':'将清空本次打开的内容。当前无法访问小红书存储，无法删除可能存在的历史记录。','确认清除',clearLocal)
  }
  return Object.freeze({open,save,status,persistence,menu,noticeRead,acceptNotice})
})();

