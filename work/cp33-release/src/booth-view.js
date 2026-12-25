'use strict';
// Derive both the fullscreen index and the on-map controls from current
// groups. This view has no copy of the list and never changes its order.
const BoothView=(()=>{
  function toggle(){
    if(ready&&isRouteView())switchCanvasOnly()
  }
  function apply(){
    const only=!isRouteView()||!!S.boothsOnly;
    $('view').setAttribute('aria-label',only?'心愿单摊位分布，支持缩放和拖动':'摊位分区与路线图，支持缩放和拖动');
    const plan=$('bigPlan');
    plan.hidden=!isRouteView();
    plan.dataset.do=only?'booths':'itinerary';
    plan.innerHTML=ic('Route')+(only?'显示路线':'场内路线');
    $('bigStops').setAttribute('aria-label',only?'按摊位号定位':'按路线定位摊位');
    $('firstMap').hidden=only||!trip.length;
  }
  function links(){
    return groups.filter(g=>g.pos).map(g=>button('loc',
      (g.done?'✓ ':'○ ')+esc(g.booth)+(g.deferred?' · 待回访':''),
      (active===g.booth?'on ':'jump ')+(g.done?'seen':'unseen'),'',g.booth)).join('')+
      (pending.length?button('todo',pending.length+' 摊待定位','pending'):'')
  }
  function strip(){
    const strip=$('bigStops'),previous=strip.scrollLeft;
    $('firstMap').hidden=true;
    strip.innerHTML=links();strip.hidden=!strip.children.length;
    strip.scrollLeft=previous;
    const target=strip.querySelector('.on');
    if(target)strip.scrollLeft+=target.getBoundingClientRect().left-strip.getBoundingClientRect().left-(strip.clientWidth-target.offsetWidth)/2
  }
  function downloadText(copy=false){
    const text=['逛本地图 · 待逛清单',S.event||'CP33','',...ordered.filter(a=>!a.done).map(a=>{
      const g=boothIndex.get(a.booth);
      return [a.booth,g.pos?Journey.hall(g):'待定位',a.title,a.circle,a.must?'必买':'',a.urgent?'限量':'',
        a.quantity?a.quantity+' 件':'',a.price!=null?'总价 ¥'+a.price:'',a.heat!=null?'热度 '+a.heat:''].filter(Boolean).join('　')
    })].join('\n');
    if(copy===true)return text;
    download(new Blob(['\ufeff',text],{type:'text/plain;charset=utf-8'}),'我的待逛清单-无路线.txt');close()
  }
  return {toggle,apply,strip,downloadText}
})();
