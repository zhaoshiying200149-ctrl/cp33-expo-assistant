'use strict';
// Search derives only from the user's own wishes. No public catalogue is loaded.
function matchesWish(row,q){
 const compact=s=>String(s??'').normalize('NFKC').toLowerCase().trim().replace(/[\s\u200b]/g,'');
 const data=[row.title,row.booth,row.boothName,row.circle,row.author,row.original,row.event,row.type,row.day,row.heat].map(compact);
 const location=key(row.booth);
 return String(q).trim().split(/\s+/).every(part=>{
  const tried=compact(part).replace(/^热度[:：]?/,'').replace(/^(\d+),(\d{3})$/,'$1$2');
  return data.some(v=>v.includes(tried))||location.includes(key(tried))||tried==='cp33'&&!!row.event
 })
}
function noticeBody(){
 return '<section class="privacyNote">'+
  '<div class="noticeLead"><strong>非营利声明</strong><p>逛本地图是同好自制的非官方逛展助手，免费使用，不以盈利为目的，不含广告或付费服务。与 CP33 主办方及 CPP 平台无官方合作或授权关系。</p></div>'+
  routeDisclaimer()+
  '<h3>使用范围</h3><p>内置地图显示展馆、街道和摊位，路线仅供参考。通行请遵循工作人员指引。请使用你有权使用的资料。</p>'+
  '<h3>隐私说明</h3><p>无需另行注册。小工具不要求手机号、CPP 账号、密码或精确位置，也不会自动读取剪贴板。只粘贴要导入的表格内容，请勿包含联系方式、订单号等无关信息。</p>'+
  '<h4>在本机处理哪些内容</h4><p>你粘贴或手填的摊号、作品、社团、价格、热度等用于生成心愿单。清单、入场选择、自选起点、路线偏好及打卡状态用于排序和恢复进度。起点只记录你在示意图上点选的位置，不读取手机地理位置。清单与路线由本机处理，不会发送给制作者，不与网页同步。</p>'+
  '<h4>场取信息</h4><p>你可以在编辑摊位时选填场取时间、场取码和下单手机号，方便现场核对。它们随清单保存在本机，也会写入文字备份，请勿转发。关闭场取并保存摊位即可移除该展品的场取信息。</p>'+
  '<h4>设备与图片</h4><p>读取客户端版本和窗口安全区用于兼容显示及本机保存。仅在你主动选图或保存时使用系统相册。截图在本机识别，确认导入后只保存清单信息、标题缩略图及用于去重的字形特征，不保存整张原图。请只选 CPP 展品详情或心愿单，避开私人信息。已有心愿单码也可在本机识别。拒绝授权后仍可文字导入、手动添加和规划路线。</p>'+
  '<h4>保存多久，怎么删除</h4><p>支持本机保存时，记录会保留到你主动清除或平台、系统清理数据为止。你可以在心愿单编辑或移除展品，也可以进入「更多 → 本机备份 → 清除本机数据（当天）」删除工具内记录。剪贴板历史、相册图片和另存的文字备份需单独清除。</p>'+
  '<h4>联系与反馈</h4><p>如需纠错、反馈隐私或权利问题，请通过小红书站内私信联系发布本工具的创作者。小红书客户端本身的数据处理适用平台隐私规则。</p></section>'
}
function showPrivacy(){
 const fromMore=!!document.querySelector('#dlg[open] .toolOptions');
 modal('非营利与隐私说明',noticeBody()+end(fromMore?button('more','返回更多'):'',button('close','知道了','btn primary')))
}
