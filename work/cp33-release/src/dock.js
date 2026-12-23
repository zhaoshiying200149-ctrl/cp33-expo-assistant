'use strict';
// The same panel, DOM nodes and handlers are used at both breakpoints.
function expandList(on){
  const expanded=on&&phoneWidth(),grab=document.querySelector('.grabList');
  document.documentElement.classList.toggle('tallList',expanded);
  grab.setAttribute('aria-expanded',expanded);
  grab.setAttribute('aria-label',expanded?'收起面板':'展开列表')
}
(()=>{
  const handle=document.querySelector('.grabList');
  let down=null,ignoreClick=false;
  handle.onpointerdown=e=>{down=e.clientY;ignoreClick=false;handle.setPointerCapture(e.pointerId)};
  handle.onpointerup=e=>{
    if(down!==null&&Math.abs(e.clientY-down)>14){
      expandList(e.clientY<down);ignoreClick=true
    }
    down=null
  };
  handle.onclick=()=>{if(!ignoreClick)expandList(!document.documentElement.classList.contains('tallList'));ignoreClick=false};
  window.phoneHome={
    widePreview:()=>phoneWidth()&&!M,
    show:which=>{if(which==='home')expandList(false)},
    expose:()=>expandList(false),
    focusStop:g=>{if(phoneWidth()&&!bigMap.open){expandList(false);openBigMap(g.x,g.y)}}
  };
  actions.manageList=manageWish;
  on('planNow',startPlanning);
  on('asRoute',()=>changeView('route'));
  on('asWish',()=>changeView('wish'));
  on('sortTrigger',()=>{sortExpanded=!sortExpanded;$('sortTrigger').setAttribute('aria-expanded',sortExpanded);$('sortTools').hidden=!sortExpanded});
  on('chooseGate',()=>toggleGate($('gatePanel').hidden));
  on('gateClose',()=>toggleGate(false));
  $('gateOptions').addEventListener('click',e=>{
    const btn=e.target.closest('[data-gate]');if(!btn)return;
    toggleGate(false);setGate(btn.dataset.gate);$('chooseGate').focus({preventScroll:true})
  });
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.gateAnchor')&&!$('gatePanel').hidden)toggleGate(false)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('gatePanel').hidden){toggleGate(false);$('chooseGate').focus({preventScroll:true})}});
  document.addEventListener('change',e=>{
    if(!e.target.matches('.followCheck'))return;
    for(const control of document.querySelectorAll('.followCheck'))control.checked=e.target.checked;
    S.followAI=e.target.checked;
    save()
  });
  $('search').addEventListener('input',()=>{$('list').scrollTop=0});
  $('search').addEventListener('focus',()=>{if(phoneWidth()&&window.innerHeight<680)expandList(true)});
  $('dlg').addEventListener('click',e=>{if(e.target===$('dlg')&&!$('reading'))actions.close()});
})();

