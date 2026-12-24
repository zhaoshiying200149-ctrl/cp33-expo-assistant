'use strict';
// The review is a draft. The only state-changing action is 确认导入.
const WishShots=(()=>{
  function picker(more=false){
    const label=more?'继续选图':'选择心愿单截图';
    return '<label class="shotPick">'+ic('Image')+label+
      '<input id="shotFiles" type="file" multiple accept="image/png,image/jpeg,image/webp" aria-label="'+label+'"></label>';
  }
  const entry=()=>'<section class="shotEntry"><strong>从 CPP 截图导入</strong><p>多选浅色「想看」截图，保留完整标题和 COMICUP 33 摊位行。重叠的制品自动去重。</p>'+
    picker()+'<small>本机识别摊号，可选识别作品名。请对照原图核对。</small></section>';
  const canonical=value=>CPPReader.booth(value);
  const boothKey=value=>key(canonical(value)||value);
  const samePrint=(a,b)=>!!((a.shotTitle&&a.shotTitle===b.shotTitle)||
    (a.shotKey&&b.shotKey&&sameWishFingerprint(a.shotKey,b.shotKey)));
  const pageSize=10;
  const pause=()=>new Promise(resolve=>setTimeout(resolve,12));
  function pack(hit){
    const title=hit.titleCanvas;
    try{
      return {booth:hit.booth,shotSource:hit.booth,uncertain:hit.uncertain,shotKey:hit.fingerprint,glyphs:hit.glyphs,
        shotTitle:title?title.toDataURL('image/jpeg',.70):'',
        view:hit.preview.toDataURL('image/jpeg',.85),name:'',checked:true};
    }finally{
      if(title)title.width=title.height=0;
      hit.preview.width=hit.preview.height=0;
    }
  }
  function addDraft(draft,hit,previous){
    const row=pack(hit),k=boothKey(row.booth);
    // A manual correction applies to this specific title, never the whole booth.
    const corrected=previous.find(a=>a.shotSource&&boothKey(a.shotSource)===k&&
      boothKey(a.booth)!==k&&samePrint(a,row));
    if(corrected){row.booth=corrected.booth;row.corrected=true}
    const duplicate=draft.rows.find(a=>(boothKey(a.shotSource)===k||boothKey(a.booth)===boothKey(row.booth))&&
      (samePrint(a,row)||(!row.shotTitle&&!a.shotTitle&&a.view===row.view)));
    if(duplicate){draft.repeated++;return}
    draft.rows.push(row);
  }
  function markPartial(draft,previous){
    const complete=new Set();
    for(const a of previous)if(a.shotTitle||a.title!==a.booth)complete.add(boothKey(a.booth));
    for(const a of draft.rows)if(a.shotTitle||a.name.trim())complete.add(boothKey(a.booth));
    for(const a of draft.rows){
      if(!a.touched&&!a.shotTitle&&complete.has(boothKey(a.booth)))a.checked=false;
    }
  }
  // Work with copies, preserving names, uid and visit state on a later import.
  function resolveRows(previous,rows){
    const items=previous.slice(),byBooth=new Map(),seen=new Set(),removed=new Set();
    let duplicates=0,invalid=0,updated=0,added=0;
    function remember(a,i){
      const k=boothKey(a.booth);
      if(!byBooth.has(k))byBooth.set(k,[]);
      byBooth.get(k).push(i);
    }
    items.forEach(remember);
    for(const row of rows){
      if(!row.checked)continue;
      const booth=canonical(row.booth);
      if(!booth){invalid++;continue}
      const k=key(booth),indices=(byBooth.get(k)||[]).filter(i=>!removed.has(i)),name=row.name.trim();
      seen.add(k);
      // Never merge different title images on the strength of a guessed name.
      const titled=name&&importKey({booth,title:name});
      let match=indices.find(i=>samePrint(items[i],row));
      const named=titled?indices.filter(i=>(!row.guess||!items[i].shotTitle)&&importKey(items[i])===titled):[];
      if(match==null&&named.length===1)match=named[0];
      if(match==null&&!name&&!row.shotKey&&!row.shotTitle){
        match=indices.find(i=>items[i].title===items[i].booth);
      }
      if(match!=null){
        const old=items[match];
        const next={...old};
        if(!old.shotKey&&row.shotKey)next.shotKey=row.shotKey;
        if(!old.shotSource&&row.shotTitle)next.shotSource=row.shotSource;
        if(!old.shotTitle&&row.shotTitle)next.shotTitle=row.shotTitle;
        if(name&&(old.title===old.shotLabel||old.title===old.booth)){
          // A name can link a prior thumbnail to a unique pasted entry.
          if(named.length===1&&named[0]!==match){
            const id=named[0],known=items[id];
            items[id]={...next,...known,done:!!(known.done||old.done),must:!!(known.must||old.must),
              urgent:!!(known.urgent||old.urgent),price:known.price??old.price,heat:known.heat??old.heat};
            delete items[id].shotLabel;
            removed.add(match);updated++;duplicates++;continue
          }
          next.title=name;delete next.shotLabel;
          if(row.guess)next.shotLabel=name;
          updated++;
        }
        items[match]=next;duplicates++;continue
      }
      const obj={booth,title:name||booth,shotKey:row.shotKey,shotTitle:row.shotTitle,shotSource:row.shotSource};
      if(name&&row.guess)obj.shotLabel=name;
      if(!name&&row.shotTitle){
        let no=indices.length;
        do{obj.title=booth+' · 截图展品 '+(++no)}while(indices.some(i=>items[i].title===obj.title));
        obj.shotLabel=obj.title;
      }
      remember(obj,items.length);items.push(obj);added++;
    }
    return {items:items.filter((_,i)=>!removed.has(i)),invalid,added,duplicates,updated,count:seen.size};
  }
  function bind(){
    const input=$('shotFiles');
    input.onchange=()=>{
      const files=Array.from(input.files||[]);
      input.value='';
      if(files.length)review({rows:[],repeated:0,pics:0,draft:$('raw').value},files);
    };
  }
  function review(draft,files){
    modal('核对心愿单截图','<section id="shotReview">'+
      '<div class="shotTop"><div id="shotSummary" aria-live="polite"></div>'+picker(true)+'</div>'+
      '<button type="button" class="btn wide" id="shotSuggest" hidden>识别作品名（试用）</button>'+
      '<p id="shotProgress" role="status"></p><p id="shotWarning" role="alert"></p>'+
      '<p id="shotHelp">留意 I 和 1、Q 和 O。作品名可留空，识别或填写后可搜索。只截到一半的制品请补截。</p>'+
      '<div id="shotList"></div><div id="shotPager"></div>'+
      '<div class="shotBottom"><div id="shotCounts" role="status"></div><div class="dfoot">'+
      '<button id="shotBack" type="button" class="btn">返回</button><button class="btn primary" id="shotConfirm" type="button">确认导入</button></div></div></section>');
    const root=$('shotReview'),dlg=$('dlg'),list=$('shotList'),pickerInput=$('shotFiles');
    const progress=$('shotProgress'),warning=$('shotWarning'),confirm=$('shotConfirm'),pager=$('shotPager');
    const previous=S.demo?[]:S.items;
    const active=()=>root.isConnected&&dlg.open;
    const suggest=$('shotSuggest');
    let page=0,busy=false,templates=null;
    function dispose(event){
      if(event&&active())return;
      templates=null;draft.rows.length=0;
      root.remove();dlg.removeEventListener('close',dispose);
    }
    dlg.addEventListener('close',dispose);
    $('shotBack').onclick=()=>{dispose();paste(draft.draft)};
    function counts(){
      const plan=resolveRows(previous,draft.rows);
      const selected=draft.rows.filter(a=>a.checked).length;
      const repeat=draft.repeated+plan.duplicates;
      $('shotSummary').textContent=draft.pics+' 张图 · '+draft.rows.length+' 件待核对';
      $('shotCounts').textContent='已选 '+selected+' 件 · 新增 '+plan.added+' 件'+(repeat?' · 已去重 '+repeat+' 件':'')+
        (plan.updated?' · 补名 '+plan.updated+' 件':'')+(plan.invalid?' · '+plan.invalid+' 个摊号需修改':'');
      confirm.disabled=busy||!selected;
      pickerInput.disabled=busy;
      suggest.disabled=busy;
      suggest.hidden=!draft.rows.some(r=>r.checked&&r.glyphs&&!r.tried&&!r.name.trim());
      return plan;
    }
    function render(){
      const n=draft.rows.length,from=page*pageSize;
      list.innerHTML=draft.rows.slice(from,from+pageSize).map((r,j)=>{
        const i=from+j,id='第 '+(i+1)+' 件';
        const note=!canonical(r.booth)?'请补全摊号':!r.shotTitle?'标题未截全':r.guess?'请核对摊号和作品名':r.corrected?'沿用已校正摊号':r.uncertain?'请核对摊号':'';
        return '<article class="shotRow'+(r.checked?'':' shotOff')+'" data-index="'+i+'">'+
          '<div class="shotLine"><label><input type="checkbox" '+(r.checked?'checked':'')+'>'+id+'</label>'+
          '<span class="shotFlag">'+note+'</span></div>'+
          '<img class="shotView" alt="原图中的作品和摊号" src="'+r.view+'">'+
          '<div class="shotFields"><label>摊位号<input type="text" class="shotBooth" autocomplete="off" autocapitalize="characters" maxlength="24" aria-label="'+id+'摊位号" value="'+esc(r.booth)+'"></label>'+
          '<label>作品名 · 选填<input type="text" class="shotName" maxlength="180" autocomplete="off" placeholder="'+(r.shotTitle?'保留标题小图':'可手动补上名称')+'" aria-label="'+id+'作品名" value="'+esc(r.name)+'"></label></div></article>';
      }).join('');
      pager.innerHTML=n<=pageSize?'':'<button type="button" class="link" id="shotPrev" '+(page?'':'disabled')+'>上一页</button><span>'+(page+1)+' / '+Math.ceil(n/pageSize)+'</span><button type="button" class="link" id="shotNext" '+(from+pageSize<n?'':'disabled')+'>下一页</button>';
      if(n>pageSize){
        $('shotPrev').onclick=()=>{page--;render()};
        $('shotNext').onclick=()=>{page++;render()};
      }
      $('shotHelp').hidden=!n;counts();dlg.scrollTop=0;
    }
    function change(e){
      const node=e.target.closest('.shotRow');if(!node)return;
      const r=draft.rows[Number(node.dataset.index)];
      r.touched=true;
      if(e.target.type==='checkbox'){
        r.checked=e.target.checked;node.classList.toggle('shotOff',!r.checked);
      }else if(e.target.classList.contains('shotName')){r.name=e.target.value;r.guess=false}
      else{
        r.booth=e.target.value;
        node.querySelector('.shotFlag').textContent=canonical(r.booth)?'已修改，请核对':'请补全摊号';
      }
      counts();
    }
    list.oninput=change;list.onchange=change;
    suggest.onclick=async()=>{
      if(busy||!active())return;
      const pending=draft.rows.filter(r=>r.checked&&r.glyphs&&!r.tried&&!r.name.trim());
      if(!pending.length)return;
      busy=true;counts();warning.textContent='';
      try{
        if(!templates)templates=await WishNames.prepare(active,n=>{
          progress.textContent='正在本机准备常用字形… '+n+'%';
        });
        if(!active())return;
        let filled=0;
        for(let i=0;i<pending.length;i++){
          progress.textContent='正在识别作品名 '+(i+1)+' / '+pending.length+'…';
          await pause();if(!active())return;
          const r=pending[i];
          if(!r.checked||r.name.trim())continue;
          const title=WishNames.read(r.glyphs,templates);
          r.tried=true;
          if(title&&!title.includes('□')){r.name=title;r.guess=true;filled++}
        }
        warning.textContent='已试填 '+filled+' 件。相似字和标点可能有误，请逐项核对。未读出的标题仍保留小图。';
        page=Math.floor(draft.rows.indexOf(pending[0])/pageSize);
      }catch{
        warning.textContent='当前设备无法识别作品名，可保留标题小图或手动填写。';
      }finally{
        busy=false;
        if(active()){progress.textContent='';render()}
      }
    };
    async function load(batch){
      if(!active()||busy||!batch.length)return;
      if(batch.length>24){warning.textContent='一次最多选择 24 张，可分批继续选图。';return}
      const errors=[],start=draft.rows.length;
      busy=true;warning.textContent='';counts();
      try{
        for(let i=0;i<batch.length;i++){
          if(!active())return;
          progress.textContent='正在本机识别第 '+(i+1)+' / '+batch.length+' 张…';
          await pause();if(!active())return;
          try{
            const found=await readWishScreenshot(batch[i]);
            if(!active())return;
            if(!found.length){errors.push('第 '+(i+1)+' 张未找到 CP33 摊位行');continue}
            for(const hit of found)addDraft(draft,hit,previous);
            draft.pics++;
          }catch(e){errors.push('第 '+(i+1)+' 张'+(/^[\u4e00-\u9fa5]/.test(e.message)?' · '+e.message:'无法读取'))}
        }
      }finally{
        busy=false;
        if(active()){
          markPartial(draft,previous);
          progress.textContent='';
          warning.textContent=errors.length?'已跳过 '+errors.length+' 张。'+errors.slice(0,3).join('。')+' 请用 CPP 浅色列表原图重试。':'';
          if(start<draft.rows.length)page=Math.floor(start/pageSize);
          render();
        }
      }
    }
    pickerInput.onchange=()=>{const more=Array.from(pickerInput.files||[]);pickerInput.value='';load(more)};
    confirm.onclick=()=>{
      if(!active()||busy)return;
      const plan=counts();
      if(plan.invalid){
        const i=draft.rows.findIndex(r=>r.checked&&!canonical(r.booth));
        page=Math.floor(i/pageSize);render();
        warning.textContent='请补全标出的摊位号，或取消勾选该项。';
        list.querySelector('[data-index="'+i+'"] .shotBooth').focus();return;
      }
      if(!plan.count)return;
      if(plan.items.length>2000){warning.textContent='合并后超过 2,000 件，请减少选中项。';dlg.scrollTop=0;return}
      const items=plan.items.map(a=>a.uid?a:mk(a));
      // Storage commits retain the previous slot until the new slot is ready.
      if(items.reduce((n,r)=>n+(r.shotTitle||'').length,0)>3000000){
        warning.textContent='标题图片较多，本机空间可能不足。请取消部分勾选或改用文字导入。';dlg.scrollTop=0;return
      }
      dispose();commitWishImport(items,previous.length,'COMICUP 33',plan.count);
    };
    render();load(files);
  }
  return {entry,bind};
})();
