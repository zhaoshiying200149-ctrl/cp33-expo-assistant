'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const compiler=require('esbuild'),fflate=require('../cp33-release/assets/vendor/fflate.js'),acorn=require('acorn');
const base=path.join(__dirname,'../cp33-release'),dist=path.join(__dirname,'dist');
const get=(dir,file)=>fs.readFileSync(path.join(dir,file),'utf8').replace(/\r\n?/g,'\n');
const source=file=>get(path.join(base,'src'),file),own=file=>get(__dirname,file);
const has=(s,what)=>{const pos=s.indexOf(what);if(pos<0)throw Error('Cannot find '+what);return pos};
const cut=(s,from,to,replacement='')=>s.slice(0,has(s,from))+replacement+s.slice(has(s,to));
const until=(s,t)=>s.slice(0,has(s,t));
const from=(s,t)=>s.slice(has(s,t));
const between=(s,t,e)=>until(from(s,t),e);
const skipped=new Set(['mobile-pack.js','mobile.js','qrcode.js','vendor/fflate.js']);
function convert(file){
 if(skipped.has(file))return '';
 if(file==='profiles.js'||file==='profiles.css')return own(file);
 if(file==='offline-ui.js')return own('shell.js');
 const s=source(file);
 switch(file){
 case 'welcome.js':return s.replace('在 CPP「想看的展品」里选好 CP33 和参展日，导出 Excel，再回到这里导入。','在 CPP「想看」列表截下作品名和摊号，点下方按钮导入截图，也可以粘贴文字。');
 case 'wish-delete.js':return s.replace('S={...fresh(),','S={...fresh(),catalogRows:S.catalogRows,');
 case 'app.js':{
   let t=cut(s,'function exportMenu(){','const modeNames=',own('map.js')+'\n');
   t=cut(t,'let nativeMap=false;',"on('exitMap',leaveBigMap);","on('openMap',openBigMap);\n").replace(' releaseNativeMap();','');
   t=until(t,'const cppUrl=')+'\nfunction cpp(){importChoices()}\n';
   t=t.replace(/^\s*cppGuide,cppPaste,parseCPP,.*$/m,'')
    .replace("import:()=>$('xlsx').click(),",'')
    .replace('paste,cpp,share,guide','paste,cpp,guide')
    .replace(/txt:textOut,.*?,png:\(\)=>pngOut/,'txt:showText,png:()=>pngOut')
    .replace(/,ocr,stopScan:.*$/m,',')
    .replace(/^\$\('xlsx'\).*$/m,'')
    .replace(/^document\.addEventListener\('(dragover|drop)'.*$/gm,'')
    .replace(/^\s*const openPaste=.*$/m,'')
    .replace('setupPocket();','')
    .replace('OfflineTools.start();',"MiniUI.start();$('miniLoading').hidden=true;")
    .replace(/^\s*if\(openPaste.*$/m,'')
    .replace(/^\s*download\(new Blob\(.*$/gm,' return str')
    .replace("if(copy===true)return str;","")
    .replace(/^init\(\);$/m,"init().catch(()=>{$('miniLoading').textContent='加载未完成，请退出小工具后重新打开。'})");
   return t
 }
 case 'catalog.js':{
   let t=cut(s,'  const lookup=q=>','  return {matches,filter').replace('fuse,has,lookup,link','fuse,has');
   t=cut(t,'  const storeKey=','  let additions=',"  const read=()=>Array.isArray(S.catalogRows)?S.catalogRows.filter(x=>x?.local===true):[];\n");
   return t.replace(/^\s*const ext=.*$/m,'').replace(/^\s*\$\('libOut'\)\.innerHTML=.*$/m,'')
    .replace(/\$\{ext\(CPIndex[^\n}]+\}/g,'').replace('<span id="libOut"></span>','')
    .replace('localStorage.removeItem(storeKey);','S.catalogRows=[];save();')
    .replace('localStorage.setItem(storeKey,JSON.stringify(merged));','S.catalogRows=merged;save();')
    .replace('已在本机去重保存。','已去重加入展品库。').replace('浏览器存储','本机空间')
 }
 case 'behavior.js':
   return s.replace(/^\s*\['mobileHome'.*$/m,'').replace("['offline','离线使用','MapPinned'],",'')
     .replace("['profiles','本机备份','Save']","['profiles','本机备份','Save']").replace("+' · <span data-offline-label>'+esc(OfflineTools.label())+'</span>'",'')
     .replace('OfflineTools.label()','MiniUI.label()');
 case 'cpp-flow.js':
   return own(file)+'\n'+cut(from(s,'// SHARED_CPP_FLOW'),'// WEB_READ_START','// WEB_READ_END').replace("filename?button('import','重选文件'):","")
 case 'cpp-assistant.js':return from(s,'function importKey(a)');
 case 'read.js':
   return until(s,'  const tag=n=>')+'\nroot.CPPReader=Object.freeze({fromText,fromTable,parseLines,booth,booths,amount,clipboardText});})(window);';
 case 'importer.js':
   return until(s,'  // Decode only the visible sheets').replace('文件损坏或格式不受支持，请从 CPP 重新导出 .xlsx。','表格格式有误，请重新复制。')+'\nroot.CPImport=Object.freeze({paste});})(window);';
 case 'export-map.js':
   return cut(s,'      const img=new Image();img.src=data.source;', '    }catch{error(', "      const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=data.source});\n      return await MiniUI.images(data.sheets.length,'逛本地图 · '+data.label,i=>paint(data,img,i));\n").replace('当前浏览器','当前设备');
 case 'booth-view.js':return s.replace(/^\s*download\(new Blob\(.*$/gm,' return text');
 default:return s
 }
}
const shot=file=>get(path.join(__dirname,'../xhs-review'),file);
const code=[shot('compat.js'),shot('shot-scan.js'),shot('shot-names.js'),shot('shot-flow.js')],styles=[];
let html=source('index.html').replace(/<script\b[^>]*?\bsrc="([^"?]+)[^"]*"[^>]*>\s*<\/script>/gi,(_,f)=>{const js=convert(f);if(js)code.push(js);return ''})
 .replace(/<link rel="stylesheet" href="([^"?]+)[^"]*"\s*\/?>/gi,(_,f)=>{styles.push(convert(f));return ''})
 .replace(/<input hidden id="(?:loadPocket|xlsx)".*?>/g,'')
 .replace('image/webp,.pdf','image/webp')
 .replace('data-do="offline"','data-do="profiles"')
 .replace('本机保存与离线使用','查看本机记录').replace('检查离线','读取中')
 .replace('<body>','<body>\n<div id="miniLoading" role="status">正在准备场馆图和本机心愿单…</div>')
 .replace('</head>','<link rel="stylesheet" href="./mini.css">\n<script defer src="./mini.js"></script>\n</head>')
 .replace(/\n{3,}/g,'\n');
styles.push(own('safe.css'),shot('shot.css'));
styles.push(shot('drawer.css'));
assert.ok(code.length>20&&styles.length>12);
let raw=code.join('\n;\n');
new vm.Script(raw);
const opt={charset:'utf8',minify:true,target:['es2017','chrome61'],legalComments:'none'};
const license=get(path.join(base,'assets'),'lucide-license.txt').trim();
const js='/*\n'+license+'\n*/\n'+compiler.transformSync(raw,{...opt,loader:'js'}).code;
const baselineCss=styles.join('\n').replace(/\/\*[\s\S]*?\*\//g,'').replace(/([^{}]+)\{/g,(all,selector)=>{
 if(!selector.includes(':is('))return all;
 return selector.split(/,(?![^()]*\))/).flatMap(part=>{
   const group=part.match(/:is\(([^()]+)\)/);
   return group?group[1].split(',').map(option=>part.replace(group[0],option.trim())):[part]
 }).join(',')+'{'
});
const css=compiler.transformSync(baselineCss,{...opt,loader:'css'}).code;

acorn.parse(js,{ecmaVersion:2017,sourceType:'script'});
const files={'index.html':html,'mini.js':js,'mini.css':css};
for(const file of ['mark.svg',...fs.readdirSync(path.join(base,'assets/bunny')).filter(n=>n.endsWith('.svg')&&!['train.svg','upload.svg'].includes(n)).map(n=>'bunny/'+n)])files[file]=get(path.join(base,'assets'),file);
for(const f of Object.keys(files)){
 const data=files[f];
 const denied=data.match(/(?:\bfetch\s*\(|XMLHttpRequest|\.clipboard\b|execCommand\(|requestFullscreen\(|serviceWorker|\bcaches\.|importScripts\(|registerProtocolHandler|eval\s*\(|new Function\(|WebAssembly|[a-zA-Z]+\.download\s*=|target=["']_blank|\.tcloudbaseapp\.com|\.chatgpt\.site|(?:src|href)=["'](?:\/|https?:|javascript:)|<iframe|<script>(?!<)|<[^<>]+ on(?:click|change|submit)=)/i);
 if(denied)throw Error(f+' contains '+denied[0]+' at '+denied.index);
 if(f==='index.html'||f==='mini.css')for(const match of data.matchAll(/(?:src=|href=|url\()["']?(?:\.\/)?([^")'\s]+)/gi)){
    const ref=match[1];if(!/^data:/.test(ref)&&!(ref in files))throw Error('Unresolved '+ref)
 }
}
const zipEntries=Object.fromEntries(Object.entries(files).map(([name,data])=>[name,fflate.strToU8(data)]));
const zip=fflate.zipSync(zipEntries,{level:9,mtime:new Date(2026,11,22)});
const entries=fflate.unzipSync(zip);
for(const key in zipEntries)assert.deepStrictEqual(entries[key],zipEntries[key]);
const sizes=Object.values(zipEntries).reduce((total,v)=>total+v.length,0);
assert.ok(sizes<30*1024*1024&&zip.length<10*1024*1024&&Object.keys(entries).length<2000);
fs.mkdirSync(path.join(dist,'bunny'),{recursive:true});for(const f of Object.keys(files))fs.writeFileSync(path.join(dist,f),files[f]);
fs.writeFileSync(path.join(__dirname,'CP33.zip'),zip);
console.log('XHS mini tool',Object.keys(entries).length,'files,',sizes,'raw bytes,',zip.length,'compressed; ES2017 verified.');
// Offline input validation shared with the MiniTool CLI. No requests and no account required.
require('@skillbuilder/minitool-core').inspectMiniToolFile(path.join(__dirname,'CP33.zip'),'pkg').then(data=>{
 assert.equal(data.format,'zip');assert.equal(data.size,zip.length);
 console.log('MiniTool local package inspection passed. SHA256',data.sha256)
}).catch(err=>{console.error(err.message);process.exitCode=1});

