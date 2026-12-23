'use strict';
function importChoices(){paste()}
function paste(value=''){
  modal('导入心愿单','<div class="cppPhone cppPaste">'+
    '<div class="cppOfficial"><strong>从 CPP 复制，回到这里粘贴</strong>'+
    '<p>在「想看的展品」复制带摊位号的内容。已有 Excel？选中单元格，连同表头一起复制。</p></div>'+
    '<div class="pasteBox"><label class="field">粘贴清单'+
    '<textarea id="raw" rows="6" aria-label="心愿单文字" aria-describedby="pasteStatus" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off" placeholder="点这里，用输入法的剪贴板粘贴。也可每行输入一个摊位号，空格后写作品名。"></textarea></label>'+
    '<div class="pasteInfo"><span id="pasteStatus" role="status" aria-live="polite"></span></div></div>'+
    '<details class="cppTips"><summary>没有表头或无法粘贴？</summary><p>每行写「摊位号 作品名」，同摊多件请分行写。只写摊位号也能规划路线。键盘没有粘贴入口时，可点「手动添加」。</p></details>'+
    end(button('add','手动添加','btn'),button('parse','识别内容','btn primary'))+'</div>');
  watchWishText(value)
}
