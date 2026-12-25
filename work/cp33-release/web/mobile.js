'use strict';
// Both legacy /cp33/ and the CloudBase app alias share the public app root. Never forward a query or fragment.
const publicHome=()=>'https://cp33-route-inclined-wasp-d5gs75cyr39464f92.webapps.tcloudbase.com/';
const allowPocketRoute=()=>isPlanned()&&!S.boothsOnly;
const personalQr=(value,offline=false)=>{
 const code=qrcode(0,'M'),original=qrcode.stringToBytes;
 try{
   if(offline)qrcode.stringToBytes=text=>Array.from(new TextEncoder().encode(text));
   code.addData(value,'Byte');code.make()
 }finally{qrcode.stringToBytes=original}
 const modules=code.getModuleCount();
 return {
  view:`<div class="pocketQr" role="img" aria-label="${offline?'离线文字路线码':'个人清单二维码'}">${code.createSvgTag(5,20)}</div>`,
  save(){
   const c=document.createElement('canvas'),s=10;c.width=c.height=(modules+8)*s;
   const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#102b38';
   for(let row=0;row<modules;row++)for(let col=0;col<modules;col++)if(code.isDark(row,col))ctx.fillRect((col+4)*s,(row+4)*s,s,s);
   c.toBlob(blob=>blob?download(blob,(offline?'逛本地图-离线文字码':'逛本地图-个人清单码')+'-12月'+linkedDay+'日.png'):error('无法导出，请直接扫码。'),'image/png')
  }
 }
};
function pocketText(p,origin,route,all,event,mode,current=null,passage=''){
 const clean=v=>String(v||'').replace(/\s+/g,' ').trim();
 const lines=[clean(event)+' · '+(current?.booth?mode.replace('距入口','距当前摊位'):mode)];
 if(all.length&&all.every(g=>g.done))return lines.concat('全部逛完了').join('\n');
 if(current?.booth)lines.push('从 '+clean(current.booth)+' 出发');
 else if(!p.shortcut)lines.push(p.title,p.native?p.brief:p.walk);
 else lines.push(p.brief||origin?.name||'起点待定');
 if(passage)lines.push(passage,'西出口约 15:00 关闭，通道调整以现场指引为准。');
 const listed=new Set();
 function stop(g,n){
   listed.add(g.booth);
   lines.push(n+' '+clean(g.booth)+'  '+Journey.hall(g)+(g.passageTip?' · '+g.passageTip:'')+(g.deferred?' · 稍后再逛':''));
   for(const a of g.items)if(!a.done)lines.push((a.must?'必买 ':'')+(a.urgent?'限量 ':'')+clean(a.title||a.circle)+(a.quantity?' '+a.quantity+' 件':'')+(a.price!=null?' 总价 ¥'+a.price:''));
 }
 route.filter(g=>!g.done).forEach((g,i)=>stop(g,(i+1)+'.'));
 for(const g of all)if(!g.done&&!listed.has(g.booth))stop(g,g.pos?'待排':'待定位');
 lines.push('方位仅供参考，请按现场指引通行。');
 return lines.join('\n')
}
function pocketTabs(offline){
 return `<div class="pocketTabs" role="group" aria-label="传到手机的方式"><button type="button" data-do="offlinePocket" aria-pressed="${offline}">离线文字</button><button type="button" data-do="webPocket" aria-pressed="${!offline}">网页导入</button></div>`
}
function offlinePocket(){
 if(!allowPocketRoute())return webPocket();
 if(!ready||!S.items.length)return;
 const current=typeof activeOrigin==='function'?activeOrigin():null;
 const value=pocketText(journey(),start,trip,groups,S.event+' · 12 月 '+linkedDay+' 日',modeTitle(),current);
 const small=new TextEncoder().encode(value).length<=1100;
 const code=small?personalQr(value,true):null;
 modal('把路线带到手机',`<div class="pocket">
   ${pocketTabs(true)}
   <p class="pocketIntro">${code?'用支持文本的扫一扫查看路线，可复制到备忘录。无需打开网页。':'清单较长，单个文字码放不下。可下载完整清单发到手机。'}</p>
   ${code?code.view:''}
   <div class="pocketButtons">${trip.length?button('png','保存路线图','btn ink','Download'):''}${code?button('saveOfflineQr','保存离线文字码','btn','QrCode'):button('txt','下载完整清单 TXT','btn','FileDown','full')}</div>
   <p class="pocketHelp">${trip.length?'相机不识别文字码时，把路线图发到手机，存进相册。':'没有待走的路线，可先检查起点、摊位定位和已逛进度。'}${trip.length&&S.items.length>36?'多页图片请逐张保存，也可下载完整清单。':''}</p>
   <p class="pocketPrivacy">含私人心愿单，请勿公开转发。离线内容不会自动更新。</p>
   ${code?button('txt','下载完整清单 TXT','link pocketLoad','FileDown','full'):''}
   ${button('loadPocket','打开清单文件','link pocketLoad','FileUp')}
   </div>`);
 actions.saveOfflineQr=()=>code?.save()
}
function mobileHome(){
 if(!ready)return;
 if(!allowPocketRoute())return webPocket();
 if(!S.demo&&S.items.length)return offlinePocket();
 webPocket()
}
function webPocket(){
 if(!ready)return;
 if(S.demo||!S.items.length){
   modal('手机打开逛本地图',qr(publicHome())+`<p class="center">扫码打开本工具。导入自己的心愿单后，可以生成个人码，把清单带到手机。</p>${end(button('loadPocket','打开清单文件'),button('cpp','导入心愿单','btn ink','BookHeart'))}`);
   return
 }
 const pack=MobilePack.pack(S,M);
 const link=MobilePack.encode(pack,publicHome()),png=link?personalQr(link):null;
 const note=M?'<p>旧底图与图上标记不会传送，手机会使用内置示意图，请重新核对位置。</p>':'';
 modal('把清单带到手机',`<div class="pocket">${allowPocketRoute()?pocketTabs(false):''}
   <p class="pocketRoute">12 月 ${pack.day} 日心愿单</p>
   <div class="pocketHead">${ic('BookHeart')}<strong>${S.items.length} 件 · ${groups.length} 摊${pack.later?.length?' · '+pack.later.length+' 摊稍后再逛':''}</strong><span>${esc(modeTitle())}</span></div>
   ${png?png.view+'<p class="center">扫码打开本工具，核对清单后确认导入。</p>':'<h3>清单较长，请使用清单文件</h3><p>把下方文件发到自己的手机，在「本机备份」中选择「导入备份」。</p>'}
   <p class="pocketPrivacy">仅供自己使用。拿到${png?'二维码或':''}文件的人能看到这份清单、进度和路线。${pack.pickup?'<strong>也包含场取码、手机号和场取图片。</strong>':''}${pack.notes?'<strong>也包含备注和备注图片。</strong>':''}请勿公开转发。</p>
   <p class="pocketHelp">只传当前内容，后续改动需重新传送。不会传递 CPP 登录状态。</p>${note}
   <div class="pocketButtons">${png?button('savePocketQr','保存个人码','btn ink','QrCode'):''}${button('savePocketFile','下载清单文件',png?'btn':'btn ink','FileDown')}</div>
   ${button('loadPocket','打开清单文件','link pocketLoad','FileUp')}
   </div>`);
 actions.savePocketFile=()=>downloadPocket(pack,'逛本地图-手机清单.cp33.json');
 actions.savePocketQr=()=>png?.save()
}
function downloadPocket(pack,name){
 const blob=MobilePack.fileBlob(pack);
 if(!blob)return pocketSizeError(true);
 download(blob,name.replace(/\.cp33\.json$/,'-12月'+pack.day+'日.cp33.json'))
}
function pocketSizeError(exporting){
 const message=exporting?'请先另存场取凭证和备注图片，减少清单中的图片后再备份。未生成文件，原清单仍保留在本机。':'请改用较小的备份文件。当前清单没有变化，请保留原备份。';
 modal('清单超过 '+MobilePack.maxMiB+' MiB', '<p>'+message+'</p>'+end(button('close','知道了','btn primary')))
}
function pocketError(){
 modal('未能读取清单',`<p>个人码可能被截断，或文件格式不匹配。请重新扫码，也可以下载清单文件后在本机选择。现有内容保持不变。</p>${end(button('close','关闭'),button('loadPocket','打开清单文件','btn ink'))}`)
}
function receivePocket(pack){
 const next=MobilePack.restore(pack);
 if(pack.source==='cpp-visible'){
   if(next.event!=='COMICUP 33')throw Error('活动信息不匹配');
   return preview({items:next.items,event:next.event,cpp:true})
 }
 // Local storage is bound to one day at page load. Never write a different
 // day's data or keep a temporary copy of the user's file across navigation.
 if(pack.day&&pack.day!==linkedDay){
   actions.acceptPocket=()=>{};
   return modal('清单日期不同',`<p id="pocketDay">这份清单属于 <strong>12 月 ${pack.day} 日</strong>，当前打开的是 12 月 ${linkedDay} 日。两天的清单都没有改动。</p>
    <p>请切换到 12 月 ${pack.day} 日，再重新选择文件或扫描个人码。</p>
    ${end(button('close','取消'),button('lkSwitch','切换到 12 月 '+pack.day+' 日','btn primary','',pack.day))}`)
 }
 const hasLocal=!S.demo&&S.items.length>0;
 const keep=hasLocal||M||Object.keys(S.pins).length||S.custom;
 const count=new Set(next.items.map(a=>a.booth)).size;
 const target=next.gate==='own'?'自定起点':Journey.tickets[next.ticket]||'导入后请选择入场口';
 const sort=next.mode==='custom'?(next.autoRank?'AI 智能排序':'自定义优先级'):next.mode==='short'?'按距离':'按热度';
 const lastVisit=next.visitTrail?.at(-1);
 const later=new Set(next.deferred);
 const rows=next.mode==='custom'?WishOrder.manual(next.items,next.manualOrder):next.items;
 modal('接收个人心愿单',`<div class="pocket">
   <p id="pocketDay" class="pocketRoute">${pack.day?'':'旧版清单未记录日期，请核对。'}将导入 <strong>12 月 ${linkedDay} 日</strong> 的心愿单。</p>
   <div class="pocketHead">${ic('BookHeart')}<strong>${next.items.length} 件 · ${count} 摊${later.size?' · '+later.size+' 摊稍后再逛':''}</strong><span>${sort}</span></div>
   <p class="pocketRoute">${esc(next.event)} · ${lastVisit?'上次逛到 '+esc(lastVisit):esc(target)}</p>
   ${pack.own&&!next.custom?'<p>未能定位原起点。导入后请在地图上重新选择起点。</p>':''}
   <div class="preview">${rows.slice(0,40).map(a=>'<div><strong>'+esc(a.booth)+'</strong>'+esc(a.title)+(a.done?' · 已逛':later.has(a.booth)?' · 稍后再逛':'')+'</div>').join('')}${rows.length>40?'<div>仅预览前 40 件，确认后导入全部。</div>':''}</div>
   ${pack.external?'<p>原设备使用旧底图，这里只接收清单和路线设置，请核对场地图。</p>':''}
   ${keep?`<p>本机已有${hasLocal?S.items.length+' 件展品':'自定义地图或标记'}。默认只合并新展品，保留本机顺序、进度、当前位置和地图。</p><label class="boxline pocketCheck"><input type="checkbox" id="takePocket">改用这份清单、进度和路线，替换本机清单、地图与标记</label>`:'<p>确认后在本浏览器保存清单、逛展进度和路线设置。</p>'}
   <p class="pocketHelp">这是转移时的内容，未连接 CPP 账号。请只接收自己生成的清单。</p>
   ${end(button('close','取消'),button('acceptPocket',keep?'合并新展品':'确认导入','btn primary','Check'))}
   </div>`);
 if(keep)$('takePocket').onchange=e=>$('dlg').querySelector('[data-do=acceptPocket]').lastChild.textContent=e.target.checked?'确认替换本机数据':'合并新展品';
 actions.acceptPocket=()=>{
   const replace=!keep||$('takePocket').checked;
   let n=0;
   if(replace){
     S={iconStyle:S.iconStyle,boothsOnly:false,routePlanned:false,panel:"wish",...next};M=null;n=S.items.length
   }else{
     const keys=new Set((S.demo?[]:S.items).map(sameItem)),add=[];
     for(const a of rows){if(!keys.has(sameItem(a))){add.push(a);keys.add(sameItem(a))}}
     if(keys.size>2000)return error('合并后将超过 2,000 件，请拆分后再试。');
     n=add.length;
     if(S.demo){S.items=[];S.demo=false;S.manualOrder=null;S.visitTrail=[];S.deferred=[];S.event=next.event}
     S.items.push(...add)
   }
   forgetRemoval();close();dismiss();indexMap();refresh(false,true);save(replace);
   window.phoneHome?.show('home');
   toast(replace?'已接收 '+n+' 件展品':n?'已合并 '+n+' 件新展品':'没有新展品，已保留本机顺序');
   actions.acceptPocket=()=>{}
 }
}
function readPocketURL(){
 const fragment=location.hash;
 if(!fragment.startsWith(MobilePack.prefix))return;
 try{history.replaceState(null,'',location.pathname+location.search)}catch{}
 try{receivePocket(MobilePack.decode(fragment))}catch{pocketError()}
}
function setupPocket(){
 $('loadPocket').onchange=async e=>{
   const file=e.target.files[0];e.target.value='';
   if(!file)return;
   if(file.size>MobilePack.maxFile)return pocketSizeError(false);
   try{receivePocket(JSON.parse(await file.text()))}catch{pocketError()}
 };
 window.addEventListener('hashchange',readPocketURL);readPocketURL()
}
