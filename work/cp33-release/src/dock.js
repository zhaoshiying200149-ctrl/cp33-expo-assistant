'use strict';
// The same panel, DOM nodes and handlers are used at both breakpoints.
function expandList(on){window.phoneHome?.snap(on?'list':'split')}

// Use the visible part of the list. A short list may only have space beside the button.
function positionRowMenu(line,box,btn){
  const anchor=btn.getBoundingClientRect(),frame=line.closest('#list').getBoundingClientRect();
  const w=box.offsetWidth,h=box.offsetHeight;
  const top=Math.max(6,frame.top+4),bottom=Math.min(innerHeight-6,frame.bottom-4);
  let x=anchor.right-w,y=anchor.bottom+3;
  if(y+h>bottom){
    y=anchor.top-h-3;
    if(y<top){
      x=anchor.left-w-5;
      y=Math.max(top,Math.min(bottom-h,anchor.top+(anchor.height-h)/2))
    }
  }
  box.style.left=Math.max(6,Math.min(x,innerWidth-w-6))+'px';
  box.style.top=Math.max(6,Math.min(y,innerHeight-h-6))+'px'
}
(()=>{
  function closeRowMenu(restoreFocus=false){
    const box=document.querySelector('#list .rowMore:not([hidden])');
    if(!box)return;
    const btn=box.parentNode.querySelector('.moreAct');
    box.hidden=true;
    btn.setAttribute('aria-expanded','false');
    if(restoreFocus)btn.focus({preventScroll:true})
  }
  const hideMenu=()=>closeRowMenu();
  $('list').addEventListener('scroll',hideMenu,{passive:true});
  document.querySelector('main').addEventListener('scroll',hideMenu,{passive:true});
  window.addEventListener('resize',hideMenu);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeRowMenu(true)});
  document.addEventListener('click',e=>{if(e.target.closest('.rowMore button'))closeRowMenu()},true);
  const grip=document.querySelector('.sheetGrip'),handle=grip.querySelector('.grabList');
  const lower=grip.querySelector('.snapDown'),upper=grip.querySelector('.snapUp');
  const root=document.documentElement,foot=document.querySelector('.tripFoot');
  const landscape=matchMedia('(orientation:landscape) and (max-height:540px) and (max-width:1100px)');
  let panel='split',drag=null,skip=false,prevLayout='',prevEmpty=null;
  function snap(next,refit=true){
    if(!phoneWidth())next='split';
    if(landscape.matches&&next==='split')next='list';
    panel=next;
    const up=next==='list',down=next==='map',wide=landscape.matches;
    root.classList.toggle('tallList',up);
    root.classList.toggle('mapOnly',down);
    root.classList.remove('movingSheet');
    root.style.removeProperty('--dragY');
    lower.textContent=down?'分屏':'全图';
    upper.textContent=up?'分屏':'清单';
    lower.hidden=wide&&down;upper.hidden=wide&&up;
    handle.querySelector('em').textContent=down?'上拉看清单':up?'下拉看地图':'上下拖动';
    handle.setAttribute('aria-expanded',String(up));
    handle.setAttribute('aria-label',down?'上拉或点按查看清单':up?'下拉或点按查看地图':'上下拖动，点按展开清单');
    handle.title='向上看清单，向下看地图';
    if(!ready||bigMap.open)return;
    if(down&&!$('gatePanel').hidden)toggleGate(false);
    if(up&&(active||pick))dismiss();
    if(visibleMap()&&refit){fit();draw()}
  }
  function visibleMap(){return !root.classList.contains('tallList')&&view.clientHeight>0}
  function sync(){
    const mobile=phoneWidth(),wide=landscape.matches;
    const layout=wide?'wide':mobile?'portrait':'desktop';
    const empty=!S.items.length;
    if(prevLayout!==layout){
      prevLayout=layout;
      if(mobile)grip.after(foot);else $('workspace').append(foot);
      snap(wide?(empty?'list':'map'):'split');
    }else if(prevEmpty!==empty&&empty&&panel==='map')snap(wide?'list':'split');
    prevEmpty=empty;
  }
  function reveal(){
    if(!phoneWidth()||bigMap.open)return;
    if(panel==='list')snap(landscape.matches?'map':'split')
  }
  let sheetFrame=0;
  for(const event of ['selectstart','contextmenu','dragstart'])grip.addEventListener(event,e=>e.preventDefault());
  function moveSheet(){
    sheetFrame=0;
    if(drag?.moving)root.style.setProperty('--dragY',drag.target+'px')
  }
  grip.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||!phoneWidth()||drag)return;
    skip=false;
    const rect=grip.getBoundingClientRect();
    drag={id:e.pointerId,y:e.clientY,top:rect.top,max:Math.max(1,innerHeight-rect.height),mode:panel,moving:false};
    e.target.setPointerCapture(e.pointerId)
  };
  grip.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const delta=e.clientY-drag.y;
    if(!drag.moving&&Math.abs(delta)<3)return;
    if(!drag.moving){
      drag.moving=true;hideMenu();
      if(active||pick)dismiss();
      root.classList.add('movingSheet')
    }
    drag.target=Math.min(drag.max,Math.max(0,drag.top+delta));
    if(!sheetFrame)sheetFrame=requestAnimationFrame(moveSheet)
  };
  grip.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const {y,mode,moving}=drag;drag=null;
    if(!moving&&Math.abs(e.clientY-y)<7)return;
    skip=true;
    const delta=e.clientY-y,h=innerHeight;
    let next=mode;
    if(Math.abs(delta)>13){
      if(landscape.matches||mode==='split'||Math.abs(delta)>h*.38||e.clientY<h*.19||e.clientY>h*.79)next=delta<0?'list':'map';
      else next='split'
    }
    snap(next)
  };
  grip.onpointercancel=grip.onlostpointercapture=e=>{
    if(drag&&drag.id===e.pointerId){const d=drag;drag=null;snap(d.mode)}
  };
  grip.onclick=e=>{
    const target=e.target.closest('button');
    if(!target)return;
    if(skip&&e.detail){skip=false;return}
    if(target===lower)snap(panel==='map'?'split':'map');
    else if(target===upper)snap(panel==='list'?'split':'list');
    else snap(panel==='split'?'list':landscape.matches?(panel==='map'?'list':'map'):'split')
  };
  grip.onkeydown=e=>{
    const next={ArrowDown:'map',ArrowUp:'list',Home:'list',End:'map'}[e.key];
    if(next){e.preventDefault();snap(next);handle.focus({preventScroll:true})}
  };
  function onResize(){
    if(drag)return;
    if(document.activeElement===$('search')||$('dlg').open)return;
    if(ready)sync()
  }
  window.addEventListener('resize',onResize);
  window.addEventListener('orientationchange',()=>requestAnimationFrame(onResize));
  $('dlg').addEventListener('close',onResize);
  $('search').addEventListener('blur',()=>requestAnimationFrame(onResize));
  window.phoneHome={
    widePreview:()=>phoneWidth()&&!M, sync,snap,
    show:which=>{if(which==='list'&&panel==='map')snap('list')},
    expose:()=>{if(phoneWidth()&&!bigMap.open)snap('map')},
    focusStop:reveal
  };
  if(ready)sync();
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

