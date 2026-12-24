'use strict';
const profilePrivacyNotice='个人资料信息保存在您的设备，首次发言后，任何访问者都将可以查看您填写的全部信息。请注意个人信息安全。如引发任何争议相关内容，本工具概不负责。';
function routeDisclaimer(standalone=false){
  return (standalone?'':'<h3>免责声明</h3>')+
    '<section class="routeNotice'+(standalone?' routeNoticeFull':'')+'">'+
    '<p>本工具由同好制作，希望能帮大家逛展时少绕路、少漏摊。</p>'+
    '<div class="routeCaution"><strong>'+ic('MapPinned')+'地图和路线建议仅供参考</strong>'+
    '<p>本工具不保证能排上队或买到心仪的本子。请以主办方和摊主的现场安排为准。</p></div>'+
    '<p>如因现场限流、截队、售罄等情况未能排上队、错过摊位或没买到本子，本工具不承担相应责任。</p>'+
    '<div class="routeTerms"><p><strong>个人信息安全</strong>'+esc(profilePrivacyNotice)+'</p>'+
    '<p><strong>禁止商用</strong>本工具供个人免费使用。未经权利人事先书面授权，不得将本工具或其代码用于转售、换皮牟利、广告变现等商业用途。</p>'+
    '<p class="routeSign">感谢理解，祝大家逛展顺利！</p></div></section>';
}

function showDisclaimer(){
  modal('免责声明',routeDisclaimer(true)+end(button('acceptNotice','我知道了','btn primary noticeConfirm')));
  const heading=$('dtitle');
  heading.classList.add('noticeTitle');
  heading.insertAdjacentHTML('afterbegin',ic('ShieldCheck'));
  heading.tabIndex=-1;
  heading.focus();
}

async function acceptNotice(){
  const confirm=$('inner').querySelector('.noticeConfirm');
  if(!confirm||confirm.disabled)return;
  confirm.disabled=true;
  let saved=false;
  try{saved=await Profiles.acceptNotice()}catch{}
  if(confirm.isConnected&&$('dlg').open)close();
  if(!saved)toast('本机未能保存确认，下次打开可能再次提示')
}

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
      button('disclaimer','免责声明','link','ShieldCheck')+
    '</div>');
  $('imports').setAttribute('aria-describedby','welcomeTip')
}
