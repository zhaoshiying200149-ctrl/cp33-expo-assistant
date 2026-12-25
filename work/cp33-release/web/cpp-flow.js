'use strict';
// The only round-trip state kept here is a short-lived timestamp in this tab.
// CPP login and export happen exclusively on the official site.
const cppRoundTrip='cp33:export-return';
function cppReturn(clear=false){
  try{
    const stamp=Number(sessionStorage.getItem(cppRoundTrip));
    if(clear||Date.now()-stamp>15*60000){sessionStorage.removeItem(cppRoundTrip);return false}
    return stamp>0
  }catch{return false}
}
function importChoices(){
  modal('导入心愿单','<div class="cppPhone cppFlow">'+
    '<div class="cppOfficial"><div class="cppGuideHead"><strong>从 CPP 下载</strong>'+
    '<a id="officialCPP" href="'+esc(cppUrl)+'" target="_blank" rel="noopener noreferrer">打开官方心愿单 '+ic('ArrowUpRight')+'</a></div>'+
    '<p id="cppStep" role="status">在 CPP 登录，进入「想看的展品」，选好 CP33 和参展日，导出 Excel 后回到这里。</p></div>'+
    '<div class="inputChoices">'+
      button('import','选择文件 <small>Excel (.xlsx) · CSV · TSV</small>','btn emphasis wide','FileSpreadsheet')+
      button('paste','粘贴心愿单','btn wide','ClipboardPaste')+
    '</div><p class="cppAltHint">微信里选不到文件？复制 CPP 清单中的文字，再点「粘贴心愿单」。</p>'+
    '<div class="cppExtras">'+button('add','手动添加','btn','Plus')+button('cppGuide','浏览器助手','btn','MousePointerClick')+'</div>'+
    '<p class="cppLocal">文件在本机解析，不上传，不收集 CPP 账号。</p></div>');
  const step=$('cppStep'),link=$('officialCPP');
  function instructions(){
    step.textContent='导出后点「选择文件」，在下载目录找到刚保存的表格。没看到导出入口也可直接粘贴。'
  }
  if(cppReturn())instructions();
  if(navigator.onLine===false)step.textContent='当前离线。可选择已下载的文件、粘贴或手动添加。联网后可打开 CPP。';
  link.onclick=e=>{
    if(navigator.onLine===false){
      e.preventDefault();step.textContent='连接网络后才能打开 CPP。下方仍可导入已保存的文件。';return
    }
    try{sessionStorage.setItem(cppRoundTrip,String(Date.now()))}catch{}
    instructions()
  };
  $('dlg').addEventListener('close',()=>cppReturn(true),{once:true})
}
window.addEventListener('pageshow',()=>{
  if(!cppReturn())return;
  // A browser can reclaim the tab while the user is downloading the sheet.
  let attempts=0;
  function resume(){
    if(!ready&&attempts++<35){setTimeout(resume,120);return}
    if(ready&&!$('dlg').open&&!location.hash&&cppReturn())importChoices()
  }
  resume()
});
function paste(value=''){
  modal('粘贴心愿单','<div class="cppPhone cppPaste"><p>复制 CPP「想看的展品」中的文字，或从导出表格连同表头一起复制。也可每行粘贴「摊位号 作品名」，如创摊01、壹游01、CPA02、CPB02、CPS75。</p>'+
    pasteBox('raw','粘贴表格、展品卡片或摊位号和作品名')+end(button('cpp','返回'),button('parse','识别内容','btn primary'))+'</div>');
  const box=$('raw'),clip=$('clipRead');
  const update=watchWishText(value,()=>clip.hidden=!!box.value.trim());
  clip.onclick=async()=>{
    if(clip.disabled||box.value.trim())return;
    clip.disabled=true;
    try{
      const raw=await navigator.clipboard.readText();
      if(!box.isConnected||box.value.trim())return;
      if(!raw.trim())throw Error();
      box.value=raw;update()
    }catch{
      if(box.isConnected&&!box.value.trim()){
        box.focus();$('pasteStatus').textContent='可在输入框内长按粘贴，或按 Ctrl / ⌘ + V。'
      }
    }finally{clip.disabled=false}
  };
  if(matchMedia('(hover:hover) and (pointer:fine)').matches)box.focus()
}
// SHARED_CPP_FLOW
function preview({items,event,exhibits=0,jointGroups=[],skipped=0,duplicates=0,issues=[],days=[],cpp=false,table=false,expected=0,back=null,joinedFields=false,filename=''}){
  const normalized=items.map(mk),usable=normalized.filter(a=>valid(a.booth));
  if(!usable.length)throw Error('没有找到有效摊位号。请在 CPP 选择 CP33 并确认摊位已公布，或手动添加。');
  let list=combinedRows([],usable);
  const invalid=skipped-duplicates+normalized.length-usable.length;
  duplicates+=usable.length-list.length;
  let count=new Set(list.map(a=>a.booth)).size;
  const recognized=Math.min(exhibits||list.length,list.length);
  const multiple=recognized<list.length,unit=multiple?' 条记录':' 件';
  const merge=!!(!S.demo&&S.items.length);
  // Group indices refer to one original row, before normalization or
  // deduplication. Matching titles from different rows are never linked.
  const groups=jointGroups.map(indices=>indices.filter(i=>valid(normalized[i]?.booth)))
    .filter(indices=>new Set(indices.map(i=>normalized[i].booth)).size>1);
  const jointChoices=groups.length?'<details class="cppNotice"'+(groups.length<=3?' open':'')+'>'+
    '<summary>连摊作品 '+groups.length+' 件 · 本次共 <span id="cppRecordCount">'+list.length+' 条记录</span></summary>'+
    groups.map((indices,i)=>{
      const work=normalized[indices[0]];
      const booths=[...new Set(indices.map(index=>normalized[index].booth))];
      return '<div><label for="cppJoint'+i+'">'+esc(work.title)+(work.circle?' · '+esc(work.circle):'')+'</label>'+
        '<select class="btn wide" id="cppJoint'+i+'" data-joint="'+i+'">'+
        '<option value="all">全部保留 · '+booths.map(b=>esc(b)).join('、')+'</option>'+
        booths.map(b=>'<option value="'+esc(b)+'">只去 '+esc(b)+'</option>').join('')+'</select></div>';
    }).join('')+'</details>':'';
  const wrongEvent=event&&event.split('、').some(v=>!/^(?:COMICUP|CP)\s*33(?!\d)/i.test(v));
  const dayNote=days.length?'参展日 '+esc(days.join('、'))+'，请与门票核对。':'请核对展会和日期，同一摊位两天可能不同。';
  const reason=invalid?'跳过 '+invalid+' 条无法导入的记录':'';
  const warning=(wrongEvent?'<p class="cppNotice">含其他展会，请返回 CPP 核对。内置示意图仅适用于 CP33。</p>':'')+
    (joinedFields?'<p class="cppNotice">部分原作和社团之间没有分隔，已留空。</p>':'')+
    (multiple&&!groups.length?'<p class="cppNotice">连摊作品按摊位分别列出，合计 '+list.length+' 条记录。每件作品只计一次。</p>':'')+
    (expected&&recognized!==expected?'<p class="cppNotice">原文标有 '+expected+' 件，共识别并去重 '+recognized+' 件，请核对有无漏选。</p>':'')+
    (issues.length?'<details open class="cppNotice"><summary>'+esc(reason)+'</summary>'+issues.map(x=>'<div>'+esc(x)+'</div>').join('')+
      (invalid>issues.length?'<div>仅列前 '+issues.length+' 条。</div>':'')+'<div>'+(back?'点「返回修改」补上摊位号，或稍后手动添加。':'可在表格中补上摊位号后重新导入，或稍后手动添加。')+'</div></details>':
      invalid?'<p class="cppNotice">'+esc(reason)+'，请补全后重新导入。</p>':'');
  const review=()=>list.slice(0,120).map(a=>{
    const attrs=[a.type,a.status,a.original,a.circle].filter(Boolean).join(' · ');
    return '<div><span class="cppGuideHead"><strong>'+esc(a.booth)+'</strong>'+
      (a.heat==null?'':'<small class="cppHeat">热度 '+format(a.heat)+'</small>')+'</span>'+
      (a.title===a.booth?'':'<span>'+esc(a.title)+'</span>')+
      (attrs?'<small>'+esc(attrs)+'</small>':'')+'</div>'
  }).join('')+(list.length>120?'<div>仅预览前 120 条，确认时全部导入。</div>':'');
  const goBack=back?'<button type="button" id="backPaste" class="btn">返回修改</button>':
    filename?button('import','重选文件'):button('close','取消');
  modal(cpp?'核对 CPP 展品':'核对导入内容','<div class="cppPhone cppReview">'+
    '<p class="cppSource">'+esc(filename||event||'心愿单')+(filename&&event?' · '+esc(event):'')+'</p>'+
    '<div class="cppStats"><b id="cppSummary">'+recognized+' 件展品 · '+count+' 个摊位</b>'+
      (duplicates?'<span>已去重 '+duplicates+' 条</span>':'')+'</div>'+
    '<p class="cppDate">导入'+('12 月 '+linkedDay+' 日清单')+'。'+dayNote+'</p>'+warning+jointChoices+
    '<div class="preview" id="cppRows">'+review()+'</div>'+
    '<p id="cppMerge" role="status"></p>'+
    (merge?'<label class="boxline"><input id="replace" type="checkbox">替换原清单，清除进度和手动标记</label>':'')+
    end(goBack,button('confirm','确认导入','btn primary'))+'</div>');
  const replace=$('replace');
  function totals(){
    const added=merge?combinedRows(S.items,list).length-S.items.length:list.length;
    const same=list.length-added;
    $('cppMerge').textContent=!merge?'确认后将保存到本机。':
      replace.checked?'替换后仅保留本次导入的 '+recognized+' 件展品。':
      '新增 '+added+unit+'，合并已有 '+same+unit+'。保留必买和已逛状态。'
  }
  function chooseBooths(){
    const omitted=new Set();
    groups.forEach((indices,i)=>{
      const choice=$('cppJoint'+i).value;
      if(choice==='all')return;
      for(const index of indices)if(normalized[index].booth!==choice)omitted.add(index);
    });
    list=combinedRows([],normalized.filter((a,i)=>valid(a.booth)&&!omitted.has(i)));
    count=new Set(list.map(a=>a.booth)).size;
    $('cppSummary').textContent=recognized+' 件展品 · '+count+' 个摊位';
    $('cppRecordCount').textContent=list.length+' 条记录';
    $('cppRows').innerHTML=review();
    totals()
  }
  groups.forEach((_,i)=>{$('cppJoint'+i).onchange=chooseBooths});
  totals();if(replace)replace.onchange=totals;
  if(back)$('backPaste').onclick=back;
  actions.confirm=()=>{
    const prev=merge&&!replace.checked?S.items:[];
    const merged=combinedRows(prev,list);
    commitWishImport(merged,prev.length,event,count)
  }
}
function commitWishImport(merged,keepProgress,event,count){
  if(merged.length>2000)return error('合并后超过 2,000 项，请减少导入数量。');
  // Unit/total labels describe the input column only. Store the resulting total.
  for(const item of merged)delete item.priceBasis;
  forgetRemoval();
  if(!keepProgress){
    S.visitTrail=[];S.deferred=[];S.pins={};S.manualOrder=null;S.rankBackup=null;
    delete S.dayPlan;delete S.timeBudget;delete S.trialList;S.routePlanned=false;S.panel='wish';S.boothsOnly=false
  }
  S.items=merged;S.demo=false;S.event=event||(keepProgress?S.event:'本机清单');
  close();dismiss();fit();CPLinked.home();refresh(true,true);
  toast('已导入 '+count+' 个摊位'+(pending.length?'，'+pending.length+' 个待定位':!isPlanned()||S.boothsOnly?'，地图已更新':'，已重新规划'))
}
// WEB_READ_START
async function readList(file){
  if(!file)return;
  const request=++loadId;
  modal('读取心愿单','<p>正在本机读取 '+esc(file.name)+'…</p>'+end(button('close','取消')));
  try{
    const parsed=await CPImport.parse(file);
    if(request!==loadId||!$('dlg').open)return;
    preview({...parsed,filename:file.name})
  }catch(e){
    if(request!==loadId||!$('dlg').open)return;
    modal('无法导入','<p>'+esc(e.message)+'</p><p>原心愿单没有变化。也可以复制表格文字后粘贴。</p>'+
      end(button('cpp','返回'),button('paste','粘贴'),button('import','重选文件','btn ink')))
  }
}
// WEB_READ_END
// A clipboard selection may contain labeled cards, short lines or intact TSV.
// Never turn an unrelated number in a title or an unlabelled column into heat.
function parseWishLines(raw){
  const lines=raw.split('\n'),items=[],issues=[],data={items,issues,skipped:0,jointGroups:[]};
  const titleKey=/^(?:展品名称|作品名称|作品名|展品名|制品名|书名)\s*[:：]\s*/i;
  const codeKey=/^(?:展位号|摊位号|摊号|摊位编号|摊位|展位)\s*[:：]?\s*/i;
  const marker=/^(?:热度|CPP热度|社团名称|社团名|社团|价格|单价|类型|筹备状态|原作)\s*[:：]/i;
  const separate=/[\s,，;；|｜]+/;
  const note=(i,msg)=>{
    data.skipped++;
    if(issues.length<12)issues.push('第 '+(i+1)+' 行，'+msg)
  };
  const ids=new Set();
  function append(list){
    const first=items.length;
    for(const item of list){
      const key=JSON.stringify([item.booth,item.title,item.circle||'']);
      if(ids.has(key)){data.skipped++;data.duplicates++;continue}
      ids.add(key);items.push(item);
    }
    if(items.length>first)data.exhibits++;
    if(items.length-first>1)data.jointGroups.push(Array.from({length:items.length-first},(_,i)=>first+i));
  }
  data.exhibits=0;data.duplicates=0;
  let inOther=false,other=false,counts=0;
  for(let i=0;i<lines.length;i++){
    const s=lines[i].trim(),lineNo=i;
    if(!s)continue;
    if(/^(?:相关推荐|猜你喜欢|热门推荐|推荐展品|其他活动|已有的展品|广告)$/.test(s))break;
    if(/^(?:我的)?(?:想看的展品|心愿单)$|^(?:摊位号|展位号|摊号)(?:\s+(?:展品名称|作品名称|作品名|展品名))?$/.test(s))continue;
    const ev=s.normalize('NFKC').match(/^(?:(?:活动|展会|场次|当前活动)(?:名称)?\s*:?\s*)?(COMICUP|CP(?:GZ?|TF?|SP|PLUS)?)\s*(\d+)(?=$|\s|[-·(]|心愿单|想看的展品)/i);
    // A bare CPG01 at the start of a list entry is the 8.1 booth.
    if(ev&&!/^CPG01(?=$|\s)/i.test(s.normalize('NFKC'))){
      inOther=ev[2]!=='33'||!/^(COMICUP|CP)$/i.test(ev[1]);
      if(inOther)other=true;else data.event='COMICUP 33';
      continue
    }
    if(inOther)continue;
    const count=s.match(/^共\s*([\d,]+)\s*件展品/);
    if(count){data.expected=++counts===1?Number(count[1].replace(/,/g,'')):0;continue}
    // Preserve individual labeled cards instead of combining all cards into
    // one item. A second title/booth always starts the next record.
    if(titleKey.test(s)||codeKey.test(s)&&/[：:]/.test(s)&&/(?:作品名|展品名)[：:]/.test(s)){
      const block=[s];
      let hasCode=/(?:摊位号|展位号|摊号|摊位编号|摊位|展位)\s*[:：]/.test(s);
      while(i+1<lines.length&&block.length<12){
        const next=lines[i+1].trim();
        if(marker.test(next)){block.push(next);i++;continue}
        if(!hasCode&&codeKey.test(next)){hasCode=true;block.push(next);i++;continue}
        break
      }
      const parsed=CPPReader.parseLines(block);
      if(parsed)append(parsed.codes.map(booth=>({...parsed.item,booth})));else note(lineNo,'请检查作品名和摊位号');
      continue
    }
    const body=s.replace(codeKey,'').trim();
    const first=body.split(separate,1)[0].split(/(?=[《【\[])/)[0];
    let token=first;
    const boxed=body.match(/^[【\[]([^】\]]+)[】\]]/);
    if(boxed)token=boxed[0];
    const codes=CPPReader.booths(token);
    if(!codes.length&&body.includes('\t')){
      const parts=body.split('\t').map(v=>v.trim());
      const right=CPPReader.booths(parts[1]);
      if(parts.length===2&&parts[0]&&right.length){append(right.map(booth=>({booth,title:parts[0].slice(0,240)})));continue}
    }
    if(!codes.length&&CPPReader.needsCompanyPrefix(token)){note(i,'企业摊请补全 CPA、CPB 或 CPS 前缀 · '+s.slice(0,60));continue}
    if(!codes.length){note(i,/^(?:待定|未定|暂无|未公布)/.test(token)?'摊位号待定 · '+s.slice(0,60):'未识别到摊位号 · '+s.slice(0,60));continue}
    let rest=body.slice(token.length).replace(/^[\s,，;；|｜:：]+/,'');
    if(!rest&&i+1<lines.length){
      const next=lines[i+1].trim();
      if(titleKey.test(next)){rest=next;i++}
    }
    const values=[];
    if(rest){
      const tail=rest.split(/[\s,，;；|｜]+(?=(?:CPP热度|热度|社团名(?:称)?|社团|价格|单价|类型|筹备状态|原作)\s*[:：])/i);
      const title=tail.shift().replace(titleKey,'').trim().split('\t')[0].trim();
      if(title)values.push('作品名：'+title);
      values.push(...tail)
    }
    while(i+1<lines.length&&marker.test(lines[i+1].trim()))values.push(lines[++i].trim());
    append(codes.map(code=>CPPReader.parseLines(values,{booth:code})?.item||{booth:code,title:code}));
  }
  if(other&&!items.length)data.otherOnly=true;
  return data
}
function readWishText(raw){
  if(raw.length>500000)throw Error('文字过长，请分几次复制。');
  const text=CPPReader.clipboardText(raw);
  if(!text.trim())throw Error('请先粘贴心愿单。');
  if(/^https?:\/\/\S+$/i.test(text.trim()))throw Error('只收到了链接，请复制心愿单里的文字。');
  const lines=text.split('\n');
  if(lines.length>10000||lines.some(s=>s.length>32768))throw Error('请分几次粘贴，或只复制摊位号和作品名。');
  let data=CPImport.paste(text);
  if(!data&&/(?:COMICUP|CP)\s*\d+\s*[【\[]/i.test(text))data=CPPReader.fromText(text);
  if(!data)data=CPPReader.fromTable(text);
  if(!data&&lines.length>=2&&!/[:：\t]/.test(text)&&lines.some(s=>CPPReader.booths(s.trim()).length)){
    const vertical=CPPReader.fromText(text);
    if(vertical.table&&vertical.items.length)data=vertical
  }
  if(!data)data=parseWishLines(text);
  if(data.otherOnly)throw Error('请在 CPP 选择 COMICUP 33 后重新复制。');
  if(!data.items.length){
    const detail=(data.issues||[]).slice(0,3).join('；');
    throw Error((data.table?'只识别到表头，请连同展品一起复制。':'没找到有效摊位号。请连同摊位号一起复制，或每行输入「摊位号 作品名」。')+(detail?' '+detail:''));
  }
  if(data.items.length>2000)throw Error('请分批粘贴，每次最多 2,000 件。');
  return data
}
function watchWishText(value,changed){
  const box=$('raw'),status=$('pasteStatus');
  // Check after entry so a valid prefix is never imported from truncated input.
  box.removeAttribute('maxlength');box.value=value||'';
  let timer;
  function update(){
    if(!box.isConnected)return;
    clearTimeout(timer);if(changed)changed();
    status.className='';$('err').textContent='';
    if(!box.value.trim()){status.textContent='只在本机识别，确认后才会加入清单。';return}
    status.textContent='已收到 '+box.value.length+' 字';
    timer=setTimeout(()=>{
      if(!box.isConnected||status.className==='error')return;
      try{
        const data=readWishText(box.value);
        const count=new Set(data.items.map(it=>it.booth)).size;
        status.className='matched';
        status.textContent='识别到 '+count+' 个摊位，点下方按钮核对。'
      }catch(e){status.textContent=e?.message||'请检查内容格式。'}
    },220)
  }
  box.addEventListener('input',update);update();
  return update
}
function parseText(){
  const raw=$('raw').value;
  try{
    const data=readWishText(raw);
    preview({...data,cpp:!!(data.table||data.event),back:()=>paste(raw)})
  }catch(e){
    $('pasteStatus').className='error';
    $('pasteStatus').textContent=e?.message||'未能识别，请检查内容。'
  }
}
function manage(){openTools()}
