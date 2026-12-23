'use strict';
// The built-in catalogue is a dated, public snapshot. Local additions stay on this device.
const CPIndex=(()=>{
  const clean=x=>String(x??'').normalize('NFKC').toLowerCase().trim().replace(/[\s\u200b]/g,'');
  const hall='壹贰叁肆伍陆柒捌';
  const code=s=>clean(s).replace(/^([12345678一二三四五六七八])(?:号?馆|\.1h)?(?=[a-z甲乙丙丁戊己庚辛壬癸])/,
    (_,n)=>hall['12345678一二三四五六七八'.indexOf(n)%8]).replace(/([a-z甲乙丙丁戊己庚辛壬癸])0+(?=\d)/g,'$1');
  function codes(s){
    const raw=String(s||'').normalize('NFKC').toUpperCase().replace(/\s/g,'');
    if(!raw)return [];
    const m=raw.match(/^([壹贰叁肆伍陆柒捌]?)([A-Z]{1,3}|[甲乙丙丁戊己庚辛壬癸])(\d+)[-–~至]([壹贰叁肆伍陆柒捌]?)([A-Z]{0,3}|[甲乙丙丁戊己庚辛壬癸])(\d+)$/);
    if(m&&(!m[4]||m[4]===m[1])&&(!m[5]||m[5]===m[2])&&+m[6]>=+m[3]&&+m[6]-m[3]<30){
      return Array.from({length: +m[6]-m[3]+1},(_,i)=>m[1]+m[2]+String(+m[3]+i).padStart(m[3].length,'0'));
    }
    return raw.replace(/(\d)([壹贰叁肆伍陆柒捌])/g,'$1,$2').split(/[,，、/]+/).filter(Boolean)
  }
  function matches(row,q){
    const values=[row.title,row.booth,row.boothName,row.circle,row.author,row.original,row.event,row.type,row.day,row.heat].map(clean);
    const places=codes(row.booth).map(code);
    return String(q).trim().split(/\s+/).every(w=>{
      const word=clean(w).replace(/^热度[:：]?/,'').replace(/^(\d+),(\d{3})$/,'$1$2');
      return values.some(v=>v.includes(word))||places.some(v=>v.includes(code(word)))||word==='cp33'&&!!row.event;
    });
  }
  function fuse(base,added){
    const collected=new Map();
    for(const row of [...base,...added]){
      if(!row||typeof row.title!=='string'||!row.title.trim()||!/^comicup33$/i.test(clean(row.event)))continue;
      const k=[row.title,row.circle,row.day,row.booth,row.boothName].map(clean).join('|');
      const last=collected.get(k);
      if(!last||last.local)collected.set(k,row);
    }
    return [...collected.values()];
  }
  function filter(rows,q,day='',sort='verified'){
    return rows.filter(r=>matches(r,q)&&(!day||day==='known'&&r.booth||day===r.day)).sort((a,b)=>
      (sort==='verified'?Number(!!b.booth)-Number(!!a.booth):sort==='booth'?Number(!!b.booth)-Number(!!a.booth)||String(a.booth||'').localeCompare(b.booth||'','zh',{numeric:true}):0)
      ||(b.heat??-1)-(a.heat??-1));
  }
  function has(items,row,booth){
    return items.some(a=>code(a.booth)===code(booth)&&clean(a.title)===clean(row.title))
  }
  const lookup=q=>'https://cp.allcpp.cn/search/djs?search='+encodeURIComponent(String(q).trim()||'cp33');
  const link=row=>/^\d{1,12}$/.test(row.cppId)?'https://www.allcpp.cn/d/'+row.cppId+'.do#tabType=2':lookup(row.title);
  return {matches,filter,codes,fuse,has,lookup,link};
})();
if(typeof module!=='undefined')module.exports=CPIndex;

function openDirectory(query=''){
  const storeKey='cp33-public-additions-v1';
  const read=()=>{try{const a=JSON.parse(localStorage.getItem(storeKey));if(Array.isArray(a))return a.filter(x=>x?.local===true)}catch{}return []};
  let additions=read(),all=CPIndex.fuse(CP33_PUBLIC,additions),q=query,day='',sort='verified',limit=25;
  const ext=(url,text)=>'<a href="'+esc(url)+'" rel="noopener noreferrer" target="_blank">'+text+' ↗</a>';
  const info=r=>[r.boothName&&'摊位名 '+r.boothName,r.circle&&'社团 '+r.circle,r.author&&'作者 / 上传者 '+r.author].filter(Boolean).map(s=>'<small>'+esc(s)+'</small>').join('');
  function layout(){
    modal('CP33 展品库',`<div class="library">
      <div class="libField">${ic('Search')}<input id="libQ" type="search" maxlength="120" aria-label="搜展品库" placeholder="作品、摊位、社团、作者或热度" value="${esc(q)}"></div>
      <div class="libOpts"><select id="libDay" aria-label="参展筛选"><option value="">全部参展记录</option><option value="known">有摊位号</option><option value="2026-12-26">活动 12/26</option><option value="2026-12-27">活动 12/27</option></select>
        <select id="libSort" aria-label="展品排序"><option value="verified">有摊位优先</option><option value="hot">热度从高到低</option><option value="booth">按摊位号</option></select>
      </div>
      <div class="libHelp">12 月 22 日收录部分公开展品，热度以 CPP 为准。<br>活动日期仅供参考，出摊日请核对摊宣。${S.demo?'添加首件会替换示例。':''}</div>
      <div class="libNav"><span id="libStats" role="status"></span><button id="libPaste" class="link">粘贴补充</button><span id="libOut"></span></div>
      <div id="libMessage" role="status" hidden></div><div id="libResults"></div>
    </div>`);
    $('libDay').value=day;$('libSort').value=sort;
    $('libQ').oninput=()=>{q=$('libQ').value;limit=25;render()};
    $('libDay').onchange=()=>{day=$('libDay').value;limit=25;render()};
    $('libSort').onchange=()=>{sort=$('libSort').value;limit=25;render()};
    $('libPaste').onclick=additionsDialog;
    render();
  }
  function render(){
    const filtered=CPIndex.filter(all,q,day,sort);
    $('libStats').textContent=filtered.length+' / '+all.length+' 条';
    $('libOut').innerHTML=ext(CPIndex.lookup(q),'去 CPP 搜');
    $('libMessage').hidden=true;
    const results=$('libResults');
    results.innerHTML=filtered.slice(0,limit).map((row,i)=>{
      const choices=CPIndex.codes(row.booth),booth=choices[0]||'';
      const known=choices.length>0,already=known&&!S.demo&&choices.some(b=>CPIndex.has(S.items,row,b));
      const date=row.day?'活动 '+row.day.slice(5).replace('-','/'):'日期待核';
      const status=already?'已在清单':choices.length>1?'选摊位':known?'加入清单':'补摊位';
      return `<article data-index="${i}"><div class="libRow"><b>${esc(row.booth||'摊位待核')}</b> <small>${esc(date)}${row.local?' · 本机':''}</small>
          <span class="libHeat">${ic('Flame')}${row.heat==null?'未知':format(row.heat)}</span></div>
          <h3>${esc(row.title)}</h3>${info(row)}
          <div class="libRow">${ext(CPIndex.link(row),row.cppId?'CPP 参展信息':'CPP 搜展品')}
            <button type="button" data-library-add="${i}" class="btn" ${already?'disabled':''}>${!already&&known?ic('Plus'):''}${status}</button></div></article>`
    }).join('')||'<div class="libEmpty">当前收录中没找到，试试其他关键词或到 CPP 查询。</div>';
    if(filtered.length>limit)results.insertAdjacentHTML('beforeend','<button id="libMore" class="btn wide">再看 25 条</button>');
    results.onclick=e=>{
      if(e.target.closest('#libMore')){const n=$('dlg').scrollTop;limit+=25;render();$('dlg').scrollTop=n;return}
      const b=e.target.closest('[data-library-add]');if(!b||b.disabled)return;
      const row=filtered[Number(b.dataset.libraryAdd)],choices=CPIndex.codes(row.booth);
      const seed={...row,circle:row.circle||row.boothName||''};
      if(!choices.length||choices.length>1||!valid(norm(choices[0]))){
        edit(null,{...seed,booth:'',published:row.booth||''});
        return
      }
      const booth=norm(choices[0]);
      if(!S.demo&&CPIndex.has(S.items,row,booth))return;
      if(!S.demo&&S.items.length>=2000)return error('最多可保存 2,000 件展品。');
      const o=mk({...seed,booth});
      if(S.demo){
        forgetRemoval();delete S.dayPlan;delete S.passage;S.demo=false;S.items=[];S.manualOrder=null;S.rankBackup=null;
        S.visitTrail=[];S.deferred=[];S.pins={};S.event='COMICUP 33';
        S.routePlanned=false;S.panel='wish';S.boothsOnly=false
      }
      S.items.push(o);dismiss();refresh(true,true);
      b.textContent='已在清单';b.disabled=true;
      $('libMessage').textContent=booth+' 已加入心愿单'+(locate(booth)?(isPlanned()?'，路线已更新':''):'，请在心愿单标记位置');
      $('libMessage').hidden=false;
      if($('dlg').scrollTop>230){$('libMessage').hidden=true;b.textContent='已加入 ✓'}
    }
  }
  function additionsDialog(){
    modal('补充本机展品库',`<div class="library"><p>在 CPP 复制展品搜索卡片，或在详情中点「参展信息」，连同作品名、参展表一起复制。只收录参展栏写明 COMICUP 33 的作品。</p>
      <div class="libNav">${ext(CPIndex.lookup(q),'打开 CPP 展品搜索')}<span>本机补充 ${additions.length} 条</span></div>
      <textarea id="libPasteText" aria-label="CPP 参展原文" rows="7" maxlength="250000" placeholder="粘贴 CPP 展品和参展信息"></textarea>
      <div class="libHelp">仅在本机保存，不会自动加入心愿单或上传。</div>
      <div class="libNav"><button class="link" id="libBack">返回展品库</button><button class="btn ink" id="libRead">识别并保存</button></div>
      ${additions.length?'<button id="libClear" class="link del">清除本机补充记录</button>':''}</div>`);
    $('libBack').onclick=layout;
    if($('libClear'))$('libClear').onclick=()=>question('清除本机补充记录？','保留心愿单和内置公开记录。','清除',()=>{
      localStorage.removeItem(storeKey);additions=[];all=CPIndex.fuse(CP33_PUBLIC,[]);layout()
    });
    $('libRead').onclick=()=>{
      try{
        const rows=CPDirectoryParse.parse($('libPasteText').value).map(r=>({...r,local:true}));
        if(!rows.length)return error('没有识别到参展 COMICUP 33 的记录。请复制包含参展栏、展品名的完整内容。');
        const merged=CPIndex.fuse(additions,rows);
        if(merged.length>3000)return error('本机补充记录超过 3,000 条，请分批整理。');
        localStorage.setItem(storeKey,JSON.stringify(merged));additions=merged;all=CPIndex.fuse(CP33_PUBLIC,merged);
        day='';q=rows.length===1?rows[0].title:'';sort='verified';layout();
        $('libMessage').hidden=false;$('libMessage').textContent='识别到 '+rows.length+' 条参展信息，已在本机去重保存。';
      }catch{error('保存失败，请检查浏览器存储或减少本次复制的内容。')}
    };
  }
  layout()
}
