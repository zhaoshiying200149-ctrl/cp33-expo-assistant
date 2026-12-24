'use strict';
// Leave the existing #imports button in place. Its file chooser and the
// delegated quick actions are shared with the populated wishlist.
function updateWelcome(){
  const empty=S.items.length===0;
  document.documentElement.classList.toggle('welcome',empty);
  const intro=$('welcomeIntro');
  if(!empty){
    if(intro){
      intro.remove();
      $('welcomeWays').remove();
      $('imports').removeAttribute('aria-describedby')
    }
    return
  }
  if(intro)return;
  const row=$('imports').parentElement;
  row.insertAdjacentHTML('beforebegin',
    '<div id="welcomeIntro">'+
      '<svg class="welcomeMap" viewBox="0 0 136 80" aria-hidden="true" focusable="false">'+
        '<path d="M18 26 55 15 83 26 119 15 126 62 87 75 52 63 10 74Z" fill="#edf5ff"/>'+
        '<path d="M55 15 83 26 87 75 52 63Z" fill="#dceaff"/>'+
        '<path d="M13 57 53 45 86 56 123 44M30 23 24 70M107 20 111 67" stroke="white" stroke-width="4" fill="none"/>'+
        '<path d="M30 53 Q54 23 65 47 T99 42" stroke="#1469d8" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-dasharray="4 6"/>'+
        '<circle cx="30" cy="53" r="7" fill="#078072" stroke="white" stroke-width="3"/>'+
        '<path d="M98 43C94 38 81 27 81 18a17 17 0 1 1 34 0c0 9-13 20-17 25Z" fill="#ed425f"/>'+
        '<path d="M98 26c-2-2-9-6-9-11a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 5-7 9-9 11Z" fill="white"/>'+
      '</svg>'+
      '<h2>想逛哪些摊位？</h2>'+
      '<p id="welcomeTip">在 CPP「想看的展品」里选好 CP33 和参展日，导出 Excel，再回到这里导入。</p>'+
    '</div>');
  row.insertAdjacentHTML('afterend',
    '<div id="welcomeWays">'+
      button('paste','直接粘贴','btn','ClipboardPaste')+
      button('add','手动添加','btn','Plus')+
      button('catalog','从展品库挑选','link','Search')+
    '</div>');
  $('imports').setAttribute('aria-describedby','welcomeTip')
}
