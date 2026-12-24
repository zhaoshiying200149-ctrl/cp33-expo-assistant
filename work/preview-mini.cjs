'use strict';
// Local browser harness only. Never add the simulated API to a delivery zip.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const out=path.join(__dirname,'../outputs');
const files=require('./cp33-release/dist/vendor/fflate.js').unzipSync(fs.readFileSync(path.join(out,'CP33-XHS-Review.zip')));
const read=n=>Buffer.from(files[n]).toString('utf8');
const icons=Object.fromEntries(Object.keys(files).filter(n=>n.endsWith('.svg')).map(n=>[n,'data:image/svg+xml;base64,'+Buffer.from(files[n]).toString('base64')+'#/'+n]));
function simulate(){
  const prefix='cp33-preview01-mini:';
  window.xhs={launchOptions:{miniToolEnv:{buildVersion:9560010}},miniTool:{
    getStorageInfo:async()=>({keys:Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length))}),
    getStorage:async({key})=>({data:localStorage.getItem(prefix+key)}),
    setStorage:async({key,data})=>{localStorage.setItem(prefix+key,data);return {errMsg:'setStorage:ok'}},
    removeStorage:async({key})=>{localStorage.removeItem(prefix+key);return {errMsg:'removeStorage:ok'}}
  }};
}
const js=read('mini.js').replace(/"bunny\/"\+([\w$]+)\+"\.svg"/g,(_,v)=>'previewIcons["bunny/"+'+v+'+".svg"]').replaceAll('src="bunny/flag.svg"','src="'+icons['bunny/flag.svg']+'"');
const scripts=['const previewIcons='+JSON.stringify(icons)+';('+simulate.toString()+')();',read('card-codec.js'),js];
const css=read('mini.css').replace(/url\(["']?(?:\.\/)?(bunny\/\w+\.svg)["']?\)/g,(_,name)=>'url("'+icons[name]+'")');
const html=read('index.html')
 .replace(/<title>.*?<\/title>/,'<title>逛本地图 · 小红书模拟体验</title>')
 .replace(/\b(src|href)="(?:\.\/)?((?:bunny\/[a-z]+|mark)\.svg)"/gi,(_,attr,n)=>attr+'="'+icons[n]+'"')
 .replace('<link rel="stylesheet" href="./mini.css">',()=>'<style>'+css+'</style>')
 .replace(/<script\b[^>]+src="\.\/(?:mini|card-codec)\.js"[^>]*><\/script>/g,'')
 .replace('</body>',()=>scripts.map(s=>'<script>'+s.replace(/<\/script/gi,'<\\/script')+'</script>').join('\n')+'</body>');
assert(!/<script\b[^>]*\bsrc=|<link rel="stylesheet"|<img\b[^>]*\bsrc="(?!data:)/i.test(html.replace(/<script>[\s\S]*?<\/script>/g,'')));
fs.writeFileSync(path.join(out,'CP33-小红书模拟体验.html'),html);

// Isolate the preview's storage but let the real first-visit flow decide when to show it.
const noticePreview=html.replace('cp33-preview01-mini:','cp33-notice-preview:')
  .replace('逛本地图 · 小红书模拟体验','逛本地图 · 免责声明预览');
fs.writeFileSync(path.join(out,'CP33-免责声明预览.html'),noticePreview);

const assets=path.join(__dirname,'preview-assets');
const data=name=>'data:image/png;base64,'+fs.readFileSync(path.join(assets,name+'.png')).toString('base64');
const pairs=[
 ['首屏能看清 5 个完整摊位','390 × 844 · 同一份 16 摊清单，默认路线页。要看清地图细节，可点右上角「全屏看图」。','GitHub 主分支 · 2 个','融合预览版 · 5 个','main-390','merged-390'],
 ['较小屏幕也能看清 3 个完整摊位','360 × 690 · 同一份 16 摊清单。点「上拉看更多」后，清单可用高度从 297 增至 347 像素。','GitHub 主分支 · 1 个','融合预览版 · 3 个','main-360','merged-360'],
 ['导入前可以选择要去的摊位','小红书模拟版 · 支持 CPP 截图、表格文字和已有心愿单码。原始连摊按一件作品统计。','导入心愿单','选择一个摊位或全部保留','mini-import','mini-linked'],
 ['同摊多件也能选对作品','点标题会高亮当前作品，点铅笔可编辑该件。长清单最后一行的菜单会向上展开。','选中同摊的第二件','最后一行的编辑和删除菜单','web-selected','360-bottom-more']
].map(([t,c,a,b,x,y])=>[t,c,a,b,data(x),data(y)]);
const page=fs.readFileSync(path.join(__dirname,'preview-page.html'),'utf8').replace('/*PAIRS*/[]',()=>JSON.stringify(pairs));
fs.writeFileSync(path.join(out,'融合版体验.html'),page);
console.log('Offline preview, isolated browser storage, screenshots and comparison page ready');

