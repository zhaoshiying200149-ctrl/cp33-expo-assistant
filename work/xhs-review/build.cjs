'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const compiler=require('esbuild'),fflate=require('../cp33-release/dist/vendor/fflate.js'),acorn=require('acorn');
const base=path.join(__dirname,'../cp33-release'),dist=path.join(__dirname,'dist');
const get=(dir,file)=>fs.readFileSync(path.join(dir,file),'utf8').replace(/\r\n?/g,'\n');
const source=file=>get(path.join(base,'src'),file),own=file=>get(__dirname,file);
const has=(s,what)=>{const pos=s.indexOf(what);if(pos<0)throw Error('Cannot find '+what);return pos};
const cut=(s,from,to,replacement='')=>s.slice(0,has(s,from))+replacement+s.slice(has(s,to));
const until=(s,t)=>s.slice(0,has(s,t));
const from=(s,t)=>s.slice(has(s,t));
const between=(s,t,e)=>until(from(s,t),e);
const skipped=new Set(['mobile-pack.js','mobile.js','qrcode.js','vendor/fflate.js','catalog.js','catalog-parse.js','catalog-data.js']);
const localWords=s=>s.replaceAll('AI 智能排序','本机智能排序').replaceAll('AI 重排','智能重排').replaceAll('撤销 AI 排序','撤销智能排序').replaceAll('AI 排序','智能排序');
function convert(file){
 if(skipped.has(file))return '';
 if(file==='profiles.js'||file==='profiles.css')return own(file);
 if(file==='offline-ui.js')return own('shell.js');
 const s=source(file);
 switch(file){
 case 'app.js':{
   let t=cut(s,'let pendingFile=null;','function installMap(',own('map.js')+'\n');
   t=cut(t,'function mapReport()','const modeNames=');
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
   t=cut(t,'$'+'{seed?(seed.published?',"$"+"{field('code'");
   return t.replace('function edit(id,seed=null)','function edit(id)')
     .replace('item(id)||seed||{}','item(id)||{}')
     .replace(/^\s*if\(seed\)for.*$/m,'')
     .replace(/\.\.\.\(seed\?\{author:seed.*?\}:\{\}\),/,'')
     .replace('seed&&CPIndex.has(S.items,o,booth)||','')
     .replace(/^\s*catalog:\(\)=>openDirectory.*$/m,' privacy:showPrivacy,')
 }
 case 'tree.js':
   return s.replace('CPIndex.matches(w,query)','matchesWish(w,query)')
     .replace('点「导入心愿单」或从展品库选择作品。','点「导入心愿单」粘贴表格或手动添加。')
     .replace("const demo=S.demo&&!route?'示例清单，导入或添加后替换':'';",'const demo=S.demo&&!route?sampleNotice():"";');
 case 'visit.css':
   return cut(s,'.search .openLibrary','@media(max-width:370px)').replace(/^.*(?:openLibrary|\.lib[A-Z]|\.library|#lib[A-Z]).*$/gm,'');
 case 'behavior.js':
   return s.replace(/^\s*\['mobileHome'.*$/m,'').replace("['offline','离线使用','MapPinned'],",'')
     .replace("['guide','使用帮助','CircleHelp']","['guide','使用帮助','CircleHelp'],['privacy','非营利与隐私','Info']").replace("+' · <span data-offline-label>'+esc(OfflineTools.label())+'</span>'",'')
     .replace("['mapInfo','上传场地图'","['mapInfo','选择场地图'")
     .replace('OfflineTools.label()','MiniUI.label()');
 case 'map-reader.js':{
   let t=cut(s,"  const vendor =", "  const digest =");
   t=cut(t,"  function collect(","  async function read(file");
   t=until(t,'  let loading=null;')+'\nroot.CPMap=Object.freeze({read});\n})(window);';
   return t.replace(/^\s*if \(head\.includes\(.*PDF-.*$/m,'')
      .replace('PNG、JPG、WebP 或 PDF 场地图','PNG、JPG 或 WebP 场地图').replaceAll('浏览器','设备')
      .replace('await isKnown(file,img)','await isKnown(file,img).catch(()=>false)').replace('12000000;','5000000;').replace('6000/Math.max','3500/Math.max')
 }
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
const code=[own('compat.js'),own('notice.js')],styles=[];
let html=source('index.html').replace(/<script\b[^>]*?\bsrc="([^"?]+)[^"]*"[^>]*>\s*<\/script>/gi,(_,f)=>{const js=convert(f);if(js)code.push(js);return ''})
 .replace(/<link rel="stylesheet" href="([^"?]+)[^"]*"\s*\/?>/gi,(_,f)=>{styles.push(convert(f));return ''})
 .replace(/<input hidden id="(?:loadPocket|xlsx)".*?>/g,'')
 .replace(/<button class="openLibrary".*?<\/button>/g,'').replace('搜索心愿单和展品库','搜索心愿单')
 .replace('导入 CPP 心愿单、标注场地图','从 Excel 复制心愿单、标注场地图')
 .replace('image/webp,.pdf','image/webp')
 .replace('data-do="offline"','data-do="profiles"')
 .replace('本机保存与离线使用','查看本机记录').replace('检查离线','读取中')
 .replace('<body>','<body>\n<div id="miniLoading" role="status">正在准备场馆图和本机心愿单…</div>')
 .replace('</head>','<link rel="stylesheet" href="./mini.css">\n<script defer src="./mini.js"></script>\n</head>')
 .replace(/\n{3,}/g,'\n');
styles.push(own('safe.css'),own('notice.css'));
html=localWords(html);
assert.ok(code.length>20&&styles.length>12);
let raw=localWords(code.join('\n;\n'));
assert(!/CPIndex|CP33_PUBLIC|catalogRows|openDirectory|openLibrary|展品库|searchPublic|catalog-data|catalog-parse|[Cc]atalog\b|\.library|\.libField|\.libRow/.test(raw+html+styles.join('')),'Library dependency left in package');
assert(!/\bseed\b/.test(convert('app.js')),'A removed entry still depends on a catalog item');
new vm.Script(raw);
const opt={charset:'utf8',minify:true,target:['es2017','chrome61'],legalComments:'none'};
const license=get(path.join(base,'dist'),'lucide-license.txt').trim();
const js='/*\n'+license+'\n*/\n'+compiler.transformSync(raw,{...opt,loader:'js'}).code;
const css=compiler.transformSync(styles.join('\n'),{...opt,loader:'css'}).code;
acorn.parse(js,{ecmaVersion:2017,sourceType:'script'});
const files={'index.html':html,'mini.js':js,'mini.css':css};
for(const file of ['mark.svg',...fs.readdirSync(path.join(base,'dist/bunny')).filter(n=>n.endsWith('.svg')).map(n=>'bunny/'+n)])files[file]=get(path.join(base,'dist'),file);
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

