const fs=require('node:fs'),path=require('node:path');
const pic=(key,cap)=>'<figure><figcaption>'+cap+'</figcaption><img alt="'+cap+'" src="data:image/png;base64,'+fs.readFileSync(path.join(__dirname,'mini-390-'+key+'.png')).toString('base64')+'"></figure>';
const guide=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>逛本地图 · 小红书提审说明</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f2f6fa;color:#192d49;font:16px/1.72 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}main{max-width:1000px;padding:30px 24px;margin:auto}
h1,h2,h3,p,figure{margin:0}h1{font-size:clamp(25px,4.8vw,36px);line-height:1.3;letter-spacing:-.5px}h2{font-size:21px;margin:0 0 12px}h3{font-size:15px;color:#1d577e;margin-top:14px}header{padding:10px 0 20px}header span{font-weight:650;color:#097767;letter-spacing:1px}header p{margin-top:12px}
section{background:#fff;border:1px solid #dde7f1;padding:23px 26px;border-radius:20px;margin-bottom:16px}em{font-weight:650;font-style:normal;color:#bf2443;white-space:nowrap}ul,ol{margin:6px 0;padding-left:1.45em}li+li{margin-top:7px}a{color:#165ca6;text-underline-offset:3px}footer,small{color:#50667d;font-size:14px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:15px}img{display:block;width:100%;border-radius:14px;border:1px solid #e0e8f0}figcaption{font-size:14px;font-weight:650;padding:10px 0}figure{min-width:0}pre{white-space:pre-wrap;tab-size:10;font-family:inherit;font-size:15px;line-height:1.65;background:#eef5ff;overflow:auto;margin:8px 0;border-radius:12px;padding:14px;user-select:all}p+p{margin-top:8px}
@media(max-width:660px){main{padding:14px 12px}section{padding:19px 16px}.grid{grid-template-columns:1fr}figure{max-width:330px;margin:auto}header{padding:13px 5px 18px}pre{font-size:13px;tab-size:8}em{white-space:normal;overflow-wrap:anywhere}}
@media print{section{break-inside:avoid}.grid{grid-template-columns:repeat(3,1fr)}main{padding:0}body{font-size:14px;background:white}}
</style></head><body><main>
<header><span>逛本地图　/　CP33</span><h1>小红书小工具提审说明</h1>
<p>上传 <em>CP33-XHS-Review.zip</em> 原包，无需解压或再次打包。Excel 导入助手和本说明均留在本地。网页版与小工具各自保存数据。</p></header>
<section><h2>可填写的介绍</h2>
<h3>工具名称</h3><p>逛本地图 · CP33 逛展助手</p>
<h3>简介</h3><p>免费、非官方的 CP33 逛展助手。多选 CPP 心愿单截图或粘贴表格文字，核对后批量导入并去重。结合摊位热度、距离和必买标记规划顺序，逛完一摊可自动重排。支持安排停留和休息时间。示意图仅定位到馆或片区，通行以现场指引为准。</p>
<h3>隐私与权限用途</h3>
<p>无需另行登录，不要求手机号，不读取精确位置。用户选填的场取时间、场取码和下单手机号随清单在本机保存，文字备份也会包含这些信息。心愿单、路线和进度在本机处理，支持保存的版本可在「更多 → 本机备份」清除数据。用户主动选图导入或保存路线图时才使用相册功能。识别截图后仅保留清单、标题小图和去重特征，不上传截图。拒绝授权仍可用文字导入。</p>
<small>按实际上传页面提供的权限项核对选图、图片保存用途。工具没有调用麦克风、定位或头像昵称接口。请确认发布账号可接收隐私说明中提到的站内私信。</small></section>
<section><h2>预览时怎么试</h2>
<ol><li>点「导入心愿单 → 选择心愿单截图」，选两张有重叠的 CPP 浅色「想看」截图。核对摊号、去重件数，可点「识别作品名」试填文字。检查相似字和标点，点「确认导入」。</li>
<li>也可用 Excel 或 WPS 连表头复制心愿单，在「导入心愿单」用输入法剪贴板粘贴，点「识别文字」，核对后「确认导入」。较长清单可分段复制，每段带表头，保留默认合并选项。</li>
<li>选择入场口，点「路线规划」，勾选「逛完后用智能重排」。点「已逛完」后查看下一站。切换到「心愿单展示」查看打卡状态。</li>
<li>退出再进入，检查进度。试一下选图和保存图片。打开「更多 → 非营利与隐私」查看说明。</li></ol>
<h3>可复制的演示内容</h3><small>取自工具自带示例，仅供测试，不代表真实摊位或作品。</small>
<pre>摊位号\t作品名\t热度
壹B12\t橘子汽水与晴天\t1260
贰S16\t云端往来书\t2860
叁H38\t潮汐来信\t950</pre>
<p>小红书小工具的文件选择器仅支持图片和视频，无法直接选择 .xlsx。平台也限制长按菜单和网页读写剪贴板。请在真机预览确认输入法能粘贴。若设备不支持，可从导入窗口手动添加。</p></section>
<section><h2>操作截图</h2><small>以下为本地手机尺寸模拟，使用演示数据。已完成本地包检查，尚未上传或通过平台审核。</small>
<div class="grid">${pic('paste','01　从表格导入')}${pic('plan','02　规划路线和下一站')}${pic('notice','03　非营利与隐私说明')}</div>
</section><footer>小红书官方文档　<a href="https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-zip">打包验收</a>　<a href="https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-media">文件选择</a>　<a href="https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/unavailable-capabilities">剪贴板限制</a>　<a href="https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/notice-permission-check">权限配置</a></footer>
</main></body></html>`;
const out=path.resolve(__dirname,'../../outputs/CP33-提审说明与截图.html');
fs.writeFileSync(out,guide);
const {chromium}=require('playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{for(const width of [390,1280]){
  const p=await b.newPage({offline:true,viewport:{width,height:844}});await p.goto(require('node:url').pathToFileURL(out).href);
  const ok=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.images].every(i=>i.naturalWidth>0)&&document.querySelector('pre').textContent.includes('\t')&&document.querySelectorAll('img').length===3);
  if(!ok)throw new Error('guide failed '+width);console.log('Guide offline pass',width);await p.close()
 }}finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
