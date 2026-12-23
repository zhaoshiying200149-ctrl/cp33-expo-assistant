'use strict';
const $=id=>document.getElementById(id), on=(id,fn)=>$(id).onclick=fn;
const esc=s=>String(s??'').replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[x]));
const ic=k=>'<svg class="ico" aria-hidden="true" viewBox="0 0 24 24">'+symbols[k]+'</svg>';
document.querySelectorAll('[data-i]').forEach(e=>e.outerHTML=ic(e.dataset.i));
const button=(act,label,kind='btn',icon='',value='')=>`<button type="button" class="${kind}" data-do="${act}" data-v="${esc(value)}">${icon?ic(icon):''}${label}</button>`;
const format=n=>n==null?'':n.toLocaleString('zh-CN',{maximumFractionDigits:2}), f=()=>'<div class="space"></div>';
const uid=()=>crypto.getRandomValues(new Uint32Array(3)).join('_');
const norm=s=>String(s??'').normalize('NFKC').toUpperCase().replace(/[\s\u200b]/g,'').replace(/[—–‐]/g,'-').replace(/^[【\[]|[】\]]$/g,'').replace(/^([一二三四五六七八12345678])(?:\.1H?|H(?=[A-Z甲乙丙丁戊己庚辛壬癸创])|[号號]?馆)?(?=[A-Z甲乙丙丁戊己庚辛壬癸创]|\d+$)/,(_,x,off,src)=>/^\d+$/.test(src)?x:'壹贰叁肆伍陆柒捌'['一二三四五六七八12345678'.indexOf(x)%8]).replace(/^([壹贰叁肆伍陆柒捌])馆/,'$1').replace(/^伍CPB/,'CPB').replace(/^陆CPA/,'CPA').replace(/号$/,'');
const key=s=>norm(s).replace(/[-·]/g,'').replace(/([A-Z甲乙丙丁戊己庚辛壬癸创])0+(?=\d)/g,'$1');
const sameItem=a=>JSON.stringify([a.booth,a.title,a.circle||'']);
const valid=b=>!!b&&b.length<=48&&/\d/.test(b)&&/^[A-Z0-9\u3400-\u9fff·+\-_.()]+$/.test(b);
const mk=o=>({...o,booth:norm(o.booth),title:o.title?.trim()||o.booth,uid:uid(),done:false,must:!!o.must,urgent:!!o.urgent,price:o.price??null,heat:o.heat??null});
function samples(){return [
['壹B12','橘子汽水与晴天','夏日放映室',1260],['贰S16','云端往来书','晴空文库',2860],['叁H38','潮汐来信','海岸通信社',950],['肆Z07','林间采集簿','蘑菇小队',690],['捌A25','再见，流星夜','星光邮局',1820]
].map(([booth,title,circle,heat])=>mk({booth,title,circle,heat}))}
const fresh=()=>({items:samples(),demo:true,arrival:'inside',routePlanned:false,panel:'wish',iconStyle:'simple',ticket:'0',gate:'0',mode:'short',pins:{},custom:null,mapId:'',filter:'all',event:'COMICUP 33'});
let S=fresh(),M=null,active='',pick=null,groups=[],pending=[],trip=[],visited=[],start=null,entrances=[],labels=new Map(),stops=[],W=1120,H=840,toastTime,loadId=0,ready=false,lastFocus='';
function placeToast(){
  const t=$('toast');
  if(typeof bigMap!=='undefined'&&bigMap.open){if(t.parentElement!==bigMap)bigMap.append(t);return}
  const phone=matchMedia('(max-width:800px)').matches;
  const foot=document.querySelector('aside .sidefoot');
  if(phone&&foot){if(t.nextElementSibling!==foot)foot.before(t);return}
  if(t.parentElement!==document.body)document.body.append(t);
}
function toast(text){placeToast();$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTime);toastTime=setTimeout(()=>$('toast').hidden=true,3500)}
const sheetStack=[];
let sheetSilent=false,sheetBusy=false,sheetChain=Promise.resolve();
function pushSheetState(kind){try{history.pushState({cp33Sheet:kind,n:sheetStack.length},'')}catch{}}
function rememberSheet(kind,closer){
  sheetStack.push({kind,closer});
  if(sheetBusy)sheetChain=sheetChain.then(()=>pushSheetState(kind)).catch(()=>{});
  else pushSheetState(kind);
}
function forgetSheet(kind){
  const i=sheetStack.map(s=>s.kind).lastIndexOf(kind);
  if(i<0)return;
  sheetStack.splice(i,1);
  if(sheetSilent)return;
  sheetBusy=true;
  sheetChain=sheetChain.then(()=>new Promise(resolve=>{
    const done=()=>{sheetSilent=false;sheetBusy=false;removeEventListener('popstate',done);resolve()};
    sheetSilent=true;
    addEventListener('popstate',done);
    try{history.back()}catch{done()}
  })).catch(()=>{sheetSilent=false;sheetBusy=false});
}
addEventListener('popstate',()=>{
  if(sheetSilent)return;
  const top=sheetStack.pop();
  if(!top)return;
  sheetSilent=true;
  try{top.closer()}finally{sheetSilent=false}
});
function modal(t,body){$('inner').innerHTML=`<div class="dhead"><h2 id="dtitle">${esc(t)}</h2><button class="close" data-do="close" aria-label="关闭">${ic('X')}</button></div>${body}<div id="err" class="error" role="alert"></div>`;const was=$('dlg').open;if(!was)$('dlg').showModal();$('dlg').scrollTop=0;if(!was)rememberSheet('dlg',()=>{loadId++;if($('dlg').open)$('dlg').close()})}
function close(){if($('dlg').open)$('dlg').close()}
function error(x){let s=x?.message||x;if($('dlg').open)$('err').textContent=s;else toast(s)}
const end=(...a)=>'<div class="dfoot">'+a.join('')+'</div>';
const question=(title,body,txt,cb)=>{modal(title,'<p>'+esc(body)+'</p>'+end(button('close','取消'),button('confirm',txt,'btn primary')));actions.confirm=()=>{close();cb()}};
function save(mapChange=false){
 if(!ready)return;
 Profiles.save(S,M,mapChange)
}
let pendingFile=null;
function mapMenu(){
 modal('场地图与定位',`<p>${!M?'当前使用 CP33 分区示意图。仅依据摊位号前缀匹配到馆或片区，位置不能精确到单摊。':esc(M.name)+' · '+M.w+' × '+M.h+'　已提取 '+M.labels.length+' 个文字标记。'}</p>
 ${button('choosePhoto','选择图片或 PDF','btn primary wide','Image')}
 <p style="margin-top:10px">支持 JPG、PNG、WebP 和 PDF（60 MB 内）。PDF 可选页。图片识别在本机进行，中文、斜排或小字可能漏识，请核对。</p>
 ${M?button('ocr','识别图中文字','btn wide','ScanSearch'):''}
 ${button('placeStart','在图上设起点','btn wide','LocateFixed')}
 ${button('todo','查看待定位摊位（'+pending.length+'）','btn wide','MapPin')}
 ${M?button('defaultMap','恢复 CP33 分区示意图','btn wide','RotateCcw'):''}
 <div class="tip">${ic('Info')}换底图将清除旧地图上的手动标点和自定起点，保留心愿单。</div>`)
}
function installMap(m){
 dismiss();M=m;S.mapId=m?uid():'';S.pins={};S.gate='';S.custom=null;
 indexMap();refresh(false,true);save(true)
}
function mapReport(){
 modal('核对场地图',`<p>${stops.length-pending.length} / ${stops.length} 个待逛摊位匹配到位置。${M.known?'这张总图只能定位到馆或片区。':'自动识别可能漏字或误读。点击清单中的摊位号可校正。'}</p>
 <div class="preview">${stops.slice(0,60).map(g=>'<div><strong>'+esc(g.booth)+'</strong>'+esc(g.pos?.level||'待定位')+'</div>').join('')||'可继续导入心愿单。'}</div>
 ${!start?'<p>图中未找到可用入口，请先点选起点。</p>':'<p>当前起点为 '+esc(start.name)+'，可通过入口菜单修改。</p>'}
 ${!M.known?button('ocr','重新识别图中文字','btn wide','ScanSearch'):''}
 ${end(button('close','查看地图'),!start?button('placeStart','标记入口','btn primary'):pending.length?button('firstPin','定位第一摊','btn primary'):'')}`)
}
async function ocr(){
 if(!M)return;
 if(!navigator.onLine){mapReport();return error('文字识别组件需要联网加载。可直接点摊位号手动标记。')}
 const m=M,r=++loadId;
 modal('识别场地图','<p>在本机查找完整摊位号和入口。首次需载入识别组件，请稍候。</p><progress class="loading" id="ocrBar" value="0" max="100"></progress>'+end(button('stopScan','取消')));
 try{
  const l=await CPMap.scan(M.src,n=>{if(loadId===r&&$('ocrBar'))$('ocrBar').value=n*100});
  if(r!==loadId||M!==m)return;
  const existing=new Set(m.labels.map(x=>key(x.text)));
  m.labels=m.labels.concat(l.filter(x=>!existing.has(key(x.text)))).slice(0,50000);
  indexMap();refresh(false);save(true);if($('dlg').open)mapReport()
 }catch(e){if(r===loadId){mapReport();error(e)}}
}
async function readMap(file,n=1){
 if(!file)return;
 if(/\.pdf$/i.test(file.name)&&!navigator.onLine)return error('请联网打开 PDF，或在离线时选择场地图截图。');
 const r=++loadId;modal('正在读取场地图','<p>在本机加载第 '+n+' 页…</p>');
 try{
  const data=await CPMap.read(file,n);if(loadId!==r||!$('dlg').open)return;
  const page=data.pages>1;
  modal('使用这张场地图？',`<img class="thumb" id="newmap" alt="地图预览">
   ${page?field('pageNum','页码（共 '+data.pages+' 页）',n,'选择页码','number'):''}
   <p>${esc(file.name)} · ${data.w} × ${data.h}</p>
   <p>${data.known?'已匹配 CP33 总图，可自动标注分区。':data.labels.length?'已提取本页文字，自动匹配完整摊位号。':'可在本机识别摊位号，也可以直接点图标记。'}</p>
   ${!data.known?'<label class="boxline" style="margin-top:14px"><input id="autoScan" type="checkbox" '+(!data.labels.length&&navigator.onLine?'checked':'')+'>同时识别图片文字（首次约 10 MB）</label>':''}
   ${S.custom||Object.keys(S.pins).length?'<p>应用后清除旧图手动标点和起点。</p>':''}
   ${end(button('close','取消'),page?button('page','预览所选页'):'',button('confirm','使用这张图','btn primary'))}`);
  $('newmap').src=data.src;if(page){$('pageNum').max=data.pages;$('pageNum').min=1;$('pageNum').step=1}
  actions.page=()=>{if($('pageNum').reportValidity())readMap(file,+$('pageNum').value)};
  actions.confirm=()=>{if(page&&+$('pageNum').value!==n)return actions.page();let auto=$('autoScan')?.checked;installMap({...data,name:file.name,page:n});if(auto)ocr();else mapReport()}
 }catch(e){if(r===loadId){mapMenu();error(e)}}
}
function exportMenu(){
 if(!S.items.length)return toast('请先添加摊位或导入心愿单。');
 if(!ordered.length)return visitHistory();
 const count=groups.filter(g=>g.pos&&!g.done).length;
 modal('保存地图', '<p>'+count+' 摊已定位 · '+pending.length+' 摊待定位 · '+visited.length+' 摊已逛</p>'+
 (!S.boothsOnly&&trip.length?button('png','保存路线图 PNG','btn primary wide','Route'):'')+
 (count?button('boothPng','仅摊位图 PNG · 无路线',S.boothsOnly?'btn primary wide':'btn wide','MapPinned'):'<div class="tip">先给摊位标记位置，即可导出地图。</div>')+
 button('txt',S.boothsOnly?'下载无路线清单 TXT':'下载待逛清单 TXT','btn wide','ListOrdered')+
 (phoneWidth()?button('copyList','复制完整待逛清单','btn wide','ClipboardPaste'):'')+
 '<p>圆点字母对应下方索引，同片区或相邻摊位会合并显示。手机可长按保存图片，多页请逐张保存。电脑端多页会打包为 ZIP。</p><p>图片含个人清单。分享空白工具请使用「分享工具」。</p>')
}
function download(blob,name){
 const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
const modeNames={short:'按距离',hot:'按热度',custom:'自定义'};
const strategies={short:['距起点由近到远','少走回头路'],hot:['热度从高到低']};
function isSmart(){return S.mode==='short'&&!!S.smart?.short}
function modeTitle(){return S.mode==='custom'?(S.autoRank&&start?'AI 智能排序':'自定义优先级'):strategies[S.mode][+isSmart()]}
let ordered=[],boothIndex=new Map(),tripInfo=null;
function textOut(copy=false){
 if(!isPlanned()||S.boothsOnly)return BoothView.downloadText(copy);
 const row=(a,i)=>{
   const g=boothIndex.get(a.booth);
   return (a.done?'已逛':(i+1)+'.')+' '+a.booth+'　'+a.title+(a.circle?' / '+a.circle:'')+(a.must?' 必买':'')+(a.urgent?' 限量':'')+(a.price!=null?' ¥'+a.price:'')+(a.heat!=null?' 热度 '+a.heat:'')+'　'+(a.done?'':g.n?'第 '+g.n+' 站':'未排')+' '+(g.pos?.level||'待定位')+(g.deferred?' 待回访':'');
 };
 const str=['逛本地图　'+(S.demo?'示例清单':S.event),(start?.booth?'从 '+start.booth+' 出发':start?.name||'起点待选'),modeTitle(),Passages.summary(tripInfo),'约 15:00 西出口及 4、5 馆直连通道关闭，按现场指引绕行中央广场西侧。',...Journey.notes(journey(),start),...(trip.length?[(trip[0].onWay?'顺路回访　':trip[0].deferred?'回访　':start?.booth?'下一站　':'首站　')+trip[0].booth+'　'+firstHall(trip[0])]:[]),...trip.map((g,i)=>(i+1)+'　'+g.booth+'　'+Journey.hall(g)+(g.passageTip?'　'+g.passageTip:'')+(g.deferred?'　待回访':'')), '', ...tripInfo.breaks.map(b=>'休息 '+Passages.hm(b.at)+'–'+Passages.hm(b.at+b.duration)),tripInfo.exit?.text||'','心愿单明细','顺序仅供参考，通道及供货以现场为准。','',...ordered.map(row)].join('\n');
 if(copy===true)return str;
 download(new Blob(['\ufeff',str],{type:'text/plain;charset=utf-8'}),'我的逛展清单-'+modeNames[S.mode]+'.txt');close()
}
async function pngOut(only=!!S.boothsOnly){return ExportMap.save(only)}
function setGate(id){
 if(id==='pick'||!id){$('entry').value=start?.booth?'current':S.gate;place();return}
 S.visitTrail=[];
 S.gate=id;if(Journey.ok(id))S.ticket=id;dismiss();refresh();
 if(!isRouteView())return;
 toast(S.mode==='custom'&&!S.autoRank?'入口已变更，保留手动顺序，可用 AI 重排':'已从'+start.name+'重新规划')
}
function resetFilter(filter){close();if(isRouteView()&&['must','pending','open'].includes(filter))changeView('wish');if(bigMap.open)leaveBigMap();S.filter=filter;$('search').value='';renderList();$('list').scrollTop=0;window.phoneHome?.show('list')}
let deletion=null,undoTimer;
function forgetRemoval(){
  clearTimeout(undoTimer);deletion=null;$('undoBox').hidden=true
}
function remove(id){
 const a=item(id);if(!a)return;
 const more=S.items.some(b=>b!==a&&b.booth===a.booth);
 question('从心愿单删除这件展品？',a.booth+'　'+a.title+'。地图和路线将同步更新，CPP 原收藏不受影响。'+(more?'同摊的其他展品会保留。':''),'确认删除',()=>{
   const at=S.items.indexOf(a);if(at<0)return;
   forgetRemoval();
   deletion={a,at,next:S.items[at+1]?.uid,prev:S.items[at-1]?.uid,demo:S.demo,manualSlot:S.manualOrder?.indexOf(id),
     plan:isPlanned(),panel:S.panel,pin:S.pins[a.booth],laterSlot:S.deferred.indexOf(a.booth),trailSlot:S.visitTrail.indexOf(a.booth)};
   S.items.splice(at,1);if(!S.items.length)S.demo=false;
   dismiss();refresh();$('toast').hidden=true;
   $('undoText').textContent='已删除 '+a.booth+' · '+a.title;
   $('undoBox').hidden=false;undoTimer=setTimeout(forgetRemoval,14000)
 })
}
on('undoDelete',()=>{
 if(!deletion)return;
 const {a,at,prev,next,demo}=deletion;
 if(S.items.some(b=>sameItem(a)===sameItem(b))||S.items.length>=2000){
   forgetRemoval();toast('已存在相同展品或清单已满。');return
 }
 const after=S.items.findIndex(v=>v.uid===next),before=S.items.findIndex(v=>v.uid===prev);
 if(!S.items.length&&deletion.plan){S.routePlanned=true;S.panel=deletion.panel}
 S.items.splice(after>=0?after:before>=0?before+1:at,0,a);S.demo=demo;
 if(S.manualOrder&&!S.manualOrder.includes(a.uid))S.manualOrder.splice(deletion.manualSlot>=0?deletion.manualSlot:at,0,a.uid);
 if(deletion.pin&&!S.pins[a.booth])S.pins[a.booth]=deletion.pin;
 if(deletion.laterSlot>=0&&!S.deferred.includes(a.booth)){
   S.deferred.splice(deletion.laterSlot,0,a.booth);
   if(deletion.trailSlot>=0&&!S.visitTrail.includes(a.booth))S.visitTrail.splice(deletion.trailSlot,0,a.booth);
 }
 forgetRemoval();dismiss();refresh();toast('已恢复 '+a.booth)
});
function activeOrigin(){return start?.booth?boothIndex.get(start.booth):null}
function followsAI(){return S.mode==='custom'&&!!S.autoRank}
function laterTag(g){
 return g.deferred?'<span class="tag laterTag">'+(g.onWay?'顺路回访':'待回访')+'</span>':''
}
function nextLabel(g){
 if(g?.onWay)return '顺路回访 ';
 if(g?.deferred)return trip.length===1&&g===activeOrigin()?'待回访 ':'回访 ';
 return visited.length||start?.booth?'下一站 ':'首站 '
}
function stopButtons(g){
 if(g.done)return button("restore","恢复为未逛","btn wide","Undo2",g.booth);
 if(!isRouteView())return button("finish","已逛完","btn ink wide","Check",g.booth);
 const multiple=g.items.filter(a=>!a.done).length>1;
 const clock='<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
 const wait=g.deferred&&trip.length===1?
   button('cancelLater','取消推迟','btn laterBtn','Undo2',g.booth):
   button('later',clock+(g.deferred?'再次推迟':'稍后再逛'),'btn laterBtn','',g.booth);
 const tip=g.deferred?'<div class="returnNote"><span>'+(g.onWay?'顺路经过，看看队伍吧':'已保留，待回访')+'</span>'+
   (trip.length>1?button('cancelLater','取消推迟','link',null,g.booth):'')+'</div>':'';
 return tip+followChoice()+'<div class="dfoot stopActions">'+wait+
   button('finish',multiple?'整摊已逛完':'已逛完','btn finishBtn','Check',g.booth)+'</div>'
}
function goHomeAfterStop(){
 close();dismiss();
 if(bigMap.open)leaveBigMap();
 window.phoneHome?.show('home');if(isRouteView())fit();refresh(true,true)
}
function deferVisit(booth){
 const g=group(booth);
 if(!isRouteView()||!g||g.done||!g.pos)return;
 if(!S.autoRank&&S.manualOrder)S.rankBackup=S.manualOrder.slice();
 S.mode='custom';S.autoRank=true;S.followAI=true;
 S.deferred=S.deferred.filter(b=>b!==booth).concat(booth);
 S.visitTrail=S.visitTrail.filter(b=>b!==booth).concat(booth);
 goHomeAfterStop();
 const next=trip[0];
 toast(next&&next.booth!==booth?booth+' 已保留，先去 '+next.booth:booth+' 已保留，等队伍短些再来')
}
function cancelLater(booth){
 if(!S.deferred.includes(booth))return;
 S.deferred=S.deferred.filter(b=>b!==booth);
 S.visitTrail=S.visitTrail.filter(b=>b!==booth);
 close();dismiss();refresh(true,true);
 toast(booth+' 已取消推迟，恢复正常排序')
}
function followChoice(){
 if(!isRouteView())return "";
 if(trip.length<2)return '';
 // Offer automatic planning on a first visit. An explicit sort or drag wins.
 const on=(followsAI()&&S.followAI!==false)||(S.mode==='short'&&S.followAI!==false&&!isSmart()&&!S.manualOrder);
 return '<label class="followChoice" title="逛完后用 AI 重排"><input type="checkbox" class="followCheck" '+(on?'checked':'')+' aria-label="逛完后用 AI 重排"><span>逛完后用 AI 重排<small>推迟时，AI 会自动从这摊重新规划</small></span><b class="followShort" aria-hidden="true">重排</b>'+ic('Sparkle')+'</label>'
}
function finishVisit(booth,id){
 const g=group(booth);
 if(!g||g.done)return;
 for(const a of g.items)if(!id||a.uid===id)a.done=true;
 const whole=g.items.every(a=>a.done);
 if(whole&&isPlanned())Passages.mark(S,g,tripInfo);
 if(whole)S.deferred=S.deferred.filter(b=>b!==booth);
 if(whole&&g.pos){
   S.visitTrail=(S.visitTrail||[]).filter(b=>b!==booth).concat(booth);
   const choice=!id&&isRouteView()&&($('dlg').open?$('dlg'):$('bubble').hidden?$('routebar'):$('bubble')).querySelector('.followCheck');
   if(choice){
     if(choice.checked){
       if(!S.autoRank&&S.manualOrder)S.rankBackup=S.manualOrder.slice();
       S.autoRank=true;S.mode='custom';
     }else if(followsAI()){
       S.autoRank=false;S.rankBackup=null;
     }
     S.followAI=choice.checked;
   }
 }
 if(!id)goHomeAfterStop();
 else {close();dismiss();refresh()}
 const next=trip[0];
 if(!isRouteView())return toast(whole?'已逛完 '+booth:'已勾选 1 件展品');
 if(whole&&next?.onWay)return toast('顺路经过 '+next.booth+'，可以回去看看了');
 if(whole&&next?.deferred)return toast('已逛完 '+booth+'，接下来回访 '+next.booth);
 if(whole&&g.pos&&next&&followsAI())return toast(tripInfo.advice&&tripInfo.direct===0?'先去 '+next.booth+'，'+tripInfo.advice.short:'已从 '+booth+' 重排，下一站 '+next.booth);
 const note=next?'，下一站 '+next.booth:pending.length?'，还有摊位待定位':visited.length===groups.length?'，全部逛完啦':'';
 toast((whole?'已逛完 '+booth:'已勾选 1 件展品')+note)
}
function visitHistory(){
 const order=new Map((S.visitTrail||[]).map((b,i)=>[b,i]));
 const past=groups.filter(g=>g.items.some(a=>a.done)).sort((a,b)=>(order.get(b.booth)??-1)-(order.get(a.booth)??-1));
 modal('已逛记录','<p>已逛展品仍保留在心愿单中。误点后可以恢复。</p>'+
   '<div class="visitLog">'+past.map(g=>'<div><span><b>'+esc(g.booth)+(g===activeOrigin()?' · 当前起点':'')+'</b><small>'+
     g.items.filter(a=>a.done).map(a=>esc(a.title)).join('、')+'</small></span>'+
     button('restore','恢复','btn','Undo2',g.booth)+'</div>').join('')+'</div>'+
   (past.length?'':'<p>还没有已逛记录。</p>')+end(past.length||S.deferred.length?button('reset','重置全部进度','link'):'',button('close','关闭','btn ink')))
}
function restoreVisit(booth){
 const g=group(booth);if(!g)return;
 for(const a of g.items)a.done=false;
 Passages.unmark(S,booth);
 if(!g.deferred)S.visitTrail=(S.visitTrail||[]).filter(b=>b!==booth);
 close();dismiss();refresh(true,true);toast('已恢复 '+booth+(isPlanned()?'，路线已更新':''))
}
function aiRank(){
 if(!start)return toast('请先选入场口');
 if(!trip.length)return toast('请先添加待逛摊位并确认位置');
 if(!followsAI())S.rankBackup=S.manualOrder?.slice()||ordered.map(a=>a.uid);
 S.manualOrder ||= ordered.map(a=>a.uid);
 S.mode='custom';S.autoRank=true;S.followAI=true;
 dismiss();refresh(true,true);
 toast(tripInfo.advice?.hint||'已从'+start.name+'安排 '+trip.length+' 摊，可继续拖动调整')
}
function undoRank(){
 if(!S.rankBackup)return;
 S.manualOrder=S.rankBackup;S.rankBackup=null;S.autoRank=false;
 dismiss();refresh(true,true);toast('已恢复手动顺序')
}
function switchMode(mode){
 if(mode==='custom'&&(S.mode!=='custom'||S.autoRank)){
   S.manualOrder=S.rankBackup||S.manualOrder||ordered.map(a=>a.uid);
   S.autoRank=false;S.rankBackup=null;S.mode=mode;
   dismiss();refresh(true,true);return
 }
 if(mode==='short')S.followAI=false;
 if(S.mode===mode)return;
 S.mode=mode;
 dismiss();refresh(true,true)
}
function priority(id){
 const rows=WishOrder.byBooth(ordered).map(list=>list[0]),idx=rows.findIndex(a=>a.uid===id);
 if(idx<0||S.mode!=='custom')return;
 const a=rows[idx];
 modal('调整优先级',`<p>${esc(a.booth)}　${esc(a.title)}</p>
 <form id="rankForm"><label class="field">移到第几位（共 ${rows.length} 摊待逛）<input type="number" inputmode="numeric" id="rank" min="1" max="${rows.length}" value="${idx+1}" required></label>
 ${end(button('topRank','置顶','link'),f(),button('close','取消'),'<button type="submit" class="btn primary">确认移动</button>')}</form>`);
 actions.topRank=()=>{$('rank').value=1;$('rankForm').requestSubmit()};
 $('rankForm').onsubmit=e=>{
   e.preventDefault();const n=Number($('rank').value)-1;close();
   shiftItem(id,rows[n].uid,n>idx,true)
 };
 $('rank').focus();$('rank').select()
}
function shiftItem(id,target,after,focus=false){
 if(S.mode!=='custom'||item(id)?.done||item(target)?.done)return;
 S.manualOrder=WishOrder.moveBooth(WishOrder.manual(S.items,S.manualOrder),id,target,after).map(a=>a.uid);
 S.autoRank=false;S.rankBackup=null;
 dismiss();refresh();
 const n=WishOrder.byBooth(ordered).findIndex(list=>list[0].uid===id);
 $('shiftStatus').textContent=item(id).booth+' 已排到第 '+(n+1)+' 位';
 const handle=$('list').querySelector('[data-id="'+id+'"] .grip');
 if(focus&&handle){handle.focus({preventScroll:true});handle.scrollIntoView({block:'nearest'})}
}
const actions={
 appearance:()=>Appearance.menu(),booths:()=>BoothView.toggle(),profiles:()=>Profiles.menu(),
 passage:code=>PassagePanel.settings(code),legView:()=>PassagePanel.toggle(),
 catalog:()=>openDirectory($('search').value),
 fromGate:()=>{S.visitTrail=[];dismiss();fit();refresh();openItinerary()},
 cppGuide,cppPaste,parseCPP,mobileHome,webPocket,offlinePocket,loadPocket:()=>$('loadPocket').click(),
 close:()=>{loadId++;close()},continueVisit:()=>{actions.close();window.phoneHome?.show('home')},import:()=>$('xlsx').click(),parse:parseText,paste,cpp,share,guide,more:manage,
 save:exportMenu,txt:textOut,copyList:OfflineTools.copyList,offline:OfflineTools.menu,prepareOffline:OfflineTools.retry,png:()=>pngOut(false),boothPng:()=>pngOut(true),upload:()=>$('photo').click(),choosePhoto:()=>$('photo').click(),mapInfo:mapMenu,ocr,stopScan:()=>{loadId++;mapReport()},
 defaultMap:()=>question('恢复示意图？','会从本机移除当前场地图及其标点，保留心愿单。','恢复',()=>installMap(null)),
 reset:()=>question('重置进度？','已逛和待回访标记都会清除，展品和地图将保留。','重置',()=>{S.items.forEach(a=>a.done=false);if(S.dayPlan)S.dayPlan.spent={};S.visitTrail=[];S.deferred=[];refresh(true,true)}),
 clear:()=>{const clear=()=>{forgetRemoval();S.manualOrder=null;S.visitTrail=[];S.deferred=[];S.items=[];S.pins={};delete S.dayPlan;delete S.passage;S.demo=false;S.routePlanned=false;S.panel='wish';S.event='本机清单';dismiss();refresh(true,true)};if(S.demo){close();clear()}else question('清空当前心愿单？','这会清除本机的展品和标点，CPP 收藏不受影响。','清空',clear)},
 priority,demo:()=>{close();forgetRemoval();S.items=samples();delete S.dayPlan;delete S.passage;S.demo=true;S.routePlanned=false;S.panel='wish';S.pins={};S.manualOrder=null;S.visitTrail=[];S.deferred=[];refresh(true,true)},
 itinerary:()=>openItinerary(),fromPlan:b=>{close();locateStop(b)},planStart:()=>{close();actions.start()},correctGate:()=>{close();place()},savePlan:()=>exportMenu(),planAdd:()=>{close();edit()},
 add:()=>edit(),edit,remove,loc:b=>locateStop(b),mark:b=>locateStop(b,false),place,dismiss,gate:setGate,
  visit:id=>{const a=item(id);if(a&&!a.done)finishVisit(a.booth,id)},
  unvisit:unvisitItem,detail:showWorkDetail,rowMore,
 
 finish:b=>finishVisit(b),later:deferVisit,cancelLater,laterList:()=>resetFilter('later'),history:visitHistory,restore:restoreVisit,aiRank,undoRank,
 todo:()=>resetFilter('pending'),all:()=>resetFilter('all'),must:()=>resetFilter('must'),open:()=>resetFilter('open'),
 firstPin:()=>place(pending[0]?.booth),placeStart:()=>place(),customPos:()=>place(),start:()=>{if(start){window.phoneHome?.expose();center(start.x*W,start.y*H);toast('当前起点为'+start.name)}else place()},
 in:()=>zoomAt(1.35),out:()=>zoomAt(1/1.35),fit:()=>{dismiss();fit(true);draw()}
};
document.addEventListener('click',e=>{
  if(e.detail&&performance.now()<noClickUntil){e.preventDefault();e.stopImmediatePropagation();return}
  if(!e.target.closest('.cardact')){
    document.querySelectorAll('#list .rowMore').forEach(el=>{el.hidden=true});
    document.querySelectorAll('#list .moreAct').forEach(el=>el.setAttribute('aria-expanded','false'));
  }
  let b=e.target.closest('[data-do]');if(b&&Object.hasOwn(actions,b.dataset.do))actions[b.dataset.do](b.dataset.v)
},true);
for(let k of ['in','out','fit'])on(k,()=>actions[k]());
$('search').oninput=renderList;

$('entry').onchange=e=>setGate(e.target.value);
for(const mode of Object.keys(modeNames))on(mode,()=>switchMode(mode));
$('strategy').onchange=e=>{
 S.followAI=false;S.smart={...S.smart,[S.mode]:e.target.value==='smart'};dismiss();refresh(true,true)
};

$('sortHint').onchange=e=>{if(e.target.id==='mustFirst'){S.mustFirst=e.target.checked;dismiss();refresh()}};
$('xlsx').onchange=e=>{let file=e.target.files[0];e.target.value='';readList(file)};
$('photo').onchange=e=>{let file=e.target.files[0];e.target.value='';readMap(file)};
$('dlg').oncancel=()=>{loadId++};
$('dlg').addEventListener('close',()=>forgetSheet('dlg'));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('dlg').open&&!bigMap.open)dismiss()});
document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()});
document.addEventListener('drop',e=>{if(!e.dataTransfer.files.length)return;e.preventDefault();let file=e.dataTransfer.files[0];if(/\.(xlsx?|csv|tsv)$/i.test(file.name))readList(file);else readMap(file)});
async function init(){
 const loaded=await Profiles.open();
 if(loaded){S=loaded.state;M=loaded.map}
 S.arrival="inside";if(!S.routePlanned)S.boothsOnly=false;
 if(!Journey.ok(S.ticket))S.ticket=Journey.ok(S.gate)?String(S.gate):'0';
 if(!Object.hasOwn(modeNames,S.mode))S.mode='short';
 delete S.budget;
 delete S.aiGate;
 if(!Array.isArray(S.visitTrail))S.visitTrail=[];
 if(!Array.isArray(S.deferred))S.deferred=[];
 S.smart={short:!!S.smart?.short};
 const openPaste=!location.hash&&new URLSearchParams(location.search).has('paste');
 S.filter='all';ready=true;indexMap();refresh(false);setupPocket();PassagePanel.watch();OfflineTools.start();
 if(openPaste&&!$('dlg').open)paste()
}
init();
function indexMap(){
 W=M?.w||1120;H=M?.h||840;
 $('base').innerHTML=M?'<img draggable="false" alt="导入的场地图">':Atlas.pic();if(M)$('base').firstChild.src=M.src;
 $('world').style.width=W+'px';$('world').style.height=H+'px';
 $('wire').setAttribute('viewBox','0 0 '+W+' '+H);
 labels=new Map();if(M)for(const l of M.labels){
   let id=key(l.text);if(!id)continue;
   if(!labels.has(id))labels.set(id,l);
   else {let p=labels.get(id);if(p&&Math.hypot(p.x-l.x,p.y-l.y)>.025)labels.set(id,null)}
 }
 entrances=[];
 if(!M||M.known)entrances=Atlas.gates.map(([name,x,y,gx,gy],j)=>({name,id:String(j),x:M?gx/1179:x/1120,y:M?gy/1166:y/840}));
 else for(const [n,p] of labels){if(p&&/入口$/.test(n)&&n.length<=16&&entrances.length<18){
   if(!entrances.some(h=>Math.hypot(h.x-p.x,h.y-p.y)<.03))entrances.push({name:p.text,id:'ocr'+n,x:p.x,y:p.y,auto:true})
 }}
 if(S.custom)entrances.push({...S.custom,id:'own',name:'自定起点'});
 if(!entrances.some(g=>g.id===S.gate))S.gate=entrances.find(g=>g.id===S.ticket)?.id||entrances[0]?.id||'';
 fit();
}
function locate(code){
 if(Object.hasOwn(S.pins,code))return {...S.pins[code],level:'手动',hall:Atlas.hallName(code)};
 const l=labels.get(key(code));
 if(l)return {x:l.x,y:l.y,level:'识别待核',hall:Atlas.hallName(code)};
 if(!M||M.known)return Atlas.locate(code,M?.known);
 return null
}
function calc(){
 normalizeWishState();
 start=entrances.find(h=>h.id===S.gate);let entries=new Map();
 S.items.forEach(a=>{if(!entries.has(a.booth))entries.set(a.booth,[]);entries.get(a.booth).push(a)});
 groups=[...entries].map(([booth,items])=>{
   const pos=locate(booth),un=items.filter(a=>!a.done),live=un.length?un:items;
   const heats=live.map(a=>a.heat).filter(Number.isFinite);
   return {booth,items,done:!un.length,must:live.some(a=>a.must),urgent:live.some(a=>a.urgent),heat:heats.length?Math.max(...heats):null,pos,hall:pos?.hall||'',x:pos?.x*W,y:pos?.y*H}
 });
 pending=groups.filter(g=>!g.done&&!g.pos);visited=groups.filter(g=>g.done);
 boothIndex=new Map(groups.map(g=>[g.booth,g]));
 const later=new Set(S.deferred);
 for(const g of groups)g.deferred=!g.done&&later.has(g.booth);
 S.deferred=[...later].filter(b=>boothIndex.get(b)?.deferred);
 S.visitTrail=(S.visitTrail||[]).filter(b=>boothIndex.get(b)?.done||boothIndex.get(b)?.deferred);
 const here=WishOrder.current(S,groups);
 if(here)start={id:'current',name:here.booth,booth:here.booth,x:here.pos.x,y:here.pos.y};
 const planned=planForTime(S,groups);
 ordered=planned.rows.filter(a=>!a.done);trip=planned.trip;tripInfo=planned.info;
 
 trip.forEach((g,i)=>g.n=i+1);
 setDisplayStops()
}
// Preview and navigation must use the same ranking, clock and hall geometry.
// Preview callers pass copies so cancelling can't change priorities or labels.
function planForTime(state,list){
 if(!state.routePlanned){
   const rows=state.items.filter(a=>!a.done);
   return {rows,trip:[],info:Passages.make(Passages.clock(state),null,[],passageLeg,!M||!!M.known)}
 }
 const entry=start?{id:start.id,x:start.x*W,y:start.y*H}:null;
 const known=!M||!!M.known;
 const ai=known&&state.mode==='custom'&&(!state.manualOrder||!!state.autoRank);
 const time=Passages.clock(state,Date.now(),visited.length,ai);
 const policy=known?{time,peak:time.peak,leg:passageLeg,
   step:(minute,prev,next)=>Passages.step(time,minute,prev,next,passageLeg),
   peakAt:minute=>time.plan.closed||Passages.advance(Passages.afterRest(minute,time.plan),time.plan.walk,time.plan.breaks)>=900
 }:null;
 const hand=state.mode==='custom'?WishOrder.customRows(state,list,entry,policy):state.items;
 const result=WishOrder.arrange(hand,list,entry,state.mode,isSmart(),state.mode==='short'&&state.mustFirst!==false);
 result.info=Passages.make(time,WishOrder.current(state,list)||entry,result.trip,passageLeg,known);
 return result
}
function item(id){return S.items.find(a=>a.uid===id)}
function group(b){return groups.find(g=>g.booth===b)}
function refresh(store=true,back=false){
 if(back){$('search').value='';S.filter='all';$('list').scrollTop=0}
 calc();
 BoothView.apply();
 $('entry').innerHTML=(!entrances.length?'<option value="">请标记入口</option>':'')+entrances.map(e=>`<option value="${esc(e.id)}">${esc(Journey.ok(e.id)?Journey.tickets[e.id]:e.name)}${e.auto?' · 待核':''}</option>`).join('')+'<option value="pick">在图上选起点</option>';
 if(start?.booth)$('entry').prepend(new Option('从 '+start.booth+' 出发','current'));
 $('entry').value=start?.booth?'current':S.gate;
 for(const k of Object.keys(modeNames))$(k).setAttribute('aria-pressed',S.mode===k);
 $('intelligent').setAttribute('aria-pressed',String(followsAI()));
 if(followsAI())$('custom').setAttribute('aria-pressed','false');
 const manual=S.mode==='custom', must=ordered.some(a=>!a.done&&a.must);
 $('strategyBox').hidden=S.mode!=='short';
 if(S.mode==='short'){
   $('strategy').innerHTML=strategies[S.mode].map((s,i)=>'<option value="'+(i?'smart':'normal')+'">'+s+'</option>').join('');
   $('strategy').value=isSmart()?'smart':'normal'
 }
 const note=!start?'选好入口后可智能排序':!trip.length?'暂无可规划的摊位':S.autoRank?(tripInfo.advice?.hint||(start.booth?'从 '+esc(start.booth)+' 出发，按距离和热度重排':'已结合入口、位置和热度，可拖动调整')):'已保存手动顺序，拖动手柄可调整';
 $('sortHint').innerHTML=manual?
   '<span>'+note+'</span>'+(S.rankBackup?button('undoRank','撤销 AI 排序','link'):''):
   '<span>'+(S.mode==='hot'?'热度从高到低，未知排最后':!start?'标记入口后可按距离排序':'')+'</span>'+
   (S.mode==='short'&&must?'<label><input type="checkbox" id="mustFirst" '+(S.mustFirst!==false?'checked':'')+'>必买优先</label>':'');
 $('list').classList.toggle('manual',manual);
 $('compass').hidden=!!M&&!M.known;
 present();
 if(store)save()
}
function renderList(){renderWishTree()}
function renderRoute(){
 const show=isRouteView()&&!S.boothsOnly;
 if(show)PassagePanel.map();
 else $('mapkey').replaceChildren();
 $('mapkey').hidden=!show;
 renderNext();
 syncStops();
}
const bigMap=$('bigMap'),view=$('view'),stage=$('stage');
const smallMap=()=>matchMedia('(max-width:930px), (pointer:coarse)').matches;
let zoom=1,scale=1,dx=0,dy=0,viewW=0,viewH=0,fitW=0,fitH=0;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
function layout(focus){
 const w=view.clientWidth,h=view.clientHeight;
 if(!w||!h||!W||!H)return;
 const slim=!bigMap.open&&document.documentElement.classList.contains('tallList')&&phoneWidth();
 const mobile=w<660,top=slim?8:bigMap.open?12:mobile?34:58,bottom=slim?12:bigMap.open?12:mobile?(isRouteView()?38:6):52;
 const edge=!bigMap.open&&typeof window!=='undefined'&&window.phoneHome?.widePreview() ? 6 : mobile?20:50;
 const fitScale=Math.min(Math.max(1,w-edge)/W,Math.max(1,h-top-bottom)/H);
 scale=fitScale*zoom;
 dx=w/2-(focus?.x??W/2)*scale;dy=focus?h/2-focus.y*scale:top+(h-top-bottom-H*scale)/2;
 viewW=w;viewH=h;fitW=W;fitH=H;
}
function reduceMotion(){try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch{return true}}
function viewSnap(){return {zoom,dx,dy,scale}}
function restoreView(s){zoom=s.zoom;dx=s.dx;dy=s.dy;scale=s.scale;applyView()}
let zoomAnim=0;
function stopZoomAnim(){if(zoomAnim){cancelAnimationFrame(zoomAnim);zoomAnim=0}}
function animateView(from,to,done){
  stopZoomAnim();
  if(reduceMotion()||(Math.abs(from.zoom-to.zoom)<.001&&Math.abs(from.dx-to.dx)<.4&&Math.abs(from.dy-to.dy)<.4)){
    restoreView(to);draw();done?.();return
  }
  const t0=performance.now(),dur=250;
  const step=now=>{
    const t=Math.min(1,(now-t0)/dur),e=1-(1-t)**3;
    zoom=from.zoom+(to.zoom-from.zoom)*e;
    dx=from.dx+(to.dx-from.dx)*e;
    dy=from.dy+(to.dy-from.dy)*e;
    scale=from.scale+(to.scale-from.scale)*e;
    applyView();draw();
    if(t<1)zoomAnim=requestAnimationFrame(step);
    else{zoomAnim=0;restoreView(to);draw();done?.()}
  };
  zoomAnim=requestAnimationFrame(step);
}
function fit(animate=false){
  const from=viewSnap();
  zoom=1;layout();applyView();
  const to=viewSnap();
  if(!animate||reduceMotion())return;
  restoreView(from);animateView(from,to);
}
function viewportFocus(){return {x:(viewW/2-dx)/scale,y:(viewH/2-dy)/scale}}
function constrainAxis(pos,size,frame){
 const edge=Math.min(frame*.27,75);
 return clamp(pos,Math.min((frame-size)/2,frame-size-edge),Math.max((frame-size)/2,edge))
}
function applyView(){
 if(!viewW||!viewH)return;
 dx=constrainAxis(dx,W*scale,viewW);dy=constrainAxis(dy,H*scale,viewH);
 $('world').style.transform=`translate3d(${dx}px,${dy}px,0) scale(${scale})`;
 $('world').style.setProperty('--inv',1/scale);
 stage.classList.toggle('compactPins',W*scale<520&&viewW<700);
 const ratio=Math.round(zoom*100)+'%';
 if($('ratio').textContent!==ratio)$('ratio').textContent=ratio;
 $('in').disabled=$('moreMap').disabled=zoom>=11.999;
 $('out').disabled=$('lessMap').disabled=zoom<=.751;
}
function updateTransform(mult,fromX,fromY,toX=fromX,toY=fromY){
 const next=clamp(zoom*mult,.75,12),k=next/zoom;
 dx=toX-(fromX-dx)*k;dy=toY-(fromY-dy)*k;zoom=next;scale*=k;
 applyView()
}
function zoomAt(mult,x=view.clientWidth/2,y=view.clientHeight/2){
 const from=viewSnap();
 updateTransform(mult,x,y);
 const to=viewSnap();
 if(reduceMotion()){draw();return}
 restoreView(from);animateView(from,to);
}
function panTo(x,y){
 dx=view.clientWidth/2-x*scale;dy=view.clientHeight*.41-y*scale;applyView()
}
function center(x,y){
 const from=viewSnap();
 const target=bigMap.open?2.25:1.5;
 if(zoom<target)updateTransform(target/zoom,view.clientWidth/2,view.clientHeight/2);
 panTo(x,y);
 const to=viewSnap();
 if(reduceMotion()){draw();return}
 restoreView(from);animateView(from,to);
}
let previewView=null,prevScroll=0,lastTap=null,drawFrame=0;
function syncStops(){
 if(!bigMap.open)return;
 if(!isRouteView()||S.boothsOnly)return BoothView.strip();
 const strip=$('bigStops'),before=strip.scrollLeft;
 const p=journey();
 const first=trip[0]||stops.find(s=>s.pos);
 $('firstMap').hidden=!first;
 $('firstMap').querySelector('span').textContent=trip.length?nextLabel(trip[0]).trim():'首摊';
 strip.innerHTML=(start?button('start',esc(p.native&&!p.shortcut?p.ticket:start.booth?'当前 '+start.booth:start.name),'bigGate',start.booth?'Locate':'Flag'):'')+
   trip.slice(0,150).map((g,i)=>button('loc','<b>'+(i+1)+'</b>'+esc(g.booth)+(g.deferred?'·回访':''),active===g.booth?'on':'jump','',g.booth)).join('')+
   (trip.length>150?button('itinerary','全部路线','jump'):'');
 strip.hidden=!strip.children.length;strip.scrollLeft=before;
 if(active){
   const btn=strip.querySelector('.on');
   if(btn)strip.scrollLeft+=btn.getBoundingClientRect().left-strip.getBoundingClientRect().left-(strip.clientWidth-btn.offsetWidth)/2
 }
}
function openBigMap(x,y){
 if(!ready||bigMap.open)return;
 const old=viewportFocus();
 previewView={zoom,focus:old,w:W,h:H,map:M};
 prevScroll=window.scrollY;
 const routing=isRouteView()&&!S.boothsOnly;
 const focus=Number.isFinite(x)&&Number.isFinite(y)?{x,y}:active&&group(active)?.pos?group(active):zoom>1.05?old:(routing&&trip[0])||{x:W/2,y:H/2};
 cancelGesture();
 $('bigFoot').before(stage);
 bigMap.append($('toast'));
 document.documentElement.classList.add('bigViewing');
 bigMap.showModal();syncStops();
 rememberSheet('map',()=>leaveBigMap());
 layout();applyView();
 const from=viewSnap();
 zoom=clamp(Math.max(previewView.zoom,smallMap()?2.15:1.5,Math.min(2.65,Math.max(viewW/(scale*W),viewH/(scale*H)))),1,12);
 layout(focus);applyView();if(routing&&!Number.isFinite(x)&&PassagePanel.one())PassagePanel.frameNext();
 const to=viewSnap();
 restoreView(from);animateView(from,to);lastTap=null;
 $('exitMap').focus({preventScroll:true});
}
function leaveBigMap(){
 if(!bigMap.open)return;
 cancelGesture();lastTap=null;
 if(active||pick)dismiss();
 bigMap.close();
 forgetSheet('map');
 document.documentElement.classList.remove('bigViewing');
 $('stageAnchor').before(stage);
 document.body.append($('toast'));
 const v=previewView;previewView=null;
 const from=viewSnap();
 if(v&&v.w===W&&v.h===H&&v.map===M&&v.zoom!==1){zoom=v.zoom;layout(v.focus);applyView()}
 else fit();
 const to=viewSnap();
 restoreView(from);animateView(from,to);
 $('openMap').focus({preventScroll:true});window.scrollTo(0,prevScroll)
}
on('openMap',()=>openBigMap());
on('exitMap',leaveBigMap);
on('firstMap',()=>{let g=trip[0]||stops.find(s=>s.pos);if(g)locateStop(g.booth)});
bigMap.addEventListener('cancel',e=>{e.preventDefault();leaveBigMap()});
bigMap.addEventListener('keydown',e=>{
 if($('dlg').open)return;
 if(e.key==='+'||e.key==='=')actions.in();else if(e.key==='-')actions.out();else if(e.key==='0')actions.fit();else return;
 e.preventDefault()
});
const coords=(x,y)=>'left:'+x+'px;top:'+y+'px';
const points=()=>start?[activeOrigin()||{x:start.x*W,y:start.y*H},...trip]:[];
function labelCoversHall(g,sc,left,wide,pad,tall){
 if(M||g.y*sc<tall*3)return false;
 return Atlas.halls.some((_,j)=>{
   const p=Atlas.hallLabel(j),h=(p.x-g.x)*sc*(left?-1:1);
   return h+44*sc>pad&&h-44*sc<wide+pad&&Math.abs(p.y-g.y)*sc<30*sc+tall;
 });
}
function clusterName(a){
 if(a.length===2)return a.map(g=>g.booth).join(' / ');
 return a[0].booth+(a.length>1?' +'+(a.length-1):'')
}
function draw(){
 if(!(scale>0))return;
 const only=!isRouteView()||!!S.boothsOnly;
 const single=!only&&PassagePanel.one();
 const legs=only?[]:single?tripInfo.legs.slice(0,1):tripInfo.legs;
 const closed=!only&&tripInfo.known&&(tripInfo.time.peak||tripInfo.legs[0]?.peak);
 const warning=closed?`<g transform="translate(${M?W*341/1179:315} ${M?H*643/1166:423}) scale(${1/scale})" aria-label="4、5 馆直连关闭">
    <circle r="9" fill="#c13819" stroke="white" stroke-width="2"/><path stroke="white" stroke-linecap="round" stroke-width="3" d="M-4 0H4"/>
    ${scale>=1.15?'<text x="13" y="4" text-anchor="start" font-size="12" font-weight="700" fill="#a23316" stroke="white" stroke-width="4" paint-order="stroke">关闭</text>':''}</g>`:'';
 $('wire').innerHTML=only?'':RouteLanes.svg(legs,scale)+warning+(single?'':PassagePanel.exitPath(tripInfo,scale));
 const clusters=new Map(),here=only?null:activeOrigin();
 // A pin can represent several booths in a single hall/zone. Keep their
 // shared coordinates intact, including when only some have been visited.
 const source=only?groups:stops;
 source.filter(g=>g.pos&&(!single||g===trip[0]||g.booth===active)).forEach(g=>{const id=g.x+':'+g.y;if(!clusters.has(id))clusters.set(id,[]);clusters.get(id).push(g)});
 let out='';
 for(const a of clusters.values()){
   const g=a.find(g=>g.booth===active)||(only&&a.find(p=>!p.done))||a[0];
   const title=clusterName(g!==a[0]?[g,...a.filter(v=>v!==g)]:a);
   const shared=here&&here.x===g.x&&here.y===g.y,star=!only&&trip[0]&&a.includes(trip[0]);
   const on=g.booth===active,back=a.every(p=>p.deferred);
   const raised=labelCoversHall(g,scale,g.x/W>.68,Math.min(154,title.length*11+18),16,13);
   const done=a.filter(p=>p.done).length;
   const status=only?(done===a.length?'allDone':done?'mixedVisit':'notDone'):'';
   const state=only?(done===a.length?'，已逛':done?'，'+a.map(p=>p.booth+(p.done?' 已逛':p.deferred?' 待回访':' 未逛')).join('，'):'，未逛'):'';
   const symbol=only?(done===a.length?ic('Check'):done?ic('Check')+'<i></i>':'<i></i>'):
     a.length===2&&a[0].n&&a[1].n?a.map(p=>p.n).join('·'):g.n||ic('MapPin');
   out+=`<button class="pin ${status} ${star?'nextStar':''} ${raised?'raised':''} ${g.x/W>.68?'left':''} ${on?'active':''} ${shared?'atOrigin':''} ${!only&&back?'returnPin':''}" style="${coords(g.x,g.y)}" data-do="mark" data-v="${esc(star?trip[0].booth:g.booth)}" aria-label="查看摊位 ${esc(title+state)}${star?'，星标下一站 '+esc(trip[0].booth):''}${back?'，待回访':''}${shared?'，与当前起点同位置':''}"><strong>${symbol}</strong>${star?'<i class="goldStar" aria-hidden="true">'+ic('Star')+'</i>':''}<span>${esc(title)}</span></button>`
 }
 if(here&&trip.length&&!clusters.has(here.x+':'+here.y)){
   out+=`<button class="gate active herePin ${here.x/W>.6?'left':''}" style="${coords(here.x,here.y)}" data-do="start" aria-label="当前起点 ${esc(here.booth)}"><strong>${ic('Locate')}</strong><span>当前</span></button>`;
 }
 if(!only&&!here&&start){
   out+=`<button class="gate active ${start.x>.6?'left':''}" style="${coords(start.x*W,start.y*H)}" data-do="start"><strong>${ic('Flag')}</strong><span>${esc(start.name)}</span></button>`;
 }
 $('pins').innerHTML=out;
 if(typeof MarkerLayout!=='undefined')MarkerLayout.layout($('pins'),{scale,W,H,dx,dy,viewW,viewH,base:!M,closed,boothsOnly:only,simple:S.iconStyle!=='bunny',legs})
}
function dismiss(){const hadBubble=!$('bubble').hidden;active='';$('bubble').hidden=true;$('bubble').replaceChildren();$('pick').hidden=true;pick=null;$('view').classList.remove('placing');document.querySelectorAll('.entry.selected').forEach(e=>e.classList.remove('selected'));draw();if(bigMap.open)syncStops();if(hadBubble&&!bigMap.open)forgetSheet('bubble')}
function locateStop(b,focus=true){
 const nearbyIds=typeof MarkerLayout==='undefined'?[]:MarkerLayout.nearby(b);
 dismiss();const g=group(b);if(!g)return;
 if(!g.pos){place(b);return}
 window.phoneHome?.focusStop?.(g);
 active=b;if(focus)panTo(g.x,g.y);
 const plain=!isRouteView()||S.boothsOnly||g.done;
 const live=plain?g.items:g.items.filter(a=>!a.done);
 const same=(plain?groups:stops).filter(p=>p.x===g.x&&p.y===g.y&&p!==g);
 const area=g.pos.level==='片区'?'同片区':g.pos.level==='馆级'?'同馆':'同位置';
 const related=p=>button('mark',esc(p.booth)+(plain?(p.done?' ✓ 已逛':p.deferred?' ○ 待回访':' ○ 未逛'):''),'link '+(p.done?'seen':'unseen'),null,p.booth);
 const tool=(act,title,icon,value='')=>`<button type="button" class="close stopTool" data-do="${act}" data-v="${esc(value)}" aria-label="${title}" title="${title}">${ic(icon)}</button>`;
 $('bubble').innerHTML=`<div class="flex stopHead"><b>${esc(b)} · ${esc(g.pos.level)} ${esc(g.pos.zone||'')}</b>
   ${tool('place','校正位置','MapPin',b)}${tool('edit','编辑','Pencil',live[0].uid)}${tool('dismiss','关闭摊位详情','X')}</div>`+
   (!plain&&g.passageNote?'<div class="viaHint">'+esc(g.passageNote)+'</div>':'')+
   live.map(a=>'<p>'+(plain?'<b class="'+(a.done?'seen':'unseen')+'">'+(a.done?'✓ 已逛':g.deferred?'○ 待回访':'○ 未逛')+'</b>　':'')+esc(a.title)+'　'+esc(a.circle||'')+'</p>').join('')+
   (same.length?'<p>'+area+'　'+same.map(related).join(' ')+'</p>':'')+
   (nearbyIds.length?'<p>附近摊位　'+nearbyIds.map(group).filter(Boolean).map(related).join(' ')+'</p>':'')+stopButtons(g);
 $('bubble').hidden=false;$('bubble').scrollTop=0;renderList();draw();if(bigMap.open)syncStops();if(!bigMap.open&&!sheetStack.some(x=>x.kind==='bubble'))rememberSheet('bubble',()=>dismiss());
}
function place(b){
 close();dismiss();pick=b||'@';$('view').classList.add('placing');$('pick').hidden=false;$('pick').innerHTML='请点选'+(b?esc(b)+' 的位置':'入场起点')+button('dismiss','取消','');
 window.phoneHome?.expose()
}
function assign(x,y){
 if(x<0||x>1||y<0||y>1)return toast('请点在场地图范围内。');
 let id=pick;
 if(id==='@'){S.visitTrail=[];S.custom={x,y};S.gate='own';entrances=entrances.filter(g=>g.id!=='own');entrances.push({id:'own',name:'自定起点',x,y})}
 else S.pins[id]={x,y};
 dismiss();refresh();toast((id==='@'?'起点':id)+'已标记'+(isPlanned()?'，路线已更新':''))
}
const touches=new Map();
let dragged=false,noClickUntil=0;
function cancelGesture(){
 for(const id of touches.keys())if(view.hasPointerCapture(id))view.releasePointerCapture(id);
 touches.clear();dragged=false;
 if(drawFrame){cancelAnimationFrame(drawFrame);drawFrame=0}
}
function queueDraw(){
 if(!drawFrame)drawFrame=requestAnimationFrame(()=>{drawFrame=0;draw()})
}
function pair(){
 const [p,q]=touches.values();
 return {x:(p.x+q.x)/2,y:(p.y+q.y)/2,d:Math.hypot(q.x-p.x,q.y-p.y)}
}
view.onpointerdown=e=>{
 if((e.pointerType==='mouse'&&e.button!==0)||touches.size>=2)return;
 if(!touches.size)dragged=false;
 const r=view.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
 const hit=e.target.closest('button[data-do]');
 touches.set(e.pointerId,{x,y,sx:x,sy:y,act:hit?.dataset.do,value:hit?.dataset.v});
 if(touches.size===2){dragged=true;lastTap=null;stopZoomAnim()}
 try{view.setPointerCapture(e.pointerId)}catch{}
};
view.onpointermove=e=>{
 const p=touches.get(e.pointerId);if(!p)return;
 const r=view.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
 if(touches.size===2){
   const before=pair();p.x=x;p.y=y;const after=pair();
   if(before.d>=5&&after.d>=5){stopZoomAnim();updateTransform(after.d/before.d,before.x,before.y,after.x,after.y)}
   queueDraw();return
 }
 if(!dragged&&Math.hypot(x-p.sx,y-p.sy)<(e.pointerType==='touch'?7:4))return;
 dragged=true;lastTap=null;stopZoomAnim();dx+=x-p.x;dy+=y-p.y;p.x=x;p.y=y;applyView()
};
function tapMap(p){
 const {x,y,act,value}=p,px=(x-dx)/scale,py=(y-dy)/scale;
 if(pick){assign(px/W,py/H);return}
 if(act&&Object.hasOwn(actions,act)){lastTap=null;actions[act](value);return}
 const now=performance.now();
 if(lastTap&&now-lastTap.t<340&&Math.hypot(x-lastTap.x,y-lastTap.y)<34){
   lastTap=null;
   if(zoom>=5){fit(true);draw()}else zoomAt(1.65,x,y);return
 }
 lastTap={x,y,t:now};
 if(active)dismiss()
}
view.onpointerup=e=>{
 const p=touches.get(e.pointerId);if(!p)return;
 touches.delete(e.pointerId);noClickUntil=performance.now()+500;
 if(!dragged)tapMap(p);
 if(!touches.size&&drawFrame){cancelAnimationFrame(drawFrame);drawFrame=0;draw()}
};
view.onpointercancel=view.onlostpointercapture=e=>{
 if(touches.delete(e.pointerId)){dragged=true;lastTap=null;noClickUntil=performance.now()+500;queueDraw()}
};
view.addEventListener('click',e=>{
 if(e.detail&&performance.now()<noClickUntil){e.preventDefault();e.stopImmediatePropagation()}
},true);
view.addEventListener('wheel',e=>{
 e.preventDefault();const r=view.getBoundingClientRect();
 stopZoomAnim();updateTransform(Math.exp(clamp(-e.deltaY*(e.ctrlKey?.014:.002),-.4,.4)),e.clientX-r.left,e.clientY-r.top);queueDraw()
},{passive:false});
view.addEventListener('gesturestart',e=>e.preventDefault(),{passive:false});
view.addEventListener('gesturechange',e=>e.preventDefault(),{passive:false});
new ResizeObserver(()=>{
 if(!ready||!view.clientWidth||!view.clientHeight)return;
 if(viewW===view.clientWidth&&viewH===view.clientHeight&&fitW===W&&fitH===H)return;
 const keep=viewW&&viewH&&W===fitW&&H===fitH&&zoom!==1;
 if(keep){const focus=viewportFocus();layout(focus);applyView()}else fit(false);
 draw()
}).observe(view);
const field=(id,label,val='',pl='',type='text')=>`<label class="field">${label}<input type="${type}" id="${id}" value="${esc(val)}" placeholder="${esc(pl)}" ${type==='number'?'min="0" max="1000000000" step="any"':'maxlength="240"'}></label>`;
function rowMore(id){
  const line=[...document.querySelectorAll('#list .workLine')].find(el=>el.dataset.work===id);
  if(!line)return;
  const box=line.querySelector('.rowMore'),btn=line.querySelector('.moreAct'),open=box.hidden;
  document.querySelectorAll('#list .rowMore').forEach(el=>{el.hidden=true});
  document.querySelectorAll('#list .moreAct').forEach(el=>el.setAttribute('aria-expanded','false'));
  box.hidden=!open;btn.setAttribute('aria-expanded',String(open));
}
function showWorkDetail(id){
  const a=item(id);if(!a)return;
  const g=group(a.booth);
  if(g?.pos){locateStop(g.booth,true);return}
  const works=(g?.items||[a]).map(w=>'<p><b class="'+(w.done?'seen':'unseen')+'">'+(w.done?'✓ 已逛':'○ 未逛')+'</b>　'+esc(w.title)+(w.circle?'　'+esc(w.circle):'')+'</p>').join('');
  modal(a.booth+' · 摊位详情',works+'<p>这摊还没有地图位置，可稍后手动标记。</p>'+
    end(button('edit','编辑摊位','btn', 'Pencil',a.uid),button('close','关闭','btn ink')));
}
function edit(id,seed=null){
 const a=item(id)||seed||{},isNew=!a.uid;
 modal(isNew?'添加摊位':'编辑摊位',`<form id="editor">${seed?(seed.published?'<div class="tip">CPP 所列 '+esc(seed.published)+'，请选择要去的摊位。</div><div class="chooseCode">'+CPIndex.codes(seed.published).map(b=>'<button type="button" class="btn" data-code="'+esc(b)+'">'+esc(b)+'</button>').join('')+'</div>':'<div class="tip">这件展品未核实摊位，请先在 CPP 确认。</div>'):''}${field('code','摊位号（必填）',a.booth,'例如 壹C08、贰戊25、CPB16')}${field('book','作品名',a.title,'选填')}${field('circle','摊位名或社团',a.circle,'选填')}
 <div class="two">${field('price','价格（元）',a.price,'未知留空','number')}${field('heat','CPP 热度',a.heat,'选填','number')}</div>
 <div class="two"><label class="boxline"><input type="checkbox" id="must" ${a.must?'checked':''}>必买优先</label>
 <label class="boxline"><input type="checkbox" id="urgent" ${a.urgent?'checked':''}>限量 / 签绘</label></div>
 ${a.status||a.original?'<div class="tip">'+esc([a.original,a.type,a.status].filter(Boolean).join(' · '))+'</div>':''}
 ${S.demo?'<div class="tip">保存后将以这一项开始你的清单，其余示例会自动移除。</div>':''}
 ${end(isNew?'':button('remove','删除','link del','Trash2',a.uid),f(),button('close','取消'),'<button type="submit" class="btn primary">保存摊位</button>')}</form>`);
 $('code').required=true;$('code').maxLength=48;
  if(seed)for(const b of $('editor').querySelectorAll('[data-code]'))b.onclick=()=>{$('code').value=b.dataset.code};
 $('editor').onsubmit=e=>{
  e.preventDefault();const booth=norm($('code').value);
  if(!valid(booth))return error('请输入包含数字的完整摊位号，例如壹C08。');
  const o=mk({...(seed?{author:seed.author,day:seed.day,boothName:seed.boothName,type:seed.type,event:seed.event}:{}),booth,title:$('book').value,circle:$('circle').value.trim(),must:$('must').checked,urgent:$('urgent').checked,price:$('price').value===''?null:+$('price').value,heat:$('heat').value===''?null:+$('heat').value});
  if(!S.demo&&(seed&&CPIndex.has(S.items,o,booth)||S.items.some(b=>b.uid!==id&&sameItem(b)===sameItem(o))))return error('清单已有相同摊位和作品。');
  if(isNew&&!S.demo&&S.items.length>=2000)return error('清单最多保留 2,000 项。');
  if(S.demo){
   forgetRemoval();S.manualOrder=null;S.rankBackup=null;S.visitTrail=[];S.deferred=[];
   S.items=[o];delete S.dayPlan;delete S.passage;S.demo=false;S.event='本机清单';S.routePlanned=false;S.panel='wish';S.boothsOnly=false;
   S.pins=!isNew&&a.booth===booth&&S.pins[booth]?{[booth]:S.pins[booth]}:{}
  }
  else if(isNew)S.items.push(o)
  else {const prev=a.booth; Object.assign(a,o,{uid:id,done:a.done}); if(prev!==booth&&!S.items.some(w=>w.booth===prev)){for(const field of ["overrides","spent"]){const map=S.dayPlan?.[field];if(map&&Object.hasOwn(map,prev)){if(!Object.hasOwn(map,booth))map[booth]=map[prev];delete map[prev]}}S.deferred=S.deferred.map(b=>b===prev?booth:b); S.visitTrail=S.visitTrail.map(b=>b===prev?booth:b)}}
  close();dismiss();refresh(true,true);
  toast('已保存 '+booth+(!locate(booth)?'，点摊位号可手动定位':isPlanned()?'，路线已更新':''));
 };
}
const cppUrl='https://www.allcpp.cn/mng/wannaBuy.do';
const anchor=(href,t,icon='ArrowUpRight')=>`<a rel="noopener noreferrer" target="_blank" href="${esc(href)}" class="btn wide ink">${ic(icon)}${t}</a>`;
function qr(url){const q=qrcode(0,'M');q.addData(url);q.make();return '<div class="qr" role="img" aria-label="链接二维码">'+q.createSvgTag(5,20)+'</div>'}
function cpp(){ importChoices() }
function share(){
 const url=publicHome();
 modal('分享给同好',qr(url)+`<p class="center">扫码打开逛本地图</p><p>公开链接不包含你的清单、场地图和逛展记录。</p>
 <input style="margin-top:13px" class="textinput" id="url" aria-label="分享链接" readonly value="${esc(url)}">${end(button('confirm','复制链接','btn primary','Copy'))}`);
 actions.confirm=async()=>{try{await navigator.clipboard.writeText(url);close();toast('已复制工具链接')}catch{$('url').select();error('链接已选中，请复制。')}}
}
function guide(){
 modal('怎么用逛本地图','<p>同好自制的非官方工具，免费使用，不盈利。示例仅供试用。无需注册。清单、个人底图和进度保存在当前设备的浏览器中。换浏览器或清理数据前，请先在「更多」做本机备份，另存原始底图。</p>'+
 '<h3>离线逛展</h3><p>提前联网打开，查看「更多」里的离线状态。建议把路线图另存到相册。CPP 官网、首次读取 PDF 及图片文字识别需要联网准备，现场通行以实际指引为准。</p>'+
 '<h3>准备心愿单</h3><p>在「导入心愿单」里选择 CPP 表格、粘贴、浏览器助手或手动添加。也可搜索展品库。点铅笔设置必买。内置地图只定位到馆或片区，点摊位号可手动校正。场地图上传和本地识别在「更多」中。</p>'+
 '<h3>规划路线</h3><p>选好票种和入口，点「路线规划」。点「逛摊顺序」右侧的排序按钮，可选按热度、按距离、自定义或 AI 智能排序。AI 在本机结合起点、距离、热度和必买标记安排先后。勾选「逛完后用 AI 重排」，每次点「已逛完」都会从这一摊重新安排余下路线。自定义时可以拖动或点击手柄调整顺序。场馆通行以现场指引为准。</p>'+
 '<h3>安排购买时间</h3><p>点地图左下角「时间规划」，填出发时间、步行和停留时长。点路线中任一摊的蓝色时间可单独改这摊。可添加多段休息，约 15:00 按散场管制预留绕行，绿色虚线仅表示离场方向。点「从现在出发」可用上海时间重排行程。</p><h3>逛摊与回访</h3><p>点「已逛完」从刚打卡的位置继续。排队太久可以点「稍后再逛」，逛完另外两摊后，顺路时会提醒回访。切到心愿单可核对红色未逛和绿色已逛的摊位，点勾可恢复。手机上拉列表顶部可展开，双指缩放地图。</p>'+
 '<h3>本机数据与隐私</h3><p>仅在本机解析导入文件并计算路线，不向本站上传心愿单。访问网页时托管服务可能处理 IP、请求时间等访问日志。清单持续保留到手动清除或浏览器回收空间，可在「更多 → 本机备份」中清除。共用设备时请留意隐私。</p>'+
 '<h3>清单和分享</h3><p>「更多」里可传到手机、保存路线和分享工具。普通分享仅含本站网址。个人码与备份包含清单，持有者可读取，请勿公开。</p>'+
 anchor('https://www.allcpp.cn/allcpp/event/event.do?event=7454','查看 CPP 活动公告','Info'))
}
