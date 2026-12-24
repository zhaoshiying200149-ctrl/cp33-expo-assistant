'use strict';
function importChoices(){paste()}
// Keyboard histories sometimes flatten cell tabs and newlines into spaces.
// Only split a bare list of valid codes or a fully labelled short table.
function miniWishRows(source){
  const trimmed=source.trim();
  if(!trimmed||trimmed.length>100000)return source;
  const short=trimmed.match(/^(?:摊位号|展位号|摊号)\s+(?:作品名|作品名称|展品名称|展品名)\s+(?:CPP\s*)?热度\s+([\s\S]+)$/i);
  if(short&&!trimmed.includes('\t')){
    const cells=short[1].trim().split(/\s+/),records=[];
    let start=0;
    for(let i=0;i<=cells.length;i++){
      if(i<cells.length&&!(i>=start+3&&CPPReader.booth(cells[i])&&CPPReader.amount(cells[i-1],true)!==null))continue;
      if(i-start<3||!CPPReader.booth(cells[start])||CPPReader.amount(cells[i-1],true)===null)return source;
      records.push([cells[start],cells.slice(start+1,i-1).join(' '),cells[i-1]].join('\t'));
      start=i
    }
    if(records.length)return '摊位号\t作品名\t热度\n'+records.join('\n')
  }
  if(!/[\r\n\t]/.test(trimmed)){
    const codes=trimmed.split(/[\s,，、;；|｜]+/).filter(Boolean);
    if(codes.length>1&&codes.every(token=>token.length<22&&CPPReader.booth(token)))return codes.join('\n');
  }
  return source
}
function paste(value=''){
  modal('导入 CPP 心愿单','<div class="cppPhone cppPaste">'+
    WishShots.entry()+
    '<div class="pasteBox"><label class="field" for="raw">识别心愿单文字</label>'+
    '<p id="keyTip">点输入框，用输入法的剪贴板插入整段文字。支持表格、错行内容和多个摊位号。</p>'+
    '<textarea id="raw" rows="3" aria-label="心愿单文字" aria-describedby="keyTip pasteStatus" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off" placeholder="可带表头、换行和热度，或直接输入 1B12 2S16"></textarea>'+
    '<div class="pasteInfo"><span id="pasteStatus" role="status" aria-live="polite"></span></div></div>'+
    end(button('add','手动添加','btn'),button('parse','识别文字','btn primary'))+
    '<div class="noticeInline"><button id="howImport" type="button" aria-expanded="false" aria-controls="importHelp">导入帮助</button>'+
    '<button id="privacyPeek" type="button" aria-expanded="false" aria-controls="importPrivacy">隐私说明</button></div>'+
    '<div id="importHelp" hidden><p><b>截图</b>　请截 CPP「想看」列表，保留完整标题和摊号。可重叠截图，未露出的摊号请补截。识别后可补写作品名，方便搜索。</p><p><b>文字</b>　在 Excel 或 WPS 中复制表头和作品行，保留摊位号列。点输入框，用输入法的剪贴板粘贴，再点「识别文字」核对。可分批导入并选择合并，也可每行写「摊号 作品名」。</p></div><div hidden id="importPrivacy"></div>'+
    '<div class="oldCards">'+CPWishCards.picker('导入已有心愿单码')+'</div></div>');
  $('howImport').onclick=()=>{const el=$('importHelp');el.hidden=!el.hidden;$('howImport').setAttribute('aria-expanded',String(!el.hidden));if(!el.hidden)el.scrollIntoView({block:'nearest'})};
  $('privacyPeek').onclick=()=>{
    const details=$('importPrivacy'),btn=$('privacyPeek'),open=details.hidden;
    if(open&&!details.firstChild)details.innerHTML=noticeBody();
    details.hidden=!open;btn.setAttribute('aria-expanded',String(open));btn.textContent=open?'收起说明':'隐私说明'
  };
  watchWishText(value);CPWishCards.bind();WishShots.bind();
  $('raw').addEventListener('focus',()=>{
    const box=$('raw');
    setTimeout(()=>{if(box.isConnected&&document.activeElement===box)box.scrollIntoView({block:'center'})},250)
  })
}
