'use strict';
function importChoices(){paste()}
function paste(value=''){
  modal('导入心愿单','<div class="cppPhone cppPaste">'+
    '<div class="cppOfficial"><strong>'+ic('FileSpreadsheet')+'从 Excel / WPS 导入</strong>'+
    '<p>小工具不能直接选择 Excel 文件，也不能读取剪贴板。请先把表格转成文字，再用输入法粘贴到下方。</p></div>'+
    '<div class="cppExcelHelp"><strong>已有 Excel 心愿单时</strong><ol>'+
    '<li>用浏览器打开发布包里的 <b>CP33-Excel.html</b>，或构建产物 <b>CP33-Excel导入助手.html</b>。</li>'+
    '<li>选择 CPP 导出的 .xlsx、.csv 或 .tsv，核对后点「复制清单」。</li>'+
    '<li>回到本页，点下方输入框，用输入法粘贴，再点「识别内容」和「确认导入」。</li>'+
    '</ol><p>也可以打开 CPP 导出的表格，连同表头一起复制需要的行，记得保留摊位号这一列。</p></div>'+
    '<div class="noticeInline"><span>仅在本机处理清单</span><button id="privacyPeek" type="button" aria-expanded="false" aria-controls="importPrivacy">隐私说明</button></div><div hidden id="importPrivacy"></div>'+
    '<div class="pasteBox"><label class="field">粘贴表格或 CPP 心愿单'+
    '<textarea id="raw" rows="5" aria-label="心愿单文字" aria-describedby="pasteStatus" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off" placeholder="粘贴多行表格，或每行填写一个摊位号和作品名。"></textarea></label>'+
    '<div class="pasteInfo"><span id="pasteStatus" role="status" aria-live="polite"></span></div></div>'+
    '<details class="cppTips"><summary>找不到文件或粘贴入口？</summary><p>小工具不能直接选取 Excel 文件。请在表格里复制单元格内容，别复制文件本身。清单较长可带表头分段导入，保留默认合并选项。</p><p>也可以每行写「摊位号 作品名」，同摊多件分行写。输入法无法粘贴时，可手动添加。请勿粘贴手机号、订单号等个人信息。</p></details>'+
    end(button('add','手动添加','btn'),button('parse','识别内容','btn primary'))+'</div>');
  $('privacyPeek').onclick=()=>{
    const details=$('importPrivacy'),btn=$('privacyPeek'),open=details.hidden;
    if(open&&!details.firstChild)details.innerHTML=noticeBody();
    details.hidden=!open;btn.setAttribute('aria-expanded',String(open));btn.textContent=open?'收起说明':'隐私说明'
  };
  watchWishText(value)
}
