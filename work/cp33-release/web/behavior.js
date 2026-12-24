'use strict';
// The profile stores the original wishlist plus view preferences. trip, groups,
// ordered, stops and map clusters are transient projections, never saved copies.
function isPlanned(){return S.routePlanned===true}
function isRouteView(){return isPlanned()&&S.panel==='route'}
// Migrate 029 aliases without removing works or changing their IDs, flags or pickup data.
function migrateBoothCodes(state){
  const aliases=new Map();
  for(const a of state.items){
    const code=CPPReader.canonicalCode(a.booth);
    if(!code||code===a.booth)continue;
    aliases.set(a.booth,code);
    if(a.title===a.booth)a.title=code;
    a.booth=code;
  }
  if(!aliases.size)return false;
  for(const name of ['deferred','visitTrail']){
    // Keep the last occurrence so a check-in is still the current origin.
    const list=(state[name]||[]).map(code=>aliases.get(code)||code);
    state[name]=[...new Set(list.reverse())].reverse();
  }
  const pins=state.pins||{};
  for(const [from,to] of aliases){
    if(!Object.hasOwn(pins,from))continue;
    if(!Object.hasOwn(pins,to))pins[to]=pins[from];
    delete pins[from];
  }
  return true;
}
function normalizeWishState(){
  S.arrival='inside';
  S.iconStyle=S.iconStyle==='bunny'?'bunny':'simple';
  if(!Array.isArray(S.deferred))S.deferred=[];
  if(!Array.isArray(S.visitTrail))S.visitTrail=[];
  S.pins ||= {};
  if(!S.items.length)S.routePlanned=false;
  if(!isPlanned()){S.panel='wish';S.boothsOnly=false}
  const ids=new Set(S.items.map(w=>w.uid)),codes=new Set(S.items.map(w=>w.booth));
  for(const field of ['manualOrder','rankBackup'])if(Array.isArray(S[field])){
    const live=S[field].filter(id=>ids.has(id));
    S[field]=live.length?live:null;
  }
  for(const code of Object.keys(S.pins))if(!codes.has(code))delete S.pins[code];
}
function setDisplayStops(){
  stops=!isRouteView()||S.boothsOnly ? groups.slice() :
    [...(start?trip:groups.filter(g=>!g.done&&g.pos)),...pending];
}
function unvisitItem(id){
  const a=item(id); if(!a?.done)return;
  a.done=false;
  if(!S.deferred.includes(a.booth))S.visitTrail=S.visitTrail.filter(b=>b!==a.booth);
  dismiss();refresh();toast(a.booth+' 已恢复为未逛')
}
function openTools(){
  const tools=[
    ...(CPLinked.community?[['cbProfile','个人资料','Pencil']]:[]),
    ['transport','进出场指南','Signpost'],['linkedCredits','关于联图','MapPinned'],
    ...(M?[['defaultMap','恢复示意图','RotateCcw']]:[]),
    ...(isRouteView()&&!S.boothsOnly?[['booths','只看摊位','MapPinned']]:[]),
    ['save',isPlanned()?'保存路线':'保存摊位图','Download'],
    ['mobileHome','传到手机','QrCode'],['share','分享工具','Share2'],
    ['profiles','本机备份','Save'],['offline','离线使用','MapPinned'],
    ['manageList','管理心愿单','ListFilter'],['guide','使用帮助','CircleHelp'],
    ['disclaimer','免责声明','ShieldCheck']
  ];
  const hiddenEntry=CPLinked.community?'<button type="button" class="cbBlank" aria-label="管理员入口"></button>':'';
  modal('更多','<div class="toolOptions">'+tools.map(([doIt,t,k])=>button(doIt,t,'btn',k)).join('')+hiddenEntry+'</div><p class="deviceInfo">'+esc(Profiles.status())+' · <span data-offline-label>'+esc(OfflineTools.label())+'</span>'+'</p>')
  const tile=$('inner').querySelector('.cbBlank')
  if(tile){
    let taps=0,last=0
    tile.onclick=()=>{
      const now=performance.now()
      taps=now-last<800?taps+1:1
      last=now
      if(taps===5){taps=0;actions.cbAdmin()}
    }
  }
}
function manageWish(){
  const action=(a,t,ico='',del=false)=>button(a,t,'btn wide'+(del?' del':''),ico);
  modal('管理心愿单','<p>'+groups.length+' 个摊位 · '+S.items.length+' 件展品</p>'+
    action('all','全部摊位','BookHeart')+action('must','只看必买','Star')+
    action('todo','待定位 · '+pending.length+' 摊','MapPin')+
    (visited.length||S.deferred.length? action('reset','重置进度','RotateCcw'):'')+
    (S.items.length?action('deleteWishes','批量删除','Trash2',true)+action('clear','清空心愿单','Trash2',true):action('cpp','导入心愿单','FileUp')))
}
const phoneWidth=()=>matchMedia('(max-width:800px), (orientation:landscape) and (max-height:540px) and (max-width:1100px)').matches;
let sortExpanded=false;
function present(){
  const route=isRouteView();
  const planned=isPlanned();
  document.documentElement.dataset.screen=route?'route':planned?'wish':'initial';
  $('viewModes').hidden=!planned;$('asRoute').setAttribute('aria-pressed',String(route));
  $('asWish').setAttribute('aria-pressed',String(!route));
  $('listName').textContent=route?'逛摊顺序':'我的心愿单';
  $('planNow').hidden=planned;
  $('planNow').disabled=!groups.length;
  $('imports').hidden=$('wishSearch').hidden=route;
  $('sortTrigger').hidden=!route;
  $('sortTrigger').innerHTML=ic('SlidersHorizontal')+esc(S.mode==='custom'&&S.autoRank?'AI 智能排序':modeNames[S.mode])+ic('ChevronDown');
  $('sortTrigger').setAttribute('aria-expanded',sortExpanded);
  $('sortTools').hidden=!route||!sortExpanded;
  $('list').setAttribute('aria-label',route?'按场馆分组的逛摊顺序':'按场馆分组的心愿单');
  const gate=entrances.find(h=>h.id===S.gate);
  const gateTitle=gate?(Journey.ok(gate.id)?Journey.tickets[gate.id]:gate.name):'选入场口';
  $('gateCaption').textContent=Journey.captions[gate?.id]||gateTitle;
  $('chooseGate').setAttribute('aria-label','票种与入场口，'+gateTitle);
  $('mapInfo').innerHTML=ic('Layers')+'<span>'+esc(M?M.name+(M.pages>1?' · 第 '+M.page+' 页':''):'场馆示意图')+'</span>'+(!M?'<small>点展馆放大，查看街区和摊号</small>':M.known?'<small>仅定位到馆或片区</small>':'');
  if(isRouteView()&&S.boothsOnly)$('mapInfo').innerHTML=button('booths','显示路线','link','Route');
  renderList();renderRoute();Appearance.apply();draw();
}
function renderNext(){
  const block=$('routebar'),first=trip[0];
  block.parentElement.hidden=!isRouteView();
  if(block.parentElement.hidden){block.replaceChildren();return}
  if(!first){
    block.innerHTML=!groups.length?'暂无待逛摊位，切换到心愿单添加。':
      visited.length===groups.length?'<button class="exitSummary" data-do="history"><b>已全部逛完</b><span>已逛记录 ›</span></button>'+button('transport','离场路线','btn leaveGuide','DoorOpen','exit'):!start?button('chooseEntry','请选择入场口或自定起点','btn ink','MapPin'):
      button('todo',pending.length+' 个摊位待定位','btn','MapPin');
    return
  }
  const direction=first.pos?.level==='手动'?'手动标记':Journey.hall(first);
  const badge=first.onWay?'顺路回访':first.deferred?'回访':'下一站';
  const name=first.items.find(w=>!w.done)?.title||'';
  const sub=[direction, name!==first.booth?name:''].filter(Boolean).join(' · ');
  const call=(act,label,kind,ico)=>button(act,label,'btn '+kind,ico,first.booth);
  block.innerHTML='<button type="button" id="nextSpot" data-do="loc" data-v="'+esc(first.booth)+'"><img data-skin src="bunny/flag.svg" alt=""><span><b>'+badge+' '+esc(first.booth)+'</b><small>'+esc(sub)+'</small></span></button>'+
    '<div class="nextActions">'+(first.deferred&&trip.length===1?call('cancelLater','取消推迟','laterBtn','Undo2'):call('later',first.deferred?'再次推迟':'稍后再逛','laterBtn',''))+call('finish','已逛完','finishBtn','Check')+'</div>'+
    followChoice();
}
function startPlanning(){
  if(!ready||isPlanned())return;
  if(!groups.length)return;
  if(visited.length===groups.length)return visitHistory();
  if(!start){toggleGate(true);return}
  if(!groups.some(g=>!g.done&&g.pos)){toast('请先点摊位号，核对展馆和编号');resetFilter('pending');return}
  S.routePlanned=true;S.panel='route';S.boothsOnly=false;
  dismiss();expandList(false);CPLinked.home();refresh(true,true)
}
function changeView(panel){
  if(!isPlanned()||S.panel===panel)return;
  dismiss();
  S.panel=panel;S.boothsOnly=false;S.filter='all';
  $('search').value='';$('list').scrollTop=0;
  setDisplayStops();BoothView.apply();present();save()
}
function switchCanvasOnly(){
  if(!isRouteView())return;
  if($('dlg').open)close();
  dismiss();S.boothsOnly=!S.boothsOnly;setDisplayStops();BoothView.apply();present();save()
}
function toggleGate(open){
  const el=$('gatePanel'),was=el.hidden;
  $('chooseGate').setAttribute('aria-expanded',String(open));el.hidden=!open;
  if(!open){if(!was)forgetSheet('gate');return}
  if(was)rememberSheet('gate',()=>toggleGate(false));
  const option=(id,name,detail)=>{
    const selected=id===S.gate&&!start?.booth;
    const pair=Journey.groups[id];
    const names=pair?'<span class="gatePair">'+pair.map(t=>'<b>'+esc(t)+'</b>').join('')+'</span>':'<span>'+esc(name)+'</span>';
    return '<button type="button" class="gateOption" data-gate="'+esc(id)+'" aria-pressed="'+selected+'">'+
      names+'<small>'+esc(detail)+'</small>'+(selected?ic('Check'):'')+'</button>'
  };
  $('gateOptions').innerHTML=entrances.map(g=>Journey.ok(g.id)?option(g.id,Journey.tickets[g.id],Journey.direction[g.id]):option(g.id,g.name,g.auto?'识别待核':'已标记')).join('')+
    '<button type="button" class="gateOption ownGate" data-gate="pick">'+ic('MapPin')+'在图上选起点</button>';
  el.querySelector('[aria-pressed=true],.gateOption')?.focus({preventScroll:true})
}
