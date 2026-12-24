'use strict';
function importChoices(){paste()}
function paste(value=''){
  modal('导入 CPP 心愿单','<div class="cppPhone cppPaste">'+
    WishShots.entry()+
    '<div class="pasteBox"><label class="field" for="raw">识别心愿单文字</label>'+
    '<p id="keyTip">长按粘贴 CPP 详情文字或含表头的心愿单。可识别摊位号、热度和摊位名。</p>'+
    '<textarea id="raw" rows="3" aria-label="心愿单文字" aria-describedby="keyTip pasteStatus" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off" placeholder="摊位号：壹B12 摊位名：星光社 总热度：120&#10;也可直接输入 1B12 2S16"></textarea>'+
    '<div class="pasteInfo"><span id="pasteStatus" role="status" aria-live="polite"></span></div></div>'+
    end(button('add','手动添加','btn'),button('parse','识别文字','btn primary'))+
    '<div class="noticeInline"><button id="howImport" type="button" aria-expanded="false" aria-controls="importHelp">导入帮助</button>'+
    '<button id="privacyPeek" type="button" aria-expanded="false" aria-controls="importPrivacy">隐私说明</button></div>'+
    '<div id="importHelp" hidden><p><b>截图</b>　支持 CPP 展品详情的「参展信息」、带表头的心愿单表格、浅色「想看」列表。请保留完整摊位行，核对时可修改摊位号、名称和热度。</p><p><b>文字</b>　可复制带「摊位号、摊位名、总热度」标签的详情。Excel 或 WPS 表格请连同表头一起复制，「社团名称」会作为摊位名。也可每行填写「摊号 作品名」。确认前可返回修改。</p></div><div hidden id="importPrivacy"></div>'+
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
