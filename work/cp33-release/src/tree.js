'use strict';

// Only presentation state lives here. Entries, counts and route numbers are
// derived afresh from the same booth / work objects as the map on each render.
const renderWishTree=(()=>{
  const folds={wish:new Set(),route:new Set()};
  const searchFolds=new Set();
  let lastQuery='',lastActive='';

  const hallOf=g=>g.hall||Atlas.hallName(g.booth)||'?';
  function placeLabel(g){
    if(!g.pos)return '<span class="tag pending">待定位</span>';
    if(g.pos.level==='识别待核')return '<span class="tag pending">识别待核</span>';
    const area=g.pos.zone ? g.pos.zone+' 区' : g.pos.level;
    return area?'<small class="placeLevel">'+esc(area)+'</small>':''
  }
  function makeEntry(g,works,route,manual){
    const code=esc(g.booth),id=esc(works[0].uid);
    const tags=(g.must?'<span class="tag must">必买</span>':'')+
      (g.urgent?'<span class="tag urgent">限量</span>':'')+laterTag(g);
    const complete=g.items.length-works.filter(w=>!w.done).length;
    const status=g.done?'已逛':complete?'已逛 '+complete+'/'+g.items.length:'未逛';
    const state=route?'':'<span class="treeStatus">'+status+'</span>';
    // On-site pickup sits beside the visit state with its time, and drops off once the booth is done.
    const pickup=g.pickup&&!g.done?'<span class="pickupTag">场取'+(g.pickupTimes?.length?'：'+g.pickupTimes.join('、'):'')+'</span>':'';
    const handle=manual&&!g.done?
      `<button class="grip" data-do="priority" data-v="${id}" aria-label="调整 ${code} 优先级" title="拖动排序或点击填名次，也可用上下方向键">${ic('GripVertical')}</button>`:'';
    const rows=works.map((w,j)=>{
      const title=esc(w.title),uid=esc(w.uid);
      const shot=w.shotLabel===w.title&&typeof w.shotTitle==='string'&&w.shotTitle.startsWith('data:image/jpeg;base64,')
        ?'<img class="shotTitle" alt="'+title+'" src="'+esc(w.shotTitle)+'">':'';
      const check=w.done?ic('Check'):!j&&route&&g.n?'<b>'+g.n+'</b>':'<i class="visitMark" aria-hidden="true"></i>';
      const action=w.done?'unvisit':'visit';
      const label=w.done?'取消已逛':'标为已逛';
      const heading=j?'':`<button class="idrow" data-do="loc" data-v="${code}"><b class="boothCode">${code}</b>${state}${pickup}${placeLabel(g)}${tags}</button>`;
      const who=w.circle||w.original||w.status;
      const info=(who?'<span>'+esc(who)+'</span>':'')+
        (w.heat!=null?'<small>'+ic('Flame')+format(w.heat)+'</small>':S.mode==='hot'?'<small>热度未知</small>':'')+
        (w.price!=null?'<small>¥'+format(w.price)+'</small>':'');
      return `<div class="workLine${w.done?' checkedWork':''}" data-work="${uid}">
        <button class="visit" role="checkbox" data-do="${action}" data-v="${uid}" title="${label}" aria-label="${code} ${title} 已逛" aria-checked="${w.done}">${check}</button>
        <div class="workText">${heading}
          <button class="rowtitle${shot?' hasShot':''}" data-do="detail" data-v="${uid}" title="${title}">${shot||(title===code?'未填作品名':title)}</button>
          ${info?'<div class="meta">'+info+'</div>':''}
        </div>
        <div class="cardact">
          <button class="moreAct" type="button" data-do="rowMore" data-v="${uid}" aria-expanded="false" aria-label="更多 ${code} ${title}" title="编辑或删除">${ic('Ellipsis')}</button>
          <div class="rowMore" hidden>
            <button data-do="edit" data-v="${uid}" aria-label="编辑 ${code}" title="编辑摊位">${ic('Pencil')}编辑</button>
            <button data-do="remove" data-v="${uid}" aria-label="删除 ${code} ${title}" title="从心愿单删除">${ic('Trash2')}删除</button>
          </div>
        </div>
      </div>`
    }).join('');
    const cancel=g.deferred?button('cancelLater','取消推迟','link cancelLater','Undo2',g.booth):'';
    const classes=['entry','treeEntry',route?'plannedStop':'wishStop',g.done?'visited':'',route&&g.n===1?'firstStop':'',active===g.booth?'selected':''].join(' ');
    return `<div class="${classes}" data-id="${id}" data-booth="${code}">${handle}<div class="works">${rows}${cancel}</div></div>`
  }

  function summary(route){
    if($('sum'))$('sum').textContent=route?groups.length-visited.length:groups.length;
    if($('hint')){
      const locate=pending.length?button('todo',pending.length+' 摊待定位','link','MapPin'):'';
      $('hint').innerHTML=locate;
      $('hint').hidden=!locate
    }
    if($('progress'))$('progress').innerHTML='已逛 <b>'+visited.length+'</b> / '+groups.length+' 摊'+
      (S.deferred.length?button('laterList','待回访 '+S.deferred.length,'link laterCount'):'');
    if($('bar'))$('bar').style.width=(groups.length?100*visited.length/groups.length:0)+'%';
    if($('historyBtn'))$('historyBtn').hidden=!S.items.some(a=>a.done)&&!S.deferred.length
  }

  return function renderWishTree(){
    const route=isRouteView(),manual=route&&S.mode==='custom';
    const list=$('list'),query=route?'':$('search').value.trim().toLowerCase();
    summary(route);
    list.classList.toggle('manual',manual);
    list.setAttribute('aria-label',route?'按场馆分组的逛摊顺序':'按场馆分组的心愿单');
    const filter=S.filter||'all';
    const lookup=query||filter!=='all';
    const collapsed=lookup?searchFolds:folds[route?'route':'wish'];
    if(lastQuery!==query+'|'+filter){searchFolds.clear();lastQuery=query+'|'+filter}
    if(!S.items.length){folds.wish.clear();folds.route.clear()}

    // Keep a booth together. The first open work must be the same ID that
    // WishOrder.byBooth(ordered) and priority() use for keyboard/drag moves.
    const open=WishOrder.byBooth(ordered);
    const byCode=new Map(open.map(row=>[row[0].booth,row]));
    const shown=new Set(),halls=new Map();
    function collect(g){
      if(!g||shown.has(g.booth))return;
      shown.add(g.booth);
      if((route||filter==='open'||filter==='pending')&&g.done)return;
      if(filter==='pending'&&g.pos||filter==='later'&&!g.deferred)return;
      const works=byCode.get(g.booth)||[];
      const visible=route?works:works.concat(g.items.filter(a=>a.done));
      if(!visible.length||filter==='must'&&!visible.some(w=>w.must))return;
      if(query&&!visible.some(w=>CPIndex.matches(w,query)))return;
      const key=hallOf(g);
      if(!halls.has(key))halls.set(key,[]);
      halls.get(key).push({g,works:visible});
      if(active===g.booth&&active!==lastActive)collapsed.delete(key)
    }
    if(route)trip.forEach(collect);
    open.forEach(row=>collect(boothIndex.get(row[0].booth)));
    if(!route)visited.forEach(collect);
    lastActive=active;

    const content=[...halls].map(([key,rows],i)=>{
      const k=Atlas.halls.findIndex(h=>h[0]===key);
      const title=k<0?'场馆待确认':Atlas.captions[k];
      const hallCode=k<0?'':Atlas.ids[k],folded=collapsed.has(key);
      const done=rows.filter(({g})=>g.done).length;
      const left=rows.length-done;
      const count=route?('还剩 '+left+' 摊'):(done?'已逛 '+done+' / '+rows.length:rows.length+' 摊');
      return `<section class="wishHall">
        <button class="hallToggle" data-hall="${esc(key)}" aria-expanded="${!folded}" aria-controls="hallRows${i}">
          ${ic('ChevronDown')}<strong>${esc(title)}</strong><small>${esc(hallCode)}</small><span>${count}</span>
        </button>
        <div class="hallRows" role="group" aria-label="${esc(title)}摊位" id="hallRows${i}" ${folded?'hidden':''}>
          ${rows.map(({g,works})=>makeEntry(g,works,route,manual)).join('')}
        </div>
      </section>`
    }).join('');
    const past=route&&groups.length&&groups.length===visited.length;
    const empty=past?'全部逛完了':groups.length?'没有匹配的展品':'心愿单还没有摊位';
    const note=past?'可从已逛记录中恢复。':groups.length?'请调整关键词或筛选条件。':route?'切换到心愿单添加摊位。':'点「导入心愿单」或从展品库选择作品。';
    list.innerHTML=(filter!=='all'?button('all',route?'显示全部待逛':'显示全部摊位','link','ListFilter'):'')+
      (content||`<div class="empty">${ic(past?'CircleCheck':'BookHeart')}<h3>${empty}</h3><p>${note}</p></div>`);
    for(const control of list.querySelectorAll('.hallToggle')){
      control.onclick=()=>{
        const key=control.dataset.hall,fold=control.getAttribute('aria-expanded')==='true';
        if(fold)collapsed.add(key);else collapsed.delete(key);
        control.setAttribute('aria-expanded',String(!fold));
        control.nextElementSibling.hidden=fold
      }
    }
  }
})();
