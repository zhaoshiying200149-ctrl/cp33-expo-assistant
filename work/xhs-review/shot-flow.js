'use strict';
// Keep a small title thumbnail after confirmation, never the review strips.
// The last column often overflows the printed grid. Show it on its own line
// so the source text remains legible on a narrow screen.
function makeFieldShots(c,result){
  const table=result.kind==='table';
  function image(rects,maxW){
    const lines=rects.filter(r=>r&&r[2]>0&&r[3]>0);
    if(!lines.length)return '';
    const width=Math.max(...lines.map(r=>r[2]));
    const scale=Math.min(1,maxW/width),gap=4;
    const height=lines.reduce((h,r)=>h+Math.max(1,Math.round(r[3]*scale))+gap,-gap);
    const tile=CPPShot.canvas(Math.round(width*scale),height);
    try{
      const g=tile.getContext('2d');
      g.fillStyle='#fff';g.fillRect(0,0,tile.width,tile.height);
      let dy=0;
      for(const [x,y,w,h] of lines){
        const dh=Math.max(1,Math.round(h*scale));
        g.drawImage(c,x,y,w,h,0,dy,Math.round(w*scale),dh);dy+=dh+gap;
      }
      return tile.toDataURL('image/jpeg',.91);
    }finally{tile.width=tile.height=0}
  }
  // Multiple works at a single booth may have the same clipped title.
  // Keep a repeatable signature of the printed row, independent of edits
  // to the form. This also handles a second selection of a renamed file.
  const occurrences=new Map();
  function signature([x,y,w,h]){
    const pixels=c.getContext('2d').getImageData(x,y,w,h).data;
    let a=2166136261,b=5381;
    for(let j=1;j<pixels.length;j+=4){
      a=Math.imul(a^pixels[j],16777619);b=Math.imul(33,b)+pixels[j]|0;
    }
    const id=result.kind+':'+(a>>>0).toString(36)+'-'+(b>>>0).toString(36);
    const n=occurrences.get(id)||0;
    occurrences.set(id,n+1);
    return id+':'+n;
  }
  return result.rows.map(r=>{
    const {rowRect:row,titleRect:title,heatRect:heat,nameRect:who}=r;
    let strips=[row,heat];
    if(table&&who){
      const [x,y,w,h]=row;
      const end=heat?heat[0]+heat[2]+2:who[0];
      strips=[[x,y,Math.min(w,end-x),h],[Math.max(x,who[0]-4),y,who[2]+4,h]];
    }
    const booth=r.booth||'';
    return {fields:result.kind,booth,shotSource:booth,circle:r.circle||'',fragment:r.fragment,heat:r.heat==null?'':String(r.heat),eventUncertain:r.eventUncertain,
      uncertain:r.uncertain,truncated:r.truncated,nameUncertain:r.nameUncertain,heatUncertain:r.heatUncertain,
      shotKey:signature(table?row:title||row),shotTitle:image([title],480),view:image(strips,640),name:'',checked:true};
  });
}
// The review is a draft. The only state-changing action is 确认导入.
const WishShots=(()=>{
  function picker(more=false){
    const label=more?'继续选图':'选择心愿单截图';
    return '<label class="shotPick">'+ic('Image')+label+
      '<input id="shotFiles" type="file" multiple accept="image/png,image/jpeg,image/webp" aria-label="'+label+'"></label>';
  }
  const entry=()=>'<section class="shotEntry"><strong>从 CPP 截图导入</strong><p>展品详情请切到「参展信息」，心愿单表格请保留表头。也支持浅色「想看」列表。</p>'+
    picker()+'<small>本机识别摊位号、热度和摊位名，可核对后导入。</small></section>';
  const canonical=value=>CPPReader.booth(value);
  const boothKey=value=>key(canonical(value)||value);
  function samePrint(a,b){
    if(/^(table|detail):/.test(a.shotKey)||/^(table|detail):/.test(b.shotKey))return a.shotKey===b.shotKey;
    return !!((a.shotTitle&&a.shotTitle===b.shotTitle)||
      (a.shotKey&&b.shotKey&&sameWishFingerprint(a.shotKey,b.shotKey)));
  }
  function heatValue(row){
    const n=CPPReader.amount(row.heat,true);
    return n!==null&&n<=1000000000?n:null;
  }
  const invalidHeat=r=>r.fields&&r.heat.trim()&&heatValue(r)===null;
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
    const row=hit.fields?hit:pack(hit),k=boothKey(row.booth);
    // A manual correction applies to this specific title, never the whole booth.
    const corrected=previous.find(a=>a.shotSource!=null&&boothKey(a.shotSource)===k&&samePrint(a,row));
    if(corrected&&boothKey(corrected.booth)!==k){row.booth=corrected.booth;row.corrected=true}
    if(corrected&&row.fields){
      if(corrected.title!==corrected.booth&&corrected.title!==corrected.shotLabel)row.name=corrected.title;
      row.circle=corrected.circle||row.circle;
      if(corrected.heat!=null)row.heat=String(corrected.heat);
    }
    const duplicate=draft.rows.find(a=>(boothKey(a.shotSource)===k||boothKey(a.booth)===boothKey(row.booth))&&
      (samePrint(a,row)||(!row.fields&&!a.fields&&!row.shotTitle&&!a.shotTitle&&a.view===row.view)));
    if(duplicate){draft.repeated++;return}
    draft.rows.push(row);
  }
  function markPartial(draft,previous){
    const complete=new Set();
    for(const a of previous)if(a.shotTitle||a.title!==a.booth)complete.add(boothKey(a.booth));
    for(const a of draft.rows)if(a.shotTitle||a.name.trim())complete.add(boothKey(a.booth));
    for(const a of draft.rows){
      if(!a.touched&&!a.fields&&!a.shotTitle&&complete.has(boothKey(a.booth)))a.checked=false;
    }
  }
  // Work with copies, preserving names, uid and visit state on a later import.
  function resolveRows(previous,rows){
    const items=previous.slice(),byBooth=new Map(),seen=new Set(),removed=new Set();
    let duplicates=0,invalid=0,badHeat=0,updated=0,added=0;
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
      if(invalidHeat(row)){badHeat++;continue}
      const k=key(booth),indices=(byBooth.get(k)||[]).filter(i=>!removed.has(i)),name=row.name.trim();
      const circle=row.fields?row.circle.trim():'',heat=row.fields?heatValue(row):null;
      seen.add(k);
      // Never merge different title images on the strength of a guessed name.
      const titled=name&&importKey({booth,title:name});
      let match=indices.find(i=>samePrint(items[i],row));
      const named=titled?indices.filter(i=>(!row.guess||!items[i].shotTitle)&&
        (!row.fields||!items[i].shotKey&&(!circle||!items[i].circle||items[i].circle===circle))&&importKey(items[i])===titled):[];
      if(match==null&&named.length===1)match=named[0];
      if(match==null&&!name&&!row.shotKey&&!row.shotTitle){
        match=indices.find(i=>items[i].title===items[i].booth);
      }
      if(match!=null){
        const old=items[match];
        const next={...old};
        if(!old.shotKey&&row.shotKey)next.shotKey=row.shotKey;
        if(old.shotSource==null&&(row.shotTitle||row.fields))next.shotSource=row.shotSource;
        if(!old.shotTitle&&row.shotTitle)next.shotTitle=row.shotTitle;
        if(row.fields){
          if(row.circleEdited||!old.circle&&circle)next.circle=circle;
          if(row.heatEdited||old.heat==null&&heat!=null)next.heat=heat;
        }
        if(name&&(old.title===old.shotLabel||old.title===old.booth||row.nameEdited)){
          // A name can link a prior thumbnail to a unique pasted entry.
          if(named.length===1&&named[0]!==match){
            const id=named[0],known=items[id];
            items[id]={...next,...known,done:!!(known.done||old.done),must:!!(known.must||old.must),
              urgent:!!(known.urgent||old.urgent),price:known.price??old.price,
              heat:row.heatEdited?heat:known.heat??next.heat,circle:row.circleEdited?circle:known.circle||next.circle||''};
            delete items[id].shotLabel;
            removed.add(match);updated++;duplicates++;continue
          }
          next.title=name;delete next.shotLabel;
          if(row.guess)next.shotLabel=name;
        }
        if(next.title!==old.title||next.circle!==old.circle||next.heat!==old.heat)updated++;
        items[match]=next;duplicates++;continue
      }
      const obj={booth,title:name||booth,shotKey:row.shotKey,shotTitle:row.shotTitle,shotSource:row.shotSource};
      if(row.fields){obj.circle=circle;obj.heat=heat}
      if(name&&row.guess)obj.shotLabel=name;
      if(!name&&(row.shotTitle||row.fields)){
        let no=indices.length;
        do{obj.title=booth+' · 截图展品 '+(++no)}while(indices.some(i=>items[i].title===obj.title));
        obj.shotLabel=obj.title;
      }
      remember(obj,items.length);items.push(obj);added++;
    }
    return {items:items.filter((_,i)=>!removed.has(i)),invalid,badHeat,added,duplicates,updated,count:seen.size};
  }
  function bind(){
    const input=$('shotFiles');
    input.onchange=()=>{
      const files=Array.from(input.files||[]);
      input.value='';
      if(files.length)review({rows:[],repeated:0,pics:0,draft:$('raw').value},files);
    };
  }
  function rowNote(r){
    if(!canonical(r.booth))return '请补全摊号';
    if(invalidHeat(r))return '热度请填非负整数';
    if(!r.fields)return !r.shotTitle?'标题未截全':r.guess?'请核对摊号和作品名':r.corrected?'沿用已校正摊号':r.uncertain?'请核对摊号':'';
    if(r.truncated&&!r.boothEdited)return '摊号被截断，已取首个，请核对';
    if(r.fragment&&!r.circle.trim())return '名称不清，请补填';
    const check=[];
    if(r.eventUncertain)check.push('场次');
    if(r.uncertain&&!r.corrected&&!r.boothEdited)check.push('摊号');
    if((r.heatUncertain||!r.heat.trim())&&!r.heatEdited)check.push('热度');
    if((r.nameUncertain||!r.circle.trim())&&!r.circleEdited)check.push('名称');
    return check.length?'请核对'+check.join('、'):r.corrected?'沿用已校正摊号':'';
  }
  function fieldInputs(r,id){
    const code='<label>摊位号<input type="text" class="shotBooth" autocomplete="off" autocapitalize="characters" maxlength="24" aria-label="'+id+'摊位号" value="'+esc(r.booth)+'"></label>';
    const title='<label>作品名 · 选填<input type="text" class="shotName" maxlength="180" autocomplete="off" placeholder="'+(r.shotTitle?'保留标题小图':'可手动补上名称')+'" aria-label="'+id+'作品名" value="'+esc(r.name)+'"></label>';
    if(!r.fields)return '<div class="shotFields">'+code+title+'</div>';
    const label=r.fields==='table'?'社团名称':'摊位名';
    const hint=r.fragment?'疑似「'+r.fragment+'」，请补填':'对照上方截图补填';
    return '<div class="shotFields shotGrid">'+code+
      '<label>热度<input class="shotHeat" type="text" inputmode="numeric" maxlength="16" autocomplete="off" placeholder="未知留空" aria-label="'+id+'热度" value="'+esc(r.heat)+'"></label>'+
      '<label class="shotWide">'+label+'<input type="text" class="shotCircle" maxlength="150" autocomplete="off" placeholder="'+esc(hint)+'" aria-label="'+id+label+'" value="'+esc(r.circle)+'"></label>'+
      '<details class="shotWide shotExtra" '+(r.name?'open':'')+'><summary>补充作品名</summary>'+
      (r.shotTitle?'<img class="shotSnippet" alt="截图中的作品名" src="'+r.shotTitle+'">':'')+title+'</details></div>';
  }
  function review(draft,files){
    modal('核对心愿单截图','<section id="shotReview">'+
      '<div class="shotTop"><div id="shotSummary" aria-live="polite"></div>'+picker(true)+'</div>'+
      '<button type="button" class="btn wide" id="shotSuggest" hidden>识别作品名（试用）</button>'+
      '<p id="shotProgress" role="status"></p><p id="shotWarning" role="alert"></p>'+
      '<p id="shotHelp"></p><div class="shotJump"><select id="shotPage" hidden aria-label="选择核对范围"></select>'+
      '<button id="shotCut" hidden type="button"></button></div>'+
      '<div id="shotList"></div><div id="shotPager"></div>'+
      '<div class="shotBottom"><div id="shotCounts" role="status"></div><div class="dfoot">'+
      '<button id="shotBack" type="button" class="btn">返回</button><button class="btn primary" id="shotConfirm" type="button">确认导入</button></div></div></section>');
    const root=$('shotReview'),dlg=$('dlg'),list=$('shotList'),pickerInput=$('shotFiles');
    const progress=$('shotProgress'),warning=$('shotWarning'),confirm=$('shotConfirm'),pager=$('shotPager');
    const previous=S.demo?[]:S.items;
    const active=()=>root.isConnected&&dlg.open;
    const suggest=$('shotSuggest');
    const jump=$('shotPage'),cut=$('shotCut');
    let page=0,busy=false,templates=null;
    jump.onchange=()=>{page=Number(jump.value);render()};
    function dispose(event){
      if(event&&active())return;
      templates=null;WishLabels.release(active);draft.rows.length=0;
      root.remove();dlg.removeEventListener('close',dispose);
    }
    dlg.addEventListener('close',dispose);
    $('shotBack').onclick=()=>{dispose();paste(draft.draft)};
    function counts(){
      const plan=resolveRows(previous,draft.rows);
      const selected=draft.rows.filter(a=>a.checked).length;
      const repeat=draft.repeated+plan.duplicates;
      const at=draft.rows.findIndex(r=>r.checked&&r.truncated&&!r.boothEdited);
      cut.hidden=at<0;
      if(at>=0){
        cut.textContent='第 '+(at+1)+' 件摊号截断 ›';
        cut.onclick=()=>{
          page=Math.floor(at/pageSize);render();
          list.querySelector('[data-index="'+at+'"]').scrollIntoView({block:'center'});
        }
      }
      $('shotSummary').textContent=draft.pics+' 张图 · '+draft.rows.length+' 件待核对';
      $('shotCounts').textContent='已选 '+selected+' 件 · 新增 '+plan.added+' 件'+(repeat?' · 已去重 '+repeat+' 件':'')+
        (plan.updated?' · 更新 '+plan.updated+' 件':'')+(plan.invalid?' · '+plan.invalid+' 个摊号需修改':'')+
        (plan.badHeat?' · '+plan.badHeat+' 个热度需修改':'');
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
        const note=rowNote(r);
        return '<article class="shotRow'+(r.checked?'':' shotOff')+'" data-index="'+i+'">'+
          '<div class="shotLine"><label><input type="checkbox" '+(r.checked?'checked':'')+'>'+id+'</label>'+
          '<span class="shotFlag">'+note+'</span></div>'+
          '<img class="shotView'+(r.fields?' shotStrip':'')+'" alt="'+(r.fields?'截图中的摊位、热度和名称':'原图中的作品和摊号')+'" src="'+r.view+'">'+
          fieldInputs(r,id)+'</article>';
      }).join('');
      jump.hidden=n<=pageSize;
      if(!jump.hidden){
        jump.innerHTML=Array.from({length:Math.ceil(n/pageSize)},(_,i)=>
          '<option value="'+i+'">第 '+(i*pageSize+1)+'–'+Math.min(n,(i+1)*pageSize)+' 件</option>').join('');
        jump.value=String(page);
      }
      pager.innerHTML=n<=pageSize?'':'<button type="button" class="link" id="shotPrev" '+(page?'':'disabled')+'>上一页</button><span>'+(page+1)+' / '+Math.ceil(n/pageSize)+'</span><button type="button" class="link" id="shotNext" '+(from+pageSize<n?'':'disabled')+'>下一页</button>';
      if(n>pageSize){
        $('shotPrev').onclick=()=>{page--;render()};
        $('shotNext').onclick=()=>{page++;render()};
      }
      const table=draft.rows.some(r=>r.fields==='table');
      $('shotHelp').textContent=draft.rows.some(r=>r.fields)?
        (table?'请核对截图和社团名称。重叠或截断的文字可手动修改，热度和名称可留空。':'请核对相似字和数字，热度和名称可留空。'):
        '留意 I 和 1、Q 和 O。作品名可留空，识别或填写后可搜索。只截到一半的制品请补截。';
      $('shotHelp').hidden=!n;counts();dlg.scrollTop=0;
    }
    function change(e){
      const node=e.target.closest('.shotRow');if(!node)return;
      const r=draft.rows[Number(node.dataset.index)];
      r.touched=true;
      if(e.target.type==='checkbox'){
        r.checked=e.target.checked;node.classList.toggle('shotOff',!r.checked);
      }else if(e.target.classList.contains('shotName')){r.name=e.target.value;r.guess=false;r.nameEdited=!!r.fields}
      else if(e.target.classList.contains('shotCircle')){r.circle=e.target.value;r.circleEdited=true}
      else if(e.target.classList.contains('shotHeat')){r.heat=e.target.value;r.heatEdited=true}
      else{r.booth=e.target.value;r.boothEdited=true}
      node.querySelector('.shotFlag').textContent=rowNote(r);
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
            const found=await readWishScreenshot(batch[i],active,n=>{
              if(active())progress.textContent='本机识别名称 · 第 '+(i+1)+' / '+batch.length+' 张 · '+Math.round(n)+'%';
            });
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
          warning.textContent=errors.length?'已跳过 '+errors.length+' 张。'+errors.slice(0,3).join('。')+' 请保留完整表头或参展信息重试。':'';
          if(start<draft.rows.length)page=Math.floor(start/pageSize);
          render();
        }
      }
    }
    pickerInput.onchange=()=>{const more=Array.from(pickerInput.files||[]);pickerInput.value='';load(more)};
    confirm.onclick=()=>{
      if(!active()||busy)return;
      const plan=counts();
      if(plan.invalid||plan.badHeat){
        const i=draft.rows.findIndex(r=>r.checked&&(!canonical(r.booth)||invalidHeat(r)));
        const booth=!canonical(draft.rows[i].booth);
        page=Math.floor(i/pageSize);render();
        warning.textContent=booth?'请补全标出的摊位号，或取消勾选该项。':'请填写 0 至 10 亿之间的整数热度，或留空。';
        const target=list.querySelector('[data-index="'+i+'"] '+(booth?'.shotBooth':'.shotHeat'));
        target.focus();target.scrollIntoView({block:'center'});return;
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
