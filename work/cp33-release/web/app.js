'use strict';
const $=id=>document.getElementById(id), on=(id,fn)=>$(id).onclick=fn;
const esc=s=>String(s??'').replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[x]));
const ic=k=>'<svg class="ico" aria-hidden="true" viewBox="0 0 24 24">'+symbols[k]+'</svg>';
document.querySelectorAll('[data-i]').forEach(e=>e.outerHTML=ic(e.dataset.i));
const button=(act,label,kind='btn',icon='',value='')=>`<button type="button" class="${kind}" data-do="${act}" data-v="${esc(value)}">${icon?ic(icon):''}${label}</button>`;
const format=n=>n==null?'':n.toLocaleString('zh-CN',{maximumFractionDigits:2}), f=()=>'<div class="space"></div>';
const uid=()=>crypto.getRandomValues(new Uint32Array(3)).join('_');
const norm=s=>globalThis.CPPReader?.canonicalCode(s)||String(s??'').normalize('NFKC').toUpperCase().replace(/[\s\u200b]/g,'').replace(/[—–‐]/g,'-').replace(/^[【\[]|[】\]]$/g,'').replace(/^([一二三四五六七八12345678])(?:\.1H?|H(?=[A-Z甲乙丙丁戊己庚辛壬癸创])|[号號]?馆)?(?=[A-Z甲乙丙丁戊己庚辛壬癸创]|\d+$)/,(_,x,off,src)=>/^\d+$/.test(src)?x:'壹贰叁肆伍陆柒捌'['一二三四五六七八12345678'.indexOf(x)%8]).replace(/^([壹贰叁肆伍陆柒捌])馆/,'$1').replace(/^伍CPB/,'CPB').replace(/^陆CPA/,'CPA').replace(/号$/,'');
const key=s=>norm(s).replace(/[-·]/g,'').replace(/([A-Z甲乙丙丁戊己庚辛壬癸创])0+(?=\d)/g,'$1');
const sameItem=a=>JSON.stringify([a.booth,a.title,a.circle||'']);
const valid=b=>!!b&&b.length<=48&&/\d/.test(b)&&/^[A-Z0-9\u3400-\u9fff·+\-_.()]+$/.test(b);
// mk owns the pickup fields, so a code or time reaches a work only while its switch is on.
const mk=o=>{const a={...o,booth:norm(o.booth),title:o.title?.trim()||o.booth,uid:uid(),done:false,must:!!o.must,urgent:!!o.urgent,price:o.price??null,heat:o.heat??null,...pickupOf(o)};if(!a.pickup){delete a.pickup;delete a.pickupCodes;delete a.pickupTime;delete a.pickupImage;delete a.pickupNote}return a};
// On-site pickup codes exist only while the switch is on, each with the phone number it was ordered under.
// Earlier records kept a bare code, which is read as a code without a phone.
const pickupMax=20,pickupLen=64,phoneLen=24;
// Keep notes from earlier pickup forms and individual code rows.
function memoOf(item){
 if(typeof item.memo==='string')return item.memo
 if(typeof item.pickupNote==='string')return item.pickupNote
 const rows=pickupCodes(item.pickupCodes)
 return rows.map((row,i)=>!row.note?'':rows.length===1?row.note:(row.code||'第 '+(i+1)+' 条')+' · '+row.note).filter(Boolean).join('\n')
}
const pickupOf=o=>o.pickup?{pickup:true,pickupCodes:pickupCodes(o.pickupCodes),pickupTime:timeOf(o.pickupTime)}:{};
const pickupCodes=list=>{
 const rows=[];
 for(const c of Array.isArray(list)?list:[]){
  const bare=typeof c==='string',code=String(bare?c:c?.code??'').trim(),phone=bare?'':phoneOf(c?.phone);
  const note=String(c?.note??'').trim().slice(0,120);
  if((code||phone||note)&&!rows.some(r=>r.code===code&&r.phone===phone&&r.note===note))rows.push({code,phone,note});
  if(rows.length===pickupMax)break
 }
 return rows
};
// A phone is stored without the spaces and dashes people type into it.
const phoneOf=s=>String(s??'').replace(/[\s-]/g,'');
const phoneOk=p=>/^\+?\d{5,20}$/.test(p);
// A 24-hour HH:MM, or '' when the text is not a time. 1030 and 9:5 are read as 10:30 and 09:05.
const timeOf=s=>{const t=String(s??'').trim(),m=/^(\d{1,2}):(\d{1,2})$/.exec(t)||/^(\d{1,2})(\d{2})$/.exec(t);return m&&+m[1]<24&&+m[2]<60?String(+m[1]).padStart(2,'0')+':'+m[2].padStart(2,'0'):''};
// Keep the original 9-column rows intact. Each optional pickup record stores
// [row index, time, ...[code, phone, optional note] tuples] in all three backup formats.
function packPickup(items){
 const records=[];
 items.forEach((item,i)=>{
  if(item.pickup)records.push([i,timeOf(item.pickupTime),...pickupCodes(item.pickupCodes).map(c=>c.note?[c.code,c.phone,c.note]:[c.code,c.phone])])
 });
 return records
}
function restorePickup(records,items,check){
 if(records===undefined)return;
 check(Array.isArray(records)&&records.length<=items.length);
 for(const rec of records){
  check(Array.isArray(rec)&&rec.length>=2&&rec.length<=2+pickupMax);
  const [i,time,...pairs]=rec;
  check(Number.isInteger(i)&&i>=0&&i<items.length&&!items[i].pickup);
  check(typeof time==='string'&&(time===''||!!timeOf(time)));
  const codes=pairs.map(pair=>{
   check(Array.isArray(pair)&&(pair.length===2||pair.length===3));
   const [code,raw,note='']=pair;
   check(typeof note==='string'&&note.length<=120);
   check(typeof code==='string'&&code.length<=pickupLen&&typeof raw==='string'&&raw.length<=phoneLen);
   const phone=phoneOf(raw);
   check(!phone||phoneOk(phone));
   return {code,phone,note}
  });
  Object.assign(items[i],{pickup:true,pickupTime:timeOf(time),pickupCodes:pickupCodes(codes)})
 }
}
const fresh=()=>({items:[],demo:false,arrival:'inside',routePlanned:false,panel:'wish',iconStyle:'simple',ticket:'0',gate:'0',mode:'short',pins:{},custom:null,mapId:'',filter:'all',event:'COMICUP 33'});
let S=fresh(),M=null,active='',pick=null,groups=[],pending=[],trip=[],visited=[],start=null,entrances=[],labels=new Map(),stops=[],W=1120,H=840,toastTime,loadId=0,ready=false,lastFocus='';
function placeToast(){
  const t=$('toast');
  if(typeof bigMap!=='undefined'&&bigMap.open){if(t.parentElement!==bigMap)bigMap.append(t);return}
  const phone=phoneWidth()&&!document.documentElement.classList.contains('mapOnly');
  const foot=document.querySelector('aside .sidefoot');
  if(phone&&foot){if(t.nextElementSibling!==foot)foot.before(t);return}
  if(t.parentElement!==document.body)document.body.append(t);
}
function toast(text){placeToast();$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTime);toastTime=setTimeout(()=>$('toast').hidden=true,3500)}
// Coalesce a close followed by a new sheet in the same action. Only unwind
// entries pushed by this document, never another tab, page or restored session.
const sheetStack=[], sheetOwner=uid();
let sheetBusy=false,sheetQueued=false;
function sheetDepth(){
 const state=history.state;
 return state&&state.cp33Owner===sheetOwner?state.cp33Depth:0
}
function syncSheets(){
 if(sheetBusy||sheetQueued||typeof history==='undefined')return;
 sheetQueued=true;
 Promise.resolve().then(()=>{
  sheetQueued=false;
  try{
   const n=sheetDepth(),target=sheetStack.length;
   if(n>target){
    sheetBusy=true;history.go(target-n);
   }else{
    for(let i=n;i<target;i++)history.pushState({...history.state,cp33Owner:sheetOwner,cp33Depth:i+1},'');
   }
  }catch{sheetBusy=false}
 })
}
function rememberSheet(kind,closer){
 if(sheetStack.some(x=>x.kind===kind))return;
 sheetStack.push({kind,closer});syncSheets()
}
function forgetSheet(kind){
 const i=sheetStack.findIndex(x=>x.kind===kind);
 if(i>=0){sheetStack.splice(i,1);syncSheets()}
}
addEventListener('popstate',()=>{
 if(sheetBusy){sheetBusy=false;syncSheets();return}
 const depth=sheetDepth();
 while(sheetStack.length>depth)sheetStack.pop().closer()
});
function modal(t,body){$('inner').innerHTML=`<div class="dhead"><h2 id="dtitle">${esc(t)}</h2><button class="close" data-do="close" aria-label="关闭">${ic('X')}</button></div>${body}<div id="err" class="error" role="alert"></div>`;const was=$('dlg').open;if(!was)$('dlg').showModal();$('dlg').scrollTop=0;if(!was)rememberSheet('dlg',()=>{loadId++;if($('dlg').open)$('dlg').close()})}
function close(){if($('dlg').open){$('dlg').close();forgetSheet('dlg')}}
function error(x){let s=x?.message||x;if($('dlg').open)$('err').textContent=s;else toast(s)}
const end=(...a)=>'<div class="dfoot">'+a.join('')+'</div>';
const question=(title,body,txt,cb)=>{modal(title,'<p>'+esc(body)+'</p>'+end(button('close','取消'),button('confirm',txt,'btn primary')));actions.confirm=()=>{close();cb()}};
function save(mapChange=false){
 if(!ready)return;
 Profiles.save(S,M,mapChange)
}
// Earlier versions let people keep a floor plan in this browser.
function restoreVenue(){
 if(!M)return;
 question('恢复场馆示意图？','将移除旧底图及其手动标记和自定起点，保留心愿单和逛展进度。此操作无法撤销。','恢复',()=>{
   dismiss();M=null;S.mapId='';S.pins={};S.gate=S.ticket;S.custom=null;
   indexMap();refresh(false,true);save(true)
 })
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
 '<p>圆点编号对应下方索引，同片区或相邻摊位可能共用一个编号。手机可长按保存图片，多页请逐张保存。电脑端多页会打包为 ZIP。</p><p>图片含个人清单。分享空白工具请使用「分享工具」。</p>')
}
function download(blob,name){
 const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
const modeNames={short:'按距离',hot:'按热度',custom:'自定义'};
const strategies={short:['距起点由近到远','按馆顺路 · 少走回头路'],hot:['热度从高到低']};
function isSmart(){return S.mode==='short'&&!!S.smart?.short}
function modeTitle(){return S.mode==='custom'?(S.autoRank&&start?'AI 智能排序':'自定义优先级'):strategies[S.mode][+isSmart()]}
let ordered=[],boothIndex=new Map(),tripInfo=null;
function textOut(copy=false,full=false){
 if(!isPlanned()||S.boothsOnly)return BoothView.downloadText(copy);
 const row=(a,i)=>{
   const g=boothIndex.get(a.booth);
   return (a.done?'已逛':(i+1)+'.')+' '+a.booth+'　'+a.title+(a.circle?' / '+a.circle:'')+(a.must?' 必买':'')+(a.urgent?' 限量':'')+(a.quantity?' '+a.quantity+' 件':'')+(a.price!=null?' 总价 ¥'+a.price:'')+(a.heat!=null?' 热度 '+a.heat:'')+'　'+(a.done?'':g.n?'第 '+g.n+' 站':'未排')+' '+(g.pos?.level||'待定位')+(!a.done&&g.deferred?' 待回访':'');
 };
 // A booth may have both checked and pending works. Keep the route pending-only.
 const details=ordered.map(row);
 if(full){
   const done=S.items.filter(a=>a.done);
   details.unshift('待逛 '+ordered.length+' 件');
   details.push('','已逛 '+done.length+' 件',...done.map(row))
 }
 const str=['逛本地图　'+S.event,(start?.booth?'从 '+start.booth+' 出发':start?.name||'起点待选'),modeTitle(),'散场时路线按 4、5 号馆直连绕行处理，留意现场分流。',...Journey.notes(journey(),start),...(trip.length?[(trip[0].onWay?'顺路回访　':trip[0].deferred?'回访　':start?.booth?'下一站　':'首站　')+trip[0].booth+'　'+firstHall(trip[0])]:[]),...trip.map((g,i)=>(i+1)+'　'+g.booth+'　'+Journey.hall(g)+(g.passageTip?'　'+g.passageTip:'')+(g.deferred?'　待回访':'')), '', '心愿单明细','顺序仅供参考，通道及供货以现场为准。','',...details].join('\n');
 if(copy===true)return str;
 download(new Blob(['\ufeff',str],{type:'text/plain;charset=utf-8'}),(full?'我的完整清单-':'我的逛展清单-')+modeNames[S.mode]+'.txt');close()
}
async function pngOut(only=!!S.boothsOnly){return ExportMap.save(only)}
function setGate(id){
 if(id==='pick'||!id){$('entry').value=start?.booth?'current':S.gate;place();return}
 if(!entrances.some(e=>e.id===id))return;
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
   if(S.items.length===1){
     deletion.lastState=S;WishDelete.reset()
   }else S.items.splice(at,1);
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
 if(deletion.lastState&&!S.items.length){
   S=deletion.lastState;forgetRemoval();dismiss();indexMap();refresh(true,true);toast('已恢复 '+a.booth);return
 }
 const after=S.items.findIndex(v=>v.uid===next),before=S.items.findIndex(v=>v.uid===prev);
 if(!S.items.length&&deletion.plan){S.routePlanned=true;S.panel=deletion.panel}
 S.items.splice(after>=0?after:before>=0?before+1:at,0,a);S.demo=demo;
 if(S.manualOrder&&!S.manualOrder.includes(a.uid))S.manualOrder.splice(deletion.manualSlot>=0?deletion.manualSlot:at,0,a.uid);
 if(deletion.pin&&!S.pins[a.booth])S.pins[a.booth]=deletion.pin;
 if(deletion.laterSlot>=0&&!S.deferred.includes(a.booth))S.deferred.splice(deletion.laterSlot,0,a.booth);
 if(deletion.trailSlot>=0&&!S.visitTrail.includes(a.booth))S.visitTrail.splice(deletion.trailSlot,0,a.booth);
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
 window.phoneHome?.show('home');if(isRouteView())CPLinked.home();refresh(true,true)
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

 if(!g.deferred)S.visitTrail=(S.visitTrail||[]).filter(b=>b!==booth);
 close();dismiss();refresh(true,true);toast('已恢复 '+booth+(isPlanned()?'，路线已更新':''))
}
function aiRank(){
 if(!start)return toast('请先选入场口');
 if(!trip.length)return toast('请先添加待逛摊位并确认位置');
 if(!followsAI()&&!S.rankBackup?.length)S.rankBackup=S.manualOrder?.slice()||ordered.map(a=>a.uid);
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
 if(!handle)return;
 const row=handle.closest('.treeEntry'),section=row.closest('.hallRows');
 if(section.hidden)section.previousElementSibling.click();
 if(focus)handle.focus({preventScroll:true});
 row.classList.add('justMoved');
 row.querySelector('.idrow').scrollIntoView({block:'nearest'});
 setTimeout(()=>row.classList.remove('justMoved'),1600)
}
function pickupSummary(a){
 if(!a.pickup)return '';
 const lines=pickupCodes(a.pickupCodes).map(r=>[r.code,r.phone].filter(Boolean).map(esc).join(' · ')).filter(Boolean);
 return '<details class="pickupPrivate"><summary>查看场取信息 '+esc(a.pickupTime||'')+'</summary>'+
   lines.map(line=>'<p>'+line+'</p>').join('')+
   (a.pickupImage?button('pickupView','查看场取图片','btn','Image',a.uid):'')+'</details>'
}
function memoSummary(a){
 const note=memoOf(a),images=a.memoImages||[];
 if(!note&&!images.length)return '';
 return '<details class="pickupPrivate"><summary>查看备注</summary>'+
   (note?'<p>'+esc(note)+'</p>':'')+
   (images.length?button('memoView','查看 '+images.length+' 张备注图片','btn','Image',a.uid):'')+'</details>'
}
const actions={
 memoView:id=>{
   const images=item(id)?.memoImages||[];
   if(images.length)modal('备注图片','<div class="pickupFull">'+images.map((src,i)=>'<img alt="备注图片 '+(i+1)+'" src="'+esc(src)+'">').join('')+'</div>')
 },
 pickupView:id=>{
   const src=item(id)?.pickupImage;
   if(src)modal('场取图片','<div class="pickupFull"><img alt="场取凭证" src="'+esc(src)+'"></div>')
 },
 chooseEntry:()=>toggleGate(true),
 transport:mode=>Transport.open(mode),
 disclaimer:showDisclaimer,acceptNotice,
 appearance:()=>Appearance.menu(),booths:()=>BoothView.toggle(),profiles:()=>Profiles.menu(),
 legView:()=>PassagePanel.toggle(),
 fromGate:()=>{S.visitTrail=[];dismiss();fit();refresh();openItinerary()},
 cppGuide,cppPaste,parseCPP,mobileHome,webPocket,offlinePocket,loadPocket:()=>$('loadPocket').click(),
 close:()=>{loadId++;close()},continueVisit:()=>{actions.close();window.phoneHome?.show('home')},import:()=>$('xlsx').click(),parse:parseText,paste,cpp,share,guide,more:manage,
 save:exportMenu,txt:scope=>textOut(false,scope==='full'),copyList:OfflineTools.copyList,offline:OfflineTools.menu,prepareOffline:OfflineTools.retry,png:()=>pngOut(false),boothPng:()=>pngOut(true),
 defaultMap:restoreVenue,
 reset:()=>question('重置进度？','已逛和待回访标记都会清除，展品和地图将保留。','重置',()=>{S.items.forEach(a=>a.done=false);S.visitTrail=[];S.deferred=[];refresh(true,true)}),
 clear:()=>WishDelete.clearAll(),deleteWishes:()=>WishDelete.open(),
 priority,
 itinerary:()=>openItinerary(),fromPlan:b=>{close();locateStop(b)},planStart:()=>{close();actions.start()},correctGate:()=>{close();place()},savePlan:()=>exportMenu(),planAdd:()=>{close();edit()},
 add:()=>edit(),edit,remove,loc:b=>locateStop(b),mark:b=>locateStop(b,false),place,dismiss,gate:setGate,
  visit:id=>{const a=item(id);if(a&&!a.done)finishVisit(a.booth,id)},
  unvisit:unvisitItem,detail:showWorkDetail,rowMore,

 finish:b=>finishVisit(b),later:deferVisit,cancelLater,laterList:()=>resetFilter('later'),history:visitHistory,restore:restoreVisit,aiRank,undoRank,
 todo:()=>resetFilter('pending'),all:()=>resetFilter('all'),must:()=>resetFilter('must'),open:()=>resetFilter('open'),
 placeStart:()=>place(),customPos:()=>place(),start:()=>{if(start){window.phoneHome?.expose();CPLinked.origin();toast('当前起点为'+start.name)}else place()},
 in:()=>CPLinked.magnify(1.65),out:()=>CPLinked.magnify(1/1.65),fit:()=>CPLinked.home()
};
// A map pointerup can insert a new action under the finger before the browser
// dispatches click. Suppress only that follow-up click, never the next gesture.
document.addEventListener('pointerdown',()=>{noClickUntil=0},true);
document.addEventListener('click',e=>{
  if(e.detail&&performance.now()<noClickUntil){
    noClickUntil=0;e.preventDefault();e.stopImmediatePropagation()
  }
},true);
document.addEventListener('click',e=>{
  if(!e.target.closest('.cardact')){
    document.querySelectorAll('#list .rowMore').forEach(el=>{el.hidden=true});
    document.querySelectorAll('#list .moreAct').forEach(el=>el.setAttribute('aria-expanded','false'));
  }
  let b=e.target.closest('[data-do]');if(b&&Object.hasOwn(actions,b.dataset.do))actions[b.dataset.do](b.dataset.v)
});
for(let k of ['in','out','fit'])on(k,()=>actions[k]());
$('search').oninput=renderList;

$('entry').onchange=e=>setGate(e.target.value);
for(const mode of Object.keys(modeNames))on(mode,()=>switchMode(mode));
$('strategy').onchange=e=>{
 S.followAI=false;S.smart={...S.smart,[S.mode]:e.target.value==='smart'};dismiss();refresh(true,true)
};

$('sortHint').onchange=e=>{if(e.target.id==='mustFirst'){S.mustFirst=e.target.checked;dismiss();refresh()}};
$('xlsx').onchange=e=>{let file=e.target.files[0];e.target.value='';readList(file)};
$('dlg').oncancel=e=>{e.preventDefault();loadId++;close()};
$('dlg').addEventListener('close',()=>{if(!$('dlg').open)forgetSheet('dlg')});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('dlg').open&&!bigMap.open)dismiss()});
document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()});
document.addEventListener('drop',e=>{if(!e.dataTransfer.files.length)return;e.preventDefault();let file=e.dataTransfer.files[0];if(/\.(xlsx?|csv|tsv)$/i.test(file.name))readList(file);else toast("请拖入心愿单表格（XLSX、CSV 或 TSV）")});
async function init(){
 const loaded=await Profiles.open();
 const noticeRead=await Profiles.noticeRead();
 if(loaded){S=loaded.state;M=null}
 // Only 017 records explicitly flagged as samples receive the empty first-run screen.
 if(S.demo===true){Object.assign(S,{items:[],demo:false,routePlanned:false,panel:'wish',boothsOnly:false,visitTrail:[],deferred:[],manualOrder:null,rankBackup:null,autoRank:false})}
 S.arrival="inside";if(!S.routePlanned)S.boothsOnly=false;
 let gateChanged=Journey.normalizeGate(S);
 // Some restored lists still have the exact map coordinates but no booth ID.
 if(S.gate==='own'&&!S.custom?.linked){
   const id=CPLinked.idAtPoint(S.custom?.x,S.custom?.y);
   if(id)S.custom.linked=id;
   else{
     S.gate=S.ticket;S.custom=null;
     toast('未能定位原起点，请在地图上重新选择。已保留清单和打卡。')
   }
   gateChanged=true
 }
 const codesChanged=migrateBoothCodes(S);
 if(!Object.hasOwn(modeNames,S.mode))S.mode='short';
 delete S.budget;
 delete S.aiGate;
 if(!Array.isArray(S.visitTrail))S.visitTrail=[];
 if(!Array.isArray(S.deferred))S.deferred=[];
 S.smart={short:!!S.smart?.short};
 const openPaste=!location.hash&&new URLSearchParams(location.search).has('paste');
 S.filter='all';ready=true;indexMap();refresh(gateChanged||codesChanged||!loaded);OfflineTools.start();
 // Let the user dismiss the notice before opening an incoming wishlist or paste link.
 function resumeImport(){
   setupPocket();
   if(openPaste&&!$('dlg').open)paste()
 }
 if(noticeRead)resumeImport();
 else{
   $('dlg').addEventListener('close',resumeImport,{once:true});
   showDisclaimer()
 }
}

function indexMap(){
 W=M?.w||1120;H=M?.h||840;
 $('base').innerHTML=M?'<img draggable="false" alt="本机保存的场地图">':'';if(M)$('base').firstChild.src=M.src;

 $('world').style.width=W+'px';$('world').style.height=H+'px';
 labels=new Map();if(M)for(const l of M.labels){
   let id=key(l.text);if(!id)continue;
   if(!labels.has(id))labels.set(id,l);
   else {let p=labels.get(id);if(p&&Math.hypot(p.x-l.x,p.y-l.y)>.025)labels.set(id,null)}
 }
 entrances=[];
 if(!M||M.known)entrances=Atlas.gates.flatMap(([name,x,y,gx,gy],j)=>({name,id:String(j),x:M?gx/1179:x/1120,y:M?gy/1166:y/840}));
 else for(const [n,p] of labels){if(p&&/入口$/.test(n)&&!n.includes('摊主')&&n.length<=16&&entrances.length<18){
   if(!entrances.some(h=>Math.hypot(h.x-p.x,h.y-p.y)<.03))entrances.push({name:p.text,id:'ocr'+n,x:p.x,y:p.y,auto:true})
 }}
 if(S.custom)entrances.push({...S.custom,id:'own',name:'自定起点'});
 if(!entrances.some(g=>g.id===S.gate))S.gate=S.ticket==='unset'?'unset':entrances.find(g=>g.id===S.ticket)?.id||entrances[0]?.id||'';
 fit();
}
function locate(code){return CPLinked.position(code)}
function calc(){
 normalizeWishState();
 start=entrances.find(h=>h.id===S.gate);let entries=new Map();
 S.items.forEach(a=>{if(!entries.has(a.booth))entries.set(a.booth,[]);entries.get(a.booth).push(a)});
 groups=[...entries].map(([booth,items])=>{
   const pos=locate(booth),un=items.filter(a=>!a.done),live=un.length?un:items;
   const heats=live.map(a=>a.heat).filter(Number.isFinite);
   const pickups=un.filter(a=>a.pickup);
   const pickupTimes=[...new Set(pickups.map(a=>timeOf(a.pickupTime)).filter(Boolean))].sort();
   return {booth,items,done:!un.length,must:live.some(a=>a.must),urgent:live.some(a=>a.urgent),pickup:!!pickups.length,pickupTimes,heat:heats.length?Math.max(...heats):null,pos,hall:pos?.hall||'',x:pos?.x*W,y:pos?.y*H}
 });
 // Resolve the displayed booth coordinates before choosing the origin, sorting
 // stops and measuring legs. Manual points and uploaded maps keep their own coordinates.

 pending=groups.filter(g=>!g.done&&!g.pos);visited=groups.filter(g=>g.done);
 boothIndex=new Map(groups.map(g=>[g.booth,g]));
 const later=new Set(S.deferred);
 for(const g of groups)g.deferred=!g.done&&later.has(g.booth);
 S.deferred=[...later].filter(b=>boothIndex.get(b)?.deferred);
 S.visitTrail=(S.visitTrail||[]).filter(b=>boothIndex.get(b)?.done||boothIndex.get(b)?.deferred);
 const here=WishOrder.current(S,groups);
 if(here)start={id:'current',name:here.booth,booth:here.booth,x:here.pos.x,y:here.pos.y};
 const planned=planRoute(S,groups);
 ordered=planned.rows.filter(a=>!a.done);trip=planned.trip;tripInfo=planned.info;

 trip.forEach((g,i)=>g.n=i+1);
 setDisplayStops()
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
 // Only show a second row when there is a control to use.
 const undo=manual&&S.rankBackup?.length;
 const priority=S.mode==='short'&&must;
 $('sortHint').innerHTML=undo?button('undoRank','撤销 AI 排序','link','Undo2'):
   priority?'<label><input type="checkbox" id="mustFirst" '+(S.mustFirst!==false?'checked':'')+'>必买优先</label>':'';
 $('sortHint').hidden=!undo&&!priority;
 $('sortRow').hidden=$('strategyBox').hidden&&$('sortHint').hidden;
 $('list').classList.toggle('manual',manual);
 $('compass').hidden=!!M&&!M.known;
 present();
 if(store)save()
}
function renderList(){renderWishTree();updateWelcome();WishDelete.sync();window.phoneHome?.sync?.()}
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
 // Match the integer CSS size used for the map canvas, even on fractional grid tracks.
 for(const overlay of view.querySelectorAll('#wire,.cp33Surface')){
  overlay.style.width=w+'px';overlay.style.height=h+'px';
 }
 const immersive=bigMap.open||typeof document!=='undefined'&&document.documentElement.classList.contains('mapOnly');
 const wide=w>h*1.5,mobile=w<660;
 const top=immersive?(wide?6:12):mobile?14:42;
 const bottom=immersive?(wide?6:12):mobile?10:34;
 const edge=immersive?(wide?8:20):mobile?12:34;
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
    const t=clamp((now-t0)/dur,0,1),e=1-(1-t)**3;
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
 BoothScene.clear();
  stopZoomAnim();
  const from=viewSnap();
  zoom=1;layout();applyView();
  const to=viewSnap();
  if(!animate||pick||reduceMotion())return;
  restoreView(from);animateView(from,to);
}
function viewportFocus(){return {x:(viewW/2-dx)/scale,y:(viewH/2-dy)/scale}}
function constrainAxis(pos,size,frame){
 const edge=Math.min(frame*.27,75);
 return clamp(pos,Math.min((frame-size)/2,frame-size-edge),Math.max((frame-size)/2,edge))
}
function maxMapZoom(){return M?12:clamp(36*zoom/scale,12,144)}
function applyView(){
 if(!viewW||!viewH)return;
 dx=constrainAxis(dx,W*scale,viewW);dy=constrainAxis(dy,H*scale,viewH);
 $('world').style.transform=`translate3d(${dx}px,${dy}px,0) scale(${scale})`;
 // Draw overlays in the viewport. Resampling a zoomed compositing layer
 // can blur even vector paths and text on hardware-accelerated displays.
 $('wire').setAttribute('viewBox',[-dx/scale,-dy/scale,viewW/scale,viewH/scale].join(' '));
 const pins=$('pins');
 pins.style.setProperty('--map-left',dx+'px');
 pins.style.setProperty('--map-top',dy+'px');
 pins.style.setProperty('--map-unit',scale+'px');
 pins.classList.toggle('detailPins',scale>=2.2);

 stage.classList.toggle('compactPins',W*scale<520&&viewW<700);
 const ratio=zoom>=10&&!M?Number(zoom.toFixed(1))+'×':Math.round(zoom*100)+'%';
 if($('ratio').textContent!==ratio)$('ratio').textContent=ratio;
 $('in').disabled=$('moreMap').disabled=zoom>=maxMapZoom()-.001;
 $('out').disabled=$('lessMap').disabled=zoom<=.751;
}
function updateTransform(mult,fromX,fromY,toX=fromX,toY=fromY){
 const next=clamp(zoom*mult,.75,maxMapZoom()),k=next/zoom;
 dx=toX-(fromX-dx)*k;dy=toY-(fromY-dy)*k;zoom=next;scale*=k;
 applyView()
}
function zoomAt(mult,x=view.clientWidth/2,y=view.clientHeight/2){
 stopZoomAnim();
 const from=viewSnap();
 updateTransform(mult,x,y);
 const to=viewSnap();
 if(pick||reduceMotion()){draw();return}
 restoreView(from);animateView(from,to);
}
function panTo(x,y){
 stopZoomAnim();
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
 const focus=Number.isFinite(x)&&Number.isFinite(y)?{x,y}:null;
 if(!$('bubble').hidden)dismiss();
 cancelGesture();
 $('bigFoot').before(stage);
 bigMap.append($('toast'));
 document.documentElement.classList.add('bigViewing');
 bigMap.classList.remove('cleanMap');bigMap.showModal();syncStops();
 rememberSheet('map',()=>leaveBigMap());
 // Start fitted, without zooming into the first stop or cropping the venue.
 fit();draw();lastTap=null;
 CPLinked.resize();
 $('exitMap').focus({preventScroll:true});
}
function leaveBigMap(){
 if(!bigMap.open)return;
 cancelGesture();lastTap=null;
 if(active||pick)dismiss();
 bigMap.close();
 releaseNativeMap();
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
let nativeMap=false;
function releaseNativeMap(){
 if(!nativeMap)return;
 nativeMap=false;
 if(document.fullscreenElement===document.documentElement)document.exitFullscreen?.().catch(()=>{});
 else if(document.webkitFullscreenElement===document.documentElement)document.webkitExitFullscreen?.()
}
function requestNativeMap(){
 const root=document.documentElement;
 const request=root.requestFullscreen||root.webkitRequestFullscreen;
 if(!request||document.fullscreenElement||document.webkitFullscreenElement)return;
 try{
  nativeMap=true;
  Promise.resolve(request.call(root)).then(()=>{if(!bigMap.open)releaseNativeMap()}).catch(()=>{nativeMap=false})
 }catch{nativeMap=false}
}
function syncFullscreen(){
 if(!nativeMap)return;
 if(document.fullscreenElement||document.webkitFullscreenElement){if(!bigMap.open)releaseNativeMap();return}
 nativeMap=false;
 if(bigMap.open)leaveBigMap()
}
document.addEventListener('fullscreenchange',syncFullscreen);
document.addEventListener('webkitfullscreenchange',syncFullscreen);
on('openMap',()=>{openBigMap();if(bigMap.open)requestNativeMap()});
on('exitMap',leaveBigMap);
on('firstMap',()=>{let g=trip[0]||stops.find(s=>s.pos);if(g)locateStop(g.booth)});
bigMap.addEventListener('cancel',e=>{e.preventDefault();leaveBigMap()});
bigMap.addEventListener('keydown',e=>{
 if($('dlg').open)return;
 if(e.key==='+'||e.key==='=')actions.in();else if(e.key==='-')actions.out();else if(e.key==='0')actions.fit();else return;
 e.preventDefault()
});
const coords=(x,y)=>'--map-x:'+x+';--map-y:'+y;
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
function draw(){if(ready) CPLinked.update()}
function dismiss(){if(ready) CPLinked.clearPin();const hadBubble=!$('bubble').hidden;active='';$('bubble').hidden=true;$('bubble').replaceChildren();$('pick').hidden=true;pick=null;$('view').classList.remove('placing');document.querySelectorAll('.entry.selected').forEach(e=>e.classList.remove('selected'));draw();if(bigMap.open)syncStops();if(hadBubble&&!bigMap.open)forgetSheet('bubble')}
function locateStop(b,focus=true,workId=''){
 BoothScene.clear();
 const nearbyIds=[];
 dismiss();const g=group(b);if(!g)return;
 if(!g.pos){edit(g.items[0].uid);return}
 window.phoneHome?.focusStop?.(g);
 active=b;CPLinked.focusBooth(b);
 const plain=!isRouteView()||S.boothsOnly||g.done;
 const live=plain?g.items:g.items.filter(a=>!a.done||a.uid===workId);
 const selected=live.find(a=>a.uid===workId)||live[0]||g.items[0];
 const same=(plain?groups:stops).filter(p=>p.x===g.x&&p.y===g.y&&p!==g);
 const area=g.pos.level==='片区'?'同片区':g.pos.level==='馆级'?'同馆':'同位置';
 const related=p=>button('mark',esc(p.booth)+(plain?(p.done?' ✓ 已逛':p.deferred?' ○ 待回访':' ○ 未逛'):''),'link '+(p.done?'seen':'unseen'),null,p.booth);
 const tool=(act,title,icon,value='')=>`<button type="button" class="close stopTool" data-do="${act}" data-v="${esc(value)}" aria-label="${title}" title="${title}">${ic(icon)}</button>`;
 $('bubble').innerHTML=`<div class="flex stopHead"><b>${esc(b)} · ${esc(g.pos.zone||g.pos.level)}</b>
   ${tool('linkedDoors','从这里找门','DoorOpen',b)}${tool('edit','编辑','Pencil',selected.uid)}${tool('dismiss','关闭摊位详情','X')}</div>`+
   (!plain&&g.passageNote?'<div class="viaHint">'+esc(g.passageNote)+'</div>':'')+
   live.map(a=>(a.uid===workId&&live.length>1?'<p class="chosenWork">':'<p>')+(plain?'<b class="'+(a.done?'seen':'unseen')+'">'+(a.done?'✓ 已逛':g.deferred?'○ 待回访':'○ 未逛')+'</b>　':'')+esc(a.title)+'　'+esc(a.circle||'')+(a.quantity?' · '+a.quantity+' 件':'')+(a.price!=null?' · 总价 ¥'+format(a.price):'')+'</p>'+pickupSummary(a)+memoSummary(a)).join('')+
   (same.length?'<p>'+area+'　'+same.map(related).join(' ')+'</p>':'')+
   (nearbyIds.length?'<p>附近摊位　'+nearbyIds.map(group).filter(Boolean).map(related).join(' ')+'</p>':'')+stopButtons(g)+(CPLinked.community?.wishEntry(b)||'');
 $('bubble').hidden=false;$('bubble').scrollTop=0;renderList();draw();
 const chosen=$('bubble').querySelector('.chosenWork');
 if(chosen){const box=$('bubble');box.scrollTop=Math.max(0,chosen.getBoundingClientRect().top-box.getBoundingClientRect().top-box.clientHeight*.45)}
 if(bigMap.open)syncStops();if(!bigMap.open&&!sheetStack.some(x=>x.kind==='bubble'))rememberSheet('bubble',()=>dismiss());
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
 stopZoomAnim();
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
function zoomIntoMap(target){
 stopZoomAnim();const from=viewSnap();
 const z=clamp(zoom*target.s/scale,.75,maxMapZoom());scale*=z/zoom;zoom=z;
 dx=viewW*.5-target.p[0]*scale;dy=viewH*.5-target.p[1]*scale;applyView();
 const to=viewSnap();restoreView(from);animateView(from,to)
}
function tapMap(p){
 const {x,y,act,value}=p,px=(x-dx)/scale,py=(y-dy)/scale;
 if(pick){assign(px/W,py/H);return}
 if(act&&Object.hasOwn(actions,act)){lastTap=null;actions[act](value);return}
 if(!M&&!active){const target=BoothScene.target(x,y,px,py);if(target){lastTap=null;zoomIntoMap(target);return}}
 const now=performance.now();
 if(lastTap&&now-lastTap.t<340&&Math.hypot(x-lastTap.x,y-lastTap.y)<34){
   lastTap=null;
   if(zoom>=5){fit(true);draw()}else zoomAt(1.65,x,y);return
 }
 lastTap={x,y,t:now};
 if(active)dismiss();
 else if(bigMap.open)bigMap.classList.toggle('cleanMap')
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
  if(open&&!$('bubble').hidden)dismiss();
  box.hidden=!open;btn.setAttribute('aria-expanded',String(open));
  if(open)positionRowMenu(line,box,btn);
}
function showWorkDetail(id){
  const a=item(id);if(!a)return;
  const g=group(a.booth);
  if(g?.pos){locateStop(g.booth,true,a.uid);return}
  const works=(g?.items||[a]).map(w=>'<p><b class="'+(w.done?'seen':'unseen')+'">'+(w.done?'✓ 已逛':'○ 未逛')+'</b>　'+esc(w.title)+(w.circle?'　'+esc(w.circle):'')+'</p>').join('');
  modal(a.booth+' · 摊位详情',works+'<p>这摊还没有地图位置，请先核对摊位号。</p>'+
    end(button('edit','编辑摊位','btn', 'Pencil',a.uid),button('close','关闭','btn ink')));
}
const pickupRow=(row,i)=>'<div class="pickupRow"><input class="textinput" type="text" maxlength="'+pickupLen+'" value="'+esc(row.code)+'" placeholder="例如 A12" aria-label="场取码 '+(i+1)+'"><input class="textinput" type="tel" inputmode="tel" autocomplete="off" maxlength="'+phoneLen+'" value="'+esc(row.phone)+'" placeholder="选填" aria-label="手机号 '+(i+1)+'"><button type="button" class="pickupDrop" aria-label="删除场取码 '+(i+1)+'" title="删除">'+ic('X')+'</button></div>';
// One time wheel. Blank rows above and below let the first and last value reach the middle line.
const wheelCol=(name,count)=>'<div class="wheelCol" tabindex="0" role="listbox" aria-label="'+name+'"><div class="wheelPad"></div>'+Array.from({length:count},(_,i)=>'<div class="wheelItem" role="option">'+String(i).padStart(2,'0')+'</div>').join('')+'<div class="wheelPad"></div></div>';
function edit(id){
 const a=item(id)||{},isNew=!a.uid;
 modal(isNew?'添加摊位':'编辑摊位',`<form id="editor">${field('code','摊位号（必填）',a.booth,'如 1C086、壹C08、创摊01、CPB02、CPS75')}${field('book','作品名',a.title,'选填')}${field('circle','摊位名或社团',a.circle,'选填')}
 <div class="itemTotals">${field('price','总价（元）',a.price,'选填','number')}${field('quantity','总件数',a.quantity??1,'1','number')}${field('heat','CPP 热度',a.heat,'选填','number')}</div>
 <div class="two"><label class="boxline"><input type="checkbox" id="must" ${a.must?'checked':''}>必买优先</label>
 <label class="boxline"><input type="checkbox" id="urgent" ${a.urgent?'checked':''}>限量 / 签绘</label></div>
 <div class="pickupBox"><label class="pickupSwitch"><span>是否场取</span><input type="checkbox" role="switch" id="pickup" ${a.pickup?'checked':''}></label>
 <div id="pickupOn" ${a.pickup?'':'hidden'}>
 <div class="pickupPart"><div class="pickupCols" aria-hidden="true"><span>场取码</span><span>手机号</span></div><div id="pickupList" class="pickupList"></div>
 <div class="pickupButtons"><button type="button" class="btn pickupAdd" id="pickupAdd">${ic('Plus')}添加场取码</button>
 <button type="button" class="btn pickupAdd" id="pickupUpload">${ic('Image')}上传图片</button></div>
 <input type="file" accept="image/*" id="pickupFile" hidden>
 <div id="pickupPreview"></div>
 <p class="pickupNote">每项可附 1 张图片，无场取码也能保存。场取信息仅供自己查看，随清单文件备份，请勿转发。</p></div>
 <div class="pickupPart"><label class="pickupLabel" for="pickupTime">场取时间</label>
 <div class="pickupTimeRow"><input class="textinput" type="text" inputmode="numeric" maxlength="5" id="pickupTime" value="${esc(a.pickupTime||'')}" placeholder="选填，如 1030" autocomplete="off"><button type="button" class="pickupPick" id="pickupPick" aria-expanded="false" aria-controls="pickupWheel" aria-label="滑动选择场取时间" title="滑动选择">${ic('ChevronDown')}</button></div>
 <div id="pickupWheel" class="wheel" hidden></div></div>
 </div></div>
 <div class="workMemo"><label class="pickupLabel" for="memo">备注 <span>（选填）</span></label>
 <textarea class="textinput" id="memo" rows="3" maxlength="4096" placeholder="例如：帮朋友留意一份，或记下领取方式">${esc(memoOf(a))}</textarea>
 <div id="memoImages"></div>
 <button type="button" id="memoUpload" class="btn pickupAdd">${ic('Image')}添加备注图片（最多 3 张）</button>
 <input type="file" accept="image/*" id="memoFiles" multiple hidden>
 <p class="pickupNote">备注和图片仅供自己查看，随清单文件备份。</p></div>
 ${a.status||a.original?'<div class="tip">'+esc([a.original,a.type,a.status].filter(Boolean).join(' · '))+'</div>':''}
 ${end(isNew?'':button('remove','删除','link del','Trash2',a.uid),f(),button('close','取消'),'<button type="submit" class="btn primary">保存摊位</button>')}</form>`);
 $('code').required=true;$('code').maxLength=48;
 const onBox=$('pickupOn'),codeList=$('pickupList'),addCode=$('pickupAdd'),timeInput=$('pickupTime'),wheelBox=$('pickupWheel'),pickBtn=$('pickupPick');
 $('quantity').min='1';$('quantity').max='99999';$('quantity').step='1';
 let pickupImage=a.pickupImage||'',processing=false;
 const file=$('pickupFile'),preview=$('pickupPreview'),upload=$('pickupUpload'),submit=$('editor').querySelector('[type=submit]');
 const memoUpload=$('memoUpload'),memoFiles=$('memoFiles'),memoPreview=$('memoImages');
 let memoImages=(a.memoImages||[]).slice(0,3);
 async function processImages(job){
   if(processing)return;
   error('');
   processing=upload.disabled=memoUpload.disabled=submit.disabled=true;
   try{await job()}
   catch(e){if(submit.isConnected)error(e.message)}
   finally{processing=upload.disabled=submit.disabled=false;memoUpload.disabled=memoImages.length>=3}
 }
 function drawPickupImage(){
   upload.lastChild.textContent=pickupImage?'替换图片':'上传图片';
   preview.innerHTML=pickupImage?'<button type="button" aria-label="放大场取图片"><img alt="场取凭证" src="'+esc(pickupImage)+'"></button><button class="link del" type="button">移除图片</button>':'';
   if(pickupImage){
     preview.firstChild.onclick=()=>preview.classList.toggle('large');
     preview.lastChild.onclick=()=>{pickupImage='';drawPickupImage()}
   }
 }
 drawPickupImage();
 upload.onclick=()=>file.click();
 file.onchange=async()=>{
   const image=file.files[0];file.value='';
   if(!image)return;
   await processImages(async()=>{pickupImage=await compressLocalPhoto(image);drawPickupImage()})
 };
 function drawMemoImages(){
   memoUpload.disabled=processing||memoImages.length>=3;
   memoPreview.innerHTML=memoImages.map((src,i)=>'<div><button type="button" aria-label="放大备注图片 '+(i+1)+'"><img alt="备注图片 '+(i+1)+'" src="'+esc(src)+'"></button><button class="link del" type="button" aria-label="移除备注图片 '+(i+1)+'">移除</button></div>').join('');
   Array.from(memoPreview.children).forEach((row,i)=>{
     row.firstElementChild.onclick=()=>row.classList.toggle('large');
     row.lastElementChild.onclick=()=>{memoImages.splice(i,1);drawMemoImages()}
   })
 }
 drawMemoImages();
 memoUpload.onclick=()=>memoFiles.click();
 memoFiles.onchange=async()=>{
   const files=Array.from(memoFiles.files);memoFiles.value='';
   if(!files.length)return;
   if(files.length+memoImages.length>3)return error('每项备注最多添加 3 张图片。');
   await processImages(async()=>{
     const added=[];
     for(const image of files)added.push(await compressLocalPhoto(image));
     memoImages=memoImages.concat(added);drawMemoImages()
   })
 };
 const typed=()=>[...codeList.querySelectorAll('.pickupRow')].map(r=>{const [code,phone]=r.querySelectorAll('input');return {code:code.value,phone:phoneOf(phone.value)}});
 // Redraw so row numbers stay right; focus follows the row that was added or removed.
 const drawCodes=values=>{
  codeList.innerHTML=values.map(pickupRow).join('');
  codeList.previousElementSibling.classList.toggle('multiple',values.length>1);
  for(const b of codeList.querySelectorAll('.pickupDrop'))b.hidden=values.length<2
 };
 const saved=$('pickup').checked?pickupCodes(a.pickupCodes):[];
 drawCodes(saved.length?saved:[{code:'',phone:''}]);
 // The time picker is two columns, hours and minutes, that scroll and snap to the middle line.
 const rowH=col=>col.querySelector('.wheelItem').offsetHeight;
 const shutWheel=()=>{
  for(const col of wheelBox.querySelectorAll(".wheelCol"))col.onscroll=null;
  wheelBox.hidden=true;pickBtn.setAttribute('aria-expanded','false')};
 const openWheel=()=>{
  const t=timeOf(timeInput.value)||'10:00';
  wheelBox.innerHTML='<div class="wheelHead"><span>上下滑动选择时间</span><button type="button" class="link" data-wheel="clear">清除时间</button></div><div class="wheelBody"><span class="wheelBand" aria-hidden="true"></span>'+wheelCol('小时',24)+'<b class="wheelColon">:</b>'+wheelCol('分钟',60)+'</div><div class="wheelFoot"><button type="button" class="btn" data-wheel="done">完成</button></div>';
  wheelBox.hidden=false;pickBtn.setAttribute('aria-expanded','true');
  const [hourCol,minCol]=wheelBox.querySelectorAll('.wheelCol');
  // A column's choice is the row resting on the middle line. Tapping a row scrolls it there.
  const settle=col=>{
   const items=col.querySelectorAll('.wheelItem'),item=items[clamp(Math.round(col.scrollTop/rowH(col)),0,items.length-1)],was=col.querySelector('.wheelItem.on');
   if(was!==item){
    was?.classList.remove('on');was?.removeAttribute('aria-selected');
    item.classList.add('on');item.setAttribute('aria-selected','true')
   }
   return item.textContent
  };
  const read=()=>{if(!wheelBox.hidden&&hourCol.offsetHeight)timeInput.value=settle(hourCol)+':'+settle(minCol)};
  for(const col of [hourCol,minCol]){
   const items=[...col.querySelectorAll('.wheelItem')];
   const select=i=>{col.scrollTop=clamp(i,0,items.length-1)*rowH(col);read()};
   col.onscroll=read;
   col.onclick=e=>{const item=e.target.closest('.wheelItem');if(item)select(items.indexOf(item))};
   col.onkeydown=e=>{
    if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
    e.preventDefault();
    select(e.key==='Home'?0:e.key==='End'?items.length-1:Math.round(col.scrollTop/rowH(col))+(e.key==='ArrowUp'?-1:1))
   }
  }
  hourCol.scrollTop=+t.slice(0,2)*rowH(hourCol);minCol.scrollTop=+t.slice(3)*rowH(minCol);read();
  wheelBox.scrollIntoView({block:'nearest'})
 };
 pickBtn.onclick=()=>wheelBox.hidden?openWheel():shutWheel();
 wheelBox.onclick=e=>{
  if(!e.target.closest('[data-wheel]'))return;
  if(e.target.dataset.wheel==='clear')timeInput.value='';
  shutWheel();pickBtn.focus()
 };
 timeInput.oninput=shutWheel;
 timeInput.onchange=()=>{const t=timeOf(timeInput.value);if(t)timeInput.value=t};
 $('pickup').onchange=()=>{onBox.hidden=!$('pickup').checked;if(onBox.hidden)shutWheel()};
 addCode.onclick=()=>{
  if(typed().length>=pickupMax)return error('每件展品最多保存 '+pickupMax+' 个场取码。');
  drawCodes(typed().concat({code:'',phone:''}));codeList.lastElementChild.firstChild.focus()
 };
 codeList.onclick=e=>{
  const b=e.target.closest('.pickupDrop');if(!b)return;
  const i=[...codeList.children].indexOf(b.parentElement),left=typed();left.splice(i,1);drawCodes(left);
  codeList.children[Math.min(i,left.length-1)].firstChild.focus()
 };
 $('editor').onsubmit=e=>{
  e.preventDefault();if(processing)return;const booth=norm($('code').value);
  if(CPPReader.needsCompanyPrefix(booth))return error('请补全企业摊前缀，例如 CPA02、CPB02 或 CPS03。');
  if(!valid(booth))return error('请输入包含数字的完整摊位号，例如壹C08。');
  const on=$('pickup').checked,time=timeInput.value.trim(),rows=typed();
  if(on&&time&&!timeOf(time))return error('场取时间请按 24 小时制填写，例如 10:30。');
  const bad=on&&rows.find(r=>r.phone&&!phoneOk(r.phone));
  if(bad)return error('手机号格式不对，请只填数字，例如 13812345678。');
  const o=mk({booth,title:$('book').value,circle:$('circle').value.trim(),must:$('must').checked,urgent:$('urgent').checked,quantity:+$('quantity').value||1,price:$('price').value===''?null:+$('price').value,heat:$('heat').value===''?null:+$('heat').value,memo:$('memo').value.trim(),memoImages,...(on?{pickup:true,pickupCodes:rows,pickupTime:time,pickupImage}:{})});
  if(S.items.some(b=>b.uid!==id&&sameItem(b)===sameItem(o)))return error('清单已有相同摊位和作品。');
  if(isNew&&S.items.length>=2000)return error('清单最多保留 2,000 项。');
  if(isNew)S.items.push(o)
  else {const prev=a.booth; Object.assign(a,o,{uid:id,done:a.done}); delete a.pickupNote; if(!o.pickup){delete a.pickup;delete a.pickupCodes;delete a.pickupTime;delete a.pickupImage} if(prev!==booth&&!S.items.some(w=>w.booth===prev)){S.deferred=S.deferred.map(b=>b===prev?booth:b); S.visitTrail=S.visitTrail.map(b=>b===prev?booth:b)}}
  close();dismiss();refresh(true,true);
  toast('已保存 '+booth+(!locate(booth)?'，点摊位号可核对编号':isPlanned()?'，路线已更新':''));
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
 modal('怎么用逛本地图','<p>本工具由同好制作，非官方出品，免费使用，不盈利。无需注册。</p>'+routeDisclaimer()+
 '<h3>离线逛展</h3><p>提前联网打开，查看「更多」里的离线状态。建议把路线图另存到相册。访问 CPP 官网需要联网。场馆通行以现场指引为准。</p>'+
 '<h3>准备心愿单</h3><p>在「导入心愿单」里选择 CPP 表格、粘贴、浏览器助手或手动添加。逛展途中，点路线列表末尾的「＋ 导入心愿单」可继续添加。编辑摊位时可设置必买。点展馆放大，再点街区查看摊号。摊位按场地图估算，未匹配的编号可能只标到馆或片区，点清单里的摊位号可手动校正。</p>'+
 '<h3>进出场指南</h3><p>点地图左上角的「进出场指南」，按票种看入场路线、下车点和停车场。离场可按交通方式查出口、接驳时间和原图。现场可能提前分流，请听从广播和工作人员指引。</p>'+
 '<h3>规划路线</h3><p>选好票种和入口，点「路线规划」。点「逛摊顺序」右侧的排序按钮，可选按热度、按距离、自定义或 AI 智能排序。AI 在本机结合起点、距离、热度和必买标记安排先后。勾选「逛完后用 AI 重排」，每次点「已逛完」都会从这一摊重新安排余下路线。自定义时可以拖动或点击手柄调整顺序。场馆通行以现场指引为准。</p>'+
 '<h3>逛摊与回访</h3><p>点「已逛完」从刚打卡的位置继续。排队太久可以点「稍后再逛」，逛完另外两摊后，顺路时会提醒回访。切到心愿单可核对红色未逛和绿色已逛的摊位，点勾可恢复。拖动地图和清单之间的横条。上拉看完整清单，下拉看全图。双指可以缩放地图。</p>'+
 '<h3>本机数据与隐私</h3><p>清单、个人底图和进度保存在当前设备的浏览器中。换浏览器或清理数据前，请先在「更多」做本机备份，另存原始底图。</p>'+
 '<p>本工具仅在您的设备上解析导入文件并计算路线，不会上传您的心愿单。访问网页时托管服务可能处理 IP、请求时间等访问日志。清单持续保留到手动清除或浏览器回收空间，可在「更多 → 本机备份」中清除。共用设备时请留意隐私。</p>'+
 '<h3>清单和分享</h3><p>「更多」里可传到手机、保存路线和分享工具。普通分享仅包含本工具的网址。个人码与备份包含清单，持有者可读取，请勿公开。</p>'+
 anchor('https://www.allcpp.cn/allcpp/event/event.do?event=7454','查看 CPP 活动公告','Info'))
}
