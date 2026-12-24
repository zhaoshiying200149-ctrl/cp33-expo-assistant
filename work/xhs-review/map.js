// The only custom point is a relative position on the built-in CP33 diagram.
const M=null; // Shared geometry and image export use null for the built-in diagram.
function chosenGate(){
  return S.gate==='own'&&S.diagramStart
    ?{id:'own',name:'自选起点',x:S.diagramStart.x,y:S.diagramStart.y}
    :entrances.find(g=>g.id===S.gate)
}
function indexMap(){
  W=1120;H=840;
  $('base').innerHTML=Atlas.pic();
  $('world').style.width=W+'px';$('world').style.height=H+'px';
  $('wire').setAttribute('viewBox','0 0 '+W+' '+H);
  entrances=Atlas.gates.map(([name,x,y],i)=>({name,id:String(i),x:x/W,y:y/H}));
  if(!chosenGate())S.gate=Journey.ok(S.ticket)?String(S.ticket):'0';
  S.gate=String(S.gate);
  fit()
}
function setGate(id){
  if(id==='pick'){
    stopZoomAnim();dismiss();lastTap=null;window.phoneHome?.expose();
    clearTimeout(toastTime);$('toast').hidden=true;
    pick=true;view.classList.add('placing');$('pick').hidden=false;
    return
  }
  if(!Journey.ok(id))return;
  S.ticket=String(id);delete S.diagramStart;
  applyStart(S.ticket)
}
function assign(x,y){
  if(![x,y].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return toast('请点在示意图范围内');
  S.diagramStart={x,y};applyStart('own')
}
function applyStart(id){
  S.gate=id;
  // Keep visit order and deferrals. The next check-in resumes live routing.
  S.fromStart=!!S.visitTrail.length;
  dismiss();refresh();
  if(!isPlanned())return toast('已设好起点，点「路线规划」开始');
  toast(S.mode==='custom'&&!S.autoRank?'起点已更新，保留手动顺序':'已从新起点更新路线')
}
document.addEventListener('click',e=>{
  if(pick&&!e.target.closest('#stage,#gateOptions,#bigMap'))dismiss()
},true);
function locate(code){return Atlas.locate(code,false)}
function exportMenu(){
 if(!S.items.length)return toast('请先添加摊位或导入心愿单。');
 if(!ordered.length)return visitHistory();
 const count=groups.filter(g=>g.pos&&!g.done).length;
 modal('保存地图', '<p>图中有 '+count+' 个待逛摊位'+(pending.length?'，另有 '+pending.length+' 个摊位未匹配馆区':'')+'。</p>'+
 (!S.boothsOnly&&trip.length?button('png','生成路线图','btn primary wide','Route'):'')+
 (count?button('boothPng','仅摊位图 · 无路线',S.boothsOnly?'btn primary wide':'btn wide','MapPinned'):'<div class="tip">请先在心愿单中核对摊位号。</div>')+
 button('txt','查看文字清单','btn wide','ListOrdered')+
 '<p>圆点字母对应下方索引，同片区或相邻摊位会合并显示。生成后可预览或保存到相册。</p>')
}

