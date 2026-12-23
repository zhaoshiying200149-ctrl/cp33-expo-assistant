'use strict';
function importChoices(){paste()}
function paste(value=''){
  modal('导入心愿单','<div class="cppPhone cppPaste">'+
    '<div class="cppOfficial"><strong>'+ic('FileSpreadsheet')+'从 Excel / WPS 导入</strong>'+
    '<p>小工具不能直接选择 Excel 文件，也不能读取剪贴板。请在表格里复制单元格，再用输入法粘贴到下方。</p></div>'+
    '<div class="cppExcelHelp"><strong>从 Excel 导入心愿单</strong><ol>'+
    '<li>在手机上用 Excel 或 WPS 打开心愿单表格。</li>'+
    '<li>按住一个格子，拖动选中要导入的内容，然后点「复制」。下面三种选法都可以：整张表全部选中；去掉最上面两行（展会名称和「共几件展品」），选剩下的部分；只选其中几行。不管怎么选，都要带上「摊位号」那一列。</li>'+
    '<li>回到这里，点下面的输入框，长按后选「粘贴」。</li>'+
    '<li>点「识别内容」，核对认出来的摊位，再点「确认导入」。</li>'+
    '</ol><p>只复制了几行的话，导入的也只有这几行。想补其余的，可以再复制一次，导入时会自动合并。</p></div>'+
    '<div class="noticeInline"><span>仅在本机处理清单</span><button id="privacyPeek" type="button" aria-expanded="false" aria-controls="importPrivacy">隐私说明</button></div><div hidden id="importPrivacy"></div>'+
    '<div class="pasteBox"><label class="field">粘贴表格或 CPP 心愿单'+
    '<textarea id="raw" rows="5" aria-label="心愿单文字" aria-describedby="pasteStatus" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off" placeholder="粘贴多行表格，或每行填写一个摊位号和作品名。"></textarea></label>'+
    '<div class="pasteInfo"><span id="pasteStatus" role="status" aria-live="polite"></span></div></div>'+
    '<details class="cppTips"><summary>找不到文件或粘贴入口？</summary><p>小工具不能直接选取 Excel 文件。请在表格里复制单元格内容，别复制文件本身。没有表头也可以识别。清单较长可分段导入，保留默认合并选项。</p><p>也可以每行写「摊位号 作品名」，同摊多件分行写。输入法无法粘贴时，可手动添加。请勿粘贴手机号、订单号等个人信息。</p></details>'+
    end(button('add','手动添加','btn'),button('parse','识别内容','btn primary'))+'</div>');
  $('privacyPeek').onclick=()=>{
    const details=$('importPrivacy'),btn=$('privacyPeek'),open=details.hidden;
    if(open&&!details.firstChild)details.innerHTML=noticeBody();
    details.hidden=!open;btn.setAttribute('aria-expanded',String(open));btn.textContent=open?'收起说明':'隐私说明'
  };
  watchWishText(value)
}
