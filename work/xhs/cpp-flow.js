'use strict';
function importChoices(){paste()}
function paste(value=''){
  modal('导入心愿单','<div class="cppPhone cppPaste">'+
    '<div class="cppOfficial"><strong>从 CPP 复制，回到这里粘贴</strong>'+
    '<p>在「想看的展品」复制带摊位号的内容。小工具不能直接选择 Excel 文件，也不能读取剪贴板，请用输入法在下方文本框粘贴。</p></div>'+
    '<div class="cppExcelHelp"><strong>从 Excel 导入心愿单</strong><ol>'+
    '<li>在手机上用 Excel 或 WPS 打开心愿单表格。</li>'+
    '<li>按住一个格子，拖动选中要导入的内容，然后点「复制」。下面三种选法都可以：整张表全部选中；去掉最上面两行（展会名称和「共几件展品」），选剩下的部分；只选其中几行。不管怎么选，都要带上「摊位号」那一列。</li>'+
    '<li>回到这里，点下面的输入框，长按后选「粘贴」。</li>'+
    '<li>点「识别内容」，核对认出来的摊位，再点「确认导入」。</li>'+
    '</ol><p>只复制了几行的话，导入的也只有这几行。想补其余的，可以再复制一次，导入时会自动合并。</p></div>'+
    '<div class="pasteBox"><label class="field">粘贴清单'+
    '<textarea id="raw" rows="6" aria-label="心愿单文字" aria-describedby="pasteStatus" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off" placeholder="点这里，用输入法的剪贴板粘贴。也可每行输入一个摊位号，空格后写作品名。"></textarea></label>'+
    '<div class="pasteInfo"><span id="pasteStatus" role="status" aria-live="polite"></span></div></div>'+
    '<details class="cppTips"><summary>没有表头或无法粘贴？</summary><p>没有表头也可以识别。每行写「摊位号 作品名」，同摊多件请分行写。只写摊位号也能规划路线。键盘没有粘贴入口时，可点「手动添加」。</p></details>'+
    end(button('add','手动添加','btn'),button('parse','识别内容','btn primary'))+'</div>');
  watchWishText(value)
}
