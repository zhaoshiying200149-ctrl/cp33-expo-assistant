'use strict';
const PassagePanel=(()=>{
 const icon='<svg aria-hidden="true" viewBox="0 0 24 24" class="ico" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg>';
 const hm=Passages.hm;
 function one(){return isRouteView()&&!S.boothsOnly&&trip.length>1&&(S.nextLegOnly??(trip.length>10))}
 function exitPath(p,scale){
  const points=p.exit?.points;
  if(!points?.length||!scale)return '';
  const last=points.at(-1);
  return '<g aria-label="散场方向示意，至内圈"><polyline fill="none" stroke="#087866" stroke-width="'+3/scale+'" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="'+6/scale+' '+5/scale+'" points="'+points.map(a=>a.x+','+a.y).join(' ')+'"/><g transform="translate('+last.x+' '+last.y+') scale('+1/scale+')"><circle r="6" fill="#087866" stroke="white" stroke-width="2"/><text y="-11" text-anchor="middle" stroke="white" stroke-width="3" paint-order="stroke" font-weight="bold" font-size="11" fill="#086957">'+p.exit.short.replace('离场方向','离场')+'</text></g></g>'
 }
 function map(){
  const p=tripInfo,focus=one(),alert=p.detour>=0||p.time.peak;
  $('mapkey').innerHTML='<button id="timeChip" class="timeChip'+(alert?' alertTime':'')+'" type="button" data-do="passage" aria-label="时间规划，'+esc(Passages.summary(p))+'">'+icon+'时间规划 · '+hm(trip.length?p.finish:p.exitAt)+(trip.length?' 逛完':' 离场')+ic('ChevronDown')+'</button>'+
   (trip.length>1?'<button type="button" data-do="legView" class="legView" aria-pressed="'+focus+'">'+ic(focus?'Layers':'Route')+(focus?'显示全程':'只看下段')+'</button>':'')+
   (trip.length?'<div class="lineKey">蓝线下一段'+(trip.length>1&&!focus?' · 虚线后续':'')+(p.exit?.points&&!focus?' · 绿线离场方向':'')+'</div>':'');
  $('mapkey').classList.toggle('withRoute',trip.length>0)
 }
 function card(p){return '<button type="button" data-do="passage" class="passCard'+(p.time.peak||p.detour>=0?' warn':'')+'">'+icon+'<span><b>'+Passages.summary(p)+'</b><small>'+esc(p.hint)+'</small></span>'+ic('ChevronRight')+'</button>'}
 function frameNext(){
  const path=tripInfo.legs[0]?.points;
  if(!path?.length||!scale||!viewW||!viewH)return;
  const xs=path.map(p=>p.x),ys=path.map(p=>p.y);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const fitScale=scale/zoom;
  const size=Math.min((viewW-94)/Math.max(1,maxX-minX),(viewH-155)/Math.max(1,maxY-minY));
  zoom=clamp(size/fitScale,1,3.7);
  layout({x:(minX+maxX)/2,y:(minY+maxY)/2-16/(fitScale*zoom)});applyView()
 }
 function toggle(){
  const focus=!one();S.nextLegOnly=focus;
  dismiss();if(focus&&bigMap.open)frameNext();
  draw();map();save();
  if(focus&&tripInfo.legs[0]?.length===0)toast('下一站与起点在同一片区')
 }
 const minutes=(id,title,val,min=0,max=90)=>'<label>'+title+'<span class="dpNumber"><input type="number" inputmode="numeric" min="'+min+'" max="'+max+'" step="1" required id="'+id+'" value="'+val+'"><span>分</span></span></label>';
 function settings(code){
  const fromPlan=$('dlg').open&&!!$('itinerary');
  const old=Passages.read(S),draft=Passages.read(S),now=()=>Passages.shanghai().now;
  const initial=draft.mode==='now'?now():draft.start;
  modal('今日行程','<form id="dayForm" novalidate>'+
   '<section id="daySummary" aria-live="polite"></section>'+
   '<div class="dpFields"><label><span>出发时间</span><input type="time" id="passTime" required value="'+hm(initial)+'"></label>'+
   minutes('passPace','每摊停留',draft.pace,1,360)+minutes('walkPace','每段步行',draft.walk)+'</div>'+
   '<div class="dpAuto"><button type="button" id="nowStart">从现在出发</button><small id="timeMode"></small></div>'+
   '<p class="dpHint">停留含排队和购买。步行按每段预留，含入口到首摊。可在下方单改某一摊。</p>'+
   '<section class="dpBlock"><div class="dpBar"><h3>休息时间</h3><button type="button" id="addBreak">＋ 添加休息</button></div><div id="breakRows"></div></section>'+
   '<section class="dpBlock"><div class="dpBar"><h3>通行与散场</h3><label class="dpCheck"><input type="checkbox" id="passClosed" '+(draft.closed?'checked':'')+'>已提前封路</label></div>'+
   '<div class="dpFields dpExit"><label>散场方向<select id="exitPick"><option value="auto">按末摊建议</option><option value="north">北侧</option><option value="east">东侧</option><option value="southwest">西南侧</option></select></label>'+
   minutes('exitWalk','离场预留',draft.leave,0,180)+minutes('detourExtra','绕行加时',draft.extra)+'</div>'+
   '<div id="peakHint"></div><p class="dpHint">预计 15:00 起西出口和 4、5 馆直连关闭。跨馆预计 15:00 或更晚到达时绕行。绿线只指向内圈，离场请看现场标识。</p></section>'+
   '<section class="dpBlock" id="dayStops"><div class="dpBar"><h3 id="slotTitle">逐摊安排</h3><button id="resetSlots" type="button">恢复统一用时</button></div>'+
   '<div class="dpLegend"><span>到达 — 离开</span><span>摊位</span><span>停留（分）</span></div><div id="slotRows"></div><p class="dpHint" id="pendingSlots"></p></section>'+
   '<div class="dpFoot"><div id="dpError" role="alert"></div><div><button type="button" id="passBack" class="btn">取消</button><button class="btn primary" type="submit" id="applyDay">应用行程</button></div></div></form>');
  const form=$('dayForm'),holder=$('slotRows'),fields=new Map();
  $('exitPick').value=draft.exit;
  const back=()=>{if(fromPlan)openItinerary();else close()};
  $('passBack').onclick=back;
  const breaks=()=>{
   $('breakRows').innerHTML=draft.breaks.map((b,i)=>'<div class="dpRest"><input type="time" aria-label="休息开始" required value="'+hm(b.at)+'">'+minutes('rest'+i,'休息',b.duration,1,300)+'<small></small><button type="button" aria-label="移除休息">'+ic('Trash2')+'</button></div>').join('')+
   (draft.breaks.length?'<p class="dpHint">按时暂停，未完成的步行或购物顺延。行程外的休息不计时。</p>':'');
   Array.from($('breakRows').querySelectorAll('.dpRest')).forEach((el,i)=>el.querySelector('button').onclick=()=>{draft.breaks.splice(i,1);breaks();update()})
  };
  breaks();
  function showRows(result){
   const arr=result.trip,info=result.info;
   $('slotTitle').textContent='逐摊安排 · '+arr.length+' 摊';
   $('pendingSlots').textContent=pending.length?pending.length+' 摊待定位，未计入行程。':'';
   $('resetSlots').hidden=!Object.keys(draft.overrides).length;
   for(let i=0;i<arr.length;i++){
    const g=arr[i],r=info.legs[i],b=g.booth;
    if(!fields.has(b)){
     const el=document.createElement('div');el.className='dpSlot';el.dataset.booth=b;
     el.innerHTML='<div><b></b><small></small></div><div><strong>'+esc(b)+'</strong><small>'+esc(g.items.filter(x=>!x.done&&x.title!==b).map(x=>x.title).join('、')||Journey.hall(g))+'</small></div><input type="number" min="1" max="360" step="1" inputmode="numeric" aria-label="'+esc(b)+' 停留分钟">';
     const field=el.querySelector('input');
     field.oninput=()=>{if(field.value==='')delete draft.overrides[b];else draft.overrides[b]=Number(field.value)};
     fields.set(b,el)
    }
    const el=fields.get(b),field=el.querySelector('input');
    const isCustom=Object.hasOwn(draft.overrides,b);
    if(document.activeElement!==field)field.value=isCustom?String(draft.overrides[b]):'';
    field.placeholder=String(draft.pace);
    el.classList.toggle('custom',isCustom);
    el.querySelector('b').textContent=r.arrive+'–'+r.end;
    el.querySelector('small').textContent=['步行 '+r.walk+' 分',r.rest?'休 '+r.rest+' 分':'',r.via==='detour'?'绕行':r.via==='direct'?'直连':''].filter(Boolean).join(' · ');
    if(holder.children[i]!==el)holder.insertBefore(el,holder.children[i]||null)
   }
  }
  const invalid=msg=>{$('dpError').textContent=msg;$('applyDay').disabled=true;return false};
  function update(){
   const at=Passages.parse($('passTime').value);
   if(at===null)return invalid('请填写出发时间。');
   draft.start=at;
   draft.spent=draft.mode==='fixed'&&old.mode==='fixed'&&old.start===at?old.spent:{};
   draft.closed=$('passClosed').checked;draft.date=Passages.shanghai().today;draft.exit=$('exitPick').value;
   for(const [field,id] of [['pace','passPace'],['walk','walkPace'],['extra','detourExtra'],['leave','exitWalk']]){
    const n=$(id);if(!n.value||!n.validity.valid)return invalid('请填写 '+n.min+'–'+n.max+' 分钟的整数。');
    draft[field]=Number(n.value)
   }
   for(const [b,el] of fields)if(!el.querySelector('input').validity.valid)return invalid(b+' 停留时间应为 1–360 分钟。');
   const list=[];
   for(const el of $('breakRows').querySelectorAll('.dpRest')){
    const [t,d]=el.querySelectorAll('input'),a=Passages.parse(t.value),n=Number(d.value);
    if(a===null||!d.validity.valid)return invalid('请填写休息开始时间和 1–300 分钟的时长。');
    el.querySelector('small').textContent='至 '+hm(a+n);
    list.push({at:a,duration:n})
   }
   draft.breaks=list;
   const sorted=list.slice().sort((a,b)=>a.at-b.at);
   if(sorted.some((b,i)=>i&&b.at<sorted[i-1].at+sorted[i-1].duration))return invalid('两次休息时间有重叠，请调整。');
   const result=planForTime({...S,dayPlan:draft},groups.map(g=>({...g}))),p=result.info;
   $('applyDay').disabled=false;$('dpError').textContent='';
   $('nowStart').setAttribute('aria-pressed',draft.mode==='now');
   $('timeMode').textContent=draft.mode==='now'?'跟随上海时间，可改出发时间':p.time.spent?'已按打卡推进至 '+p.time.stamp:'按设定时间推算，打卡后更新';
   $('daySummary').innerHTML='<div><span>预计逛完<b>'+hm(p.finish)+'</b></span><span>预计离场<b>'+hm(p.exitAt)+'</b></span><span>剩余用时<b>'+(p.exitAt-p.time.mins)+' 分</b></span></div>'+
    '<p>购物 '+p.shopping+' 分 · 步行 '+p.walking+' 分 · 休息 '+p.rest+' 分 · 离场 '+(p.exit?draft.leave:0)+' 分</p>';
   $('peakHint').className=p.detour>=0||p.time.peak||p.exitPeak?'dpWarn':'';
   $('peakHint').innerHTML='<b>'+esc(p.hint)+'</b>'+(p.exit?'<span>'+esc(p.exit.text)+'</span>':'')+(p.exitAt>=1440?'<span>预计跨天，请缩短行程并核对闭馆时间。</span>':'');
   showRows(result);
   return true
  }
  $('passTime').oninput=()=>{draft.mode='fixed'};
  $('nowStart').onclick=()=>{draft.mode='now';$('passTime').value=hm(now());update()};
  $('addBreak').onclick=()=>{
   if(!update())return;
   if(draft.breaks.length>=20){$('dpError').textContent='最多添加 20 段休息。';return}
   let at=Math.max(draft.mode==='fixed'?draft.start:now(),...draft.breaks.map(b=>b.at+b.duration))+30;
   if(at>=1440)at=1439;draft.breaks.push({at,duration:15});breaks();update()
  };
  $('resetSlots').onclick=()=>{draft.overrides={};for(const el of fields.values())el.querySelector('input').value='';update()};
  form.oninput=update;form.onchange=update;
  form.onsubmit=e=>{
   e.preventDefault();if(!update())return;
   S.dayPlan=Passages.clean(draft,S.items);delete S.passage;
   refresh();back();if(!fromPlan)toast(Passages.summary(tripInfo))
  };
  update();
  if(code&&fields.has(code)){
   const target=fields.get(code);target.classList.add('picked');
   requestAnimationFrame(()=>target.scrollIntoView({block:'center'}))
  }
 }
 function tick(){
  if(!ready||!isRouteView()||S.boothsOnly||document.hidden||!tripInfo||document.body.classList.contains('reordering'))return;
  const prev=tripInfo.time,next=Passages.clock(S,Date.now(),visited.length,prev.smart);
  if(next.mins===prev.mins&&next.today===prev.today&&next.mode===prev.mode)return;
  const old=tripInfo.detour;
  refresh(false);
  if(!$('dlg').open&&(next.peak!==prev.peak||old!==tripInfo.detour))toast(tripInfo.hint)
 }
 function watch(){
  const run=()=>{tick();setTimeout(run,60050-Date.now()%60000)};
  setTimeout(run,60050-Date.now()%60000);
  document.addEventListener('visibilitychange',tick);
  window.addEventListener('pageshow',tick);window.addEventListener('focus',tick)
 }
 return {map,one,card,toggle,settings,watch,frameNext,exitPath}
})();
