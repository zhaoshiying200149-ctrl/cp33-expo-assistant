'use strict';
// All selections stay in this dialog. A profile contains only confirmed edits.
const WishDelete=(()=>{
  function sync(){
    $('deleteWishes').hidden=isRouteView()||!S.items.length;
  }
  function reset(){
    // Keep independent device preferences and the existing base map. Remove all
    // trip state, including old persisted overrides, ordering and custom pins.
    const {iconStyle,ticket,mapId}=S;
    S={...fresh(),iconStyle,ticket,gate:ticket,mapId};
    sortExpanded=false;
    $('search').value='';
    $('list').scrollTop=0;
    indexMap();
  }
  function commit(ids){
    const left=S.items.filter(w=>!ids.has(w.uid));
    const removed=S.items.length-left.length;
    if(!removed)return;
    close();forgetRemoval();dismiss();
    if(!left.length)reset();
    else{
      S.items=left;
      const codes=new Set(left.map(w=>w.booth));
      // normalizeWishState and calc reconcile pins, ranking, history and deferred stops.
      if(S.dayPlan)for(const k of ['overrides','spent']){
        const rows=S.dayPlan[k];
        if(rows)for(const code of Object.keys(rows))if(!codes.has(code))delete rows[code];
      }
    }
    refresh(true,true);
    toast(left.length?'已删除 '+removed+' 件，剩余 '+left.length+' 件':'心愿单和逛展进度已清空');
  }
  function confirm(ids,back){
    const n=ids.size,all=n===S.items.length;
    if(!n)return;
    const removedCodes=new Set(S.items.filter(w=>ids.has(w.uid)).map(w=>w.booth));
    for(const w of S.items)if(!ids.has(w.uid))removedCodes.delete(w.booth);
    const tip=all?'将同步清空路线、地图标记、自定起点、已逛记录和待回访。':
      (removedCodes.size?'将从路线和地图同步移除 '+removedCodes.size+' 个摊位。':'同摊其他展品及标记会保留。');
    modal(all?'清空整个心愿单？':'删除选中的 '+n+' 件展品？',
      '<p>'+(all?'共 '+n+' 件展品。':'')+tip+'不会修改 CPP 收藏。删除后无法撤销。</p>'+
      '<div class="dfoot"><button type="button" class="btn" id="cancelWipe">取消</button><button type="button" class="btn wipeDanger" id="confirmWipe">'+(all?'确认清空':'确认删除')+'</button></div>');
    $('cancelWipe').onclick=back||close;
    $('confirmWipe').onclick=()=>commit(ids);
  }
  function clearAll(){
    if(S.items.length)confirm(new Set(S.items.map(w=>w.uid)));
    else close()
  }
  function open(){
    if(!S.items.length)return;
    const selected=new Set();
    // Follow the visible wishlist order. Include collapsed and filtered-out works too.
    const byId=new Map(S.items.map(w=>[w.uid,w])),data=[];
    $('list').querySelectorAll('.workLine').forEach(el=>{
      const id=el.dataset.work;
      if(byId.has(id)){data.push(byId.get(id));byId.delete(id)}
    });
    for(const w of byId.values())data.push(w);
    let query='',top=0;
    function show(){
      modal('删除展品',
        '<div id="wipePanel"><div class="wipeSearch">'+ic('Search')+'<input type="search" id="wipeQuery" placeholder="搜摊位、作品、社团" aria-label="搜索待删展品"></div>'+
        '<div class="wipeSummary"><label><input id="wipeAll" type="checkbox"><span id="wipeScope">全选</span></label><span aria-live="polite" id="wipeCount"></span></div>'+
        '<div id="wipeList" role="group" aria-label="选择要删除的展品"></div>'+
        '<div class="wipeActions"><button type="button" id="wipeClear" class="link del">一键清空</button>'+
        '<button type="button" id="wipeDelete" class="btn wipeDanger" disabled>删除所选</button></div></div>');
      const list=$('wipeList'),search=$('wipeQuery'),all=$('wipeAll'),apply=$('wipeDelete');
      let rows=[],shown=0;
      function update(){
        all.checked=!!rows.length&&shown===rows.length;
        all.indeterminate=shown>0&&shown<rows.length;
        all.disabled=!rows.length;
        $('wipeCount').textContent='已选 '+selected.size+' / '+data.length+' 件';
        apply.disabled=!selected.size;
        apply.textContent=selected.size?'删除所选（'+selected.size+'）':'删除所选'
      }
      function render(){
        const q=query.trim().toLowerCase();
        rows=q?data.filter(w=>[w.booth,w.title,w.circle,w.original].some(s=>s&&String(s).toLowerCase().includes(q))):data;
        $('wipeScope').textContent=q?'全选搜索结果（'+rows.length+'）':'全选';
        shown=0;
        list.innerHTML=rows.map((w,i)=>{
          const checked=selected.has(w.uid);
          if(checked)shown++;
          const label=esc(w.title===w.booth?w.circle||'未填作品名':w.title);
          const shot=w.shotLabel===w.title&&typeof w.shotTitle==='string'&&w.shotTitle.startsWith('data:image/jpeg;base64,');
          const title=shot?'<img class="shotTitle" alt="'+label+'" src="'+esc(w.shotTitle)+'">':label;
          return '<label class="wipeItem"><input type="checkbox" data-wipe="'+i+'" '+(checked?'checked':'')+'><span><b>'+esc(w.booth)+'</b>'+
            (w.done?'<small>已逛</small>':'')+'<span class="wipeTitle">'+title+'</span></span></label>';
        }).join('')||'<p class="center">没有找到匹配的展品</p>';
        list.scrollTop=0;update()
      }
      search.value=query;render();list.scrollTop=top;
      search.oninput=()=>{query=search.value;render()};
      list.onchange=e=>{
        const w=rows[e.target.dataset.wipe];if(!w)return;
        if(e.target.checked){selected.add(w.uid);shown++}else{selected.delete(w.uid);shown--}
        update()
      };
      all.onchange=()=>{
        const on=all.checked;
        for(const w of rows)if(on)selected.add(w.uid);else selected.delete(w.uid);
        list.querySelectorAll('input').forEach(input=>{input.checked=on});
        shown=on?rows.length:0;update()
      };
      function ask(ids){top=list.scrollTop;confirm(ids,show)}
      apply.onclick=()=>ask(selected);
      $('wipeClear').onclick=()=>ask(new Set(data.map(w=>w.uid)));
    }
    show()
  }
  return {open,clearAll,reset,sync}
})();
