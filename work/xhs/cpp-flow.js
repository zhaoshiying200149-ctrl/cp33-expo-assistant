'use strict';
function importChoices(){paste()}
function paste(value=''){
  modal('导入心愿单','<div class="cppPhone cppPaste">'+
    '<div class="cppOfficial"><strong>从 CPP 复制，回到这里粘贴</strong>'+
    '<p>在「想看的展品」复制带摊位号的内容。小工具不能直接选择 Excel 文件，也不能读取剪贴板，请用输入法在下方文本框粘贴。</p></div>'+
    '<div class="cppExcelHelp"><strong>已有 Excel 心愿单时</strong><ol>'+
    '<li>用浏览器打开发布包里的 <b>CP33-Excel.html</b>，或构建产物 <b>CP33-Excel导入助手.html</b>。</li>'+
    '<li>选择 CPP 导出的 .xlsx、.csv 或 .tsv，核对后点「复制清单」。</li>'+
    '<li>回到本页，点下方输入框，用输入法粘贴，再点「识别内容」和「确认导入」。</li>'+
    '</ol><p>也可以在 Excel 或 WPS 中选中单元格，连同表头一起复制，再回到这里粘贴。</p></div>'+
    '<div class="pasteBox"><label class="field">粘贴清单'+
    '<textarea id="raw" rows="6" aria-label="心愿单文字" aria-describedby="pasteStatus" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off" placeholder="点这里，用输入法的剪贴板粘贴。也可每行输入一个摊位号，空格后写作品名。"></textarea></label>'+
    '<div class="pasteInfo"><span id="pasteStatus" role="status" aria-live="polite"></span></div></div>'+
    '<details class="cppTips"><summary>没有表头或无法粘贴？</summary><p>每行写「摊位号 作品名」，同摊多件请分行写。只写摊位号也能规划路线。键盘没有粘贴入口时，可点「手动添加」。</p></details>'+
    end(button('add','手动添加','btn'),button('parse','识别内容','btn primary'))+'</div>');
  watchWishText(value)
}
