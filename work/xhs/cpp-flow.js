'use strict';
function importChoices(){paste()}
function paste(value=''){
  modal('导入心愿单','<div class="cppPhone cppPaste">'+
    WishShots.entry()+
    '<div class="pasteBox"><label class="field">识别心愿单文字'+
    '<textarea id="raw" rows="6" aria-label="心愿单文字" aria-describedby="pasteStatus" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off" placeholder="点这里，用输入法的剪贴板粘贴。也可每行输入一个摊位号，空格后写作品名。"></textarea></label>'+
    '<div class="pasteInfo"><span id="pasteStatus" role="status" aria-live="polite"></span></div></div>'+
    '<details class="cppTips"><summary>如何从 Excel 或 WPS 导入？</summary><p>复制表头和作品行，保留摊位号列。点输入框，用输入法的剪贴板粘贴，再点「识别文字」核对。可分批导入并选择合并。</p><p>没有表头时，每行写「摊位号 作品名」，同摊多件请分行写。只写摊位号也能规划路线。键盘没有粘贴入口时，可点「手动添加」。</p></details>'+
    end(button('add','手动添加','btn'),button('parse','识别文字','btn primary'))+'</div>');
  watchWishText(value);WishShots.bind()
}
