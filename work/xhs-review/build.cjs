'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const compiler=require('esbuild'),fflate=require('../cp33-release/assets/vendor/fflate.js'),acorn=require('acorn');
const base=path.join(__dirname,'../cp33-release'),dist=path.join(__dirname,'dist');
const wishBuild=require('./import-build.cjs');
const linked=require('./linked-build.cjs');
const get=(dir,file)=>fs.readFileSync(path.join(dir,file),'utf8').replace(/\r\n?/g,'\n');
const source=file=>get(path.join(base,'src'),file),own=file=>get(__dirname,file);
const has=(s,what)=>{const pos=s.indexOf(what);if(pos<0)throw Error('Cannot find '+what);return pos};
const cut=(s,from,to,replacement='')=>s.slice(0,has(s,from))+replacement+s.slice(has(s,to));
const until=(s,t)=>s.slice(0,has(s,t));
const from=(s,t)=>s.slice(has(s,t));
const between=(s,t,e)=>until(from(s,t),e);
const skipped=new Set(['mobile-pack.js','mobile.js','qrcode.js','vendor/fflate.js','catalog.js','catalog-parse.js','catalog-data.js','map-reader.js']);
const localWords=s=>s.replaceAll('AI 智能排序','本机智能排序').replaceAll('AI 重排','智能重排').replaceAll('撤销 AI 排序','撤销智能排序').replaceAll('AI 排序','智能排序')
 .replaceAll('待定位','未匹配馆区').replaceAll('按摊位号定位','按摊位号查看').replaceAll('按路线定位摊位','按路线查看摊位')
 .replaceAll('清除进度和手动标记','清除进度');
function convert(file){
 if(skipped.has(file))return '';
 if(file==='profiles.js'||file==='profiles.css')return own(file);
 if(file==='offline-ui.js')return own('shell.js');
 const s=source(file);
 switch(file){
 case 'views.css':return s.replace('.boothView #customPos,','').replace('.boothView #toolGrid [data-do=customPos],','');
 case 'order.js':
   return s.replace('function current(state,groups) {','function current(state,groups) {\n    if(state.fromStart)return null;');
 case 'marker-layout.js':
   // Keep the chosen point anchored. Adjacent booth markers can move instead.
   return s.replace("const priority=pin&&has('active')?","const priority=has('ownStart')?-1:pin&&has('active')?")
     .replace('const placed=occupied.filter(close),fixed=reserve.filter(close);','const placed=occupied.filter(close),fixed=item.priority===-1?[]:reserve.filter(close);');
 case 'venue.js':return wishBuild.venue(s);
 case 'passages.js':return s.replace("!known?'自定义底图无法核验通道，请看现场指引':",'');
 case 'passage-ui.js':
   return s.replace("=>'<label>'+title+'<span class=\"dpNumber\">","=>'<label class=\"minuteField\">'+title+'<span class=\"dpNumber\">");
 case 'passage.css':
   return s.replace('label:has(.dpNumber)','label.minuteField').replace(/^#stage:has\(#pick.*$/m,'');
 case 'welcome.js':return s.replace('在 CPP「想看的展品」里选好 CP33 和参展日，导出 Excel，再回到这里导入。','在 CPP「想看」列表截下作品名和摊号，点下方按钮导入截图，也可以粘贴文字。').replace("button('catalog','从展品库挑选','link','Search')","button('privacy','非营利与隐私说明','link','Info')");
 case 'app.js':{
   let t=cut(s,'function setGate(id){','function resetFilter(');
   t=cut(t,'// Earlier versions let people keep a floor plan','const modeNames=',own('map.js')+'\n');
   t=cut(t,'function indexMap(){\n W=M','function calc(){');
   t=cut(t,'function place(b){','const touches=new Map();');
   t=cut(t," $('entry').innerHTML=",' for(const k of Object.keys(modeNames))');
   t=cut(t,'let nativeMap=false;',"on('exitMap',leaveBigMap);","on('openMap',openBigMap);\n").replace(' releaseNativeMap();','');
   t=until(t,'const cppUrl=')+'\nfunction cpp(){importChoices()}\n';
   t=t.replace(/^\s*cppGuide,cppPaste,parseCPP,.*$/m,'')
    .replace("import:()=>$('xlsx').click(),",'')
    .replace('paste,cpp,share,guide','paste,cpp,guide')
    .replace(/txt:textOut,.*?,png:\(\)=>pngOut/,'txt:showText,png:()=>pngOut')
    .replace(/,upload:\(\)=>\$\('photo'\).*$/m,',')
    .replace(/^ defaultMap:.*$/m,'')
    .replace(/^\$\('(?:xlsx|photo|entry)'\).*$/gm,'')
    .replace('labels=new Map(),','')
    .replace('S=fresh(),M=null','S=fresh()')
    .replace('function save(mapChange=false)','function save()')
    .replace('Profiles.save(S,M,mapChange)','Profiles.save(S)')
    .replace('pin:S.pins[a.booth],','')
    .replace(/^ if\(deletion\.pin.*$/m,'')
    .replace(/^   S\.pins=!isNew.*$/m,'')
    .replace("if(!g.pos){place(b);return}","if(!g.pos){edit((g.items.find(a=>!a.done)||g.items[0]).uid);return}")
    .replace('pending=groups.filter(g=>!g.done&&!g.pos);',"pending=groups.filter(g=>!g.done&&!g.pos);if(!pending.length&&S.filter==='pending')S.filter='all';")
    .replace('start=entrances.find(h=>h.id===S.gate)','start=chosenGate()')
    .replace(/S\.visitTrail=(?:S\.visitTrail|\(S\.visitTrail\|\|\[\]\))\.filter\(b=>b!==booth\)\.concat\(booth\);/g,'S.fromStart=false;$&')
    .replace(/correctGate:\(\)=>\{close\(\);place\(\)\},/,'')
    .replace(',place,dismiss,',',dismiss,')
    .replace(/^ placeStart:.*$/m," start:()=>{if(start){center(start.x*W,start.y*H);toast('当前起点为'+start.name)}else toggleGate(true)},")
    .replace('fit:()=>{dismiss();fit(true);draw()}','fit:()=>{if(!pick)dismiss();fit(true);draw()}')
    .replace('if(!only&&!here&&start){',"if(!here&&start&&(!only||start.id==='own'&&!S.boothsOnly)){")
    .replace('class="gate active '+ '$'+'{start.x', 'class="gate active '+ '$'+"{start.id==='own'?'ownStart ':''}"+'$'+'{start.x')
    .replace("$"+"{tool('place','校正位置','MapPin',b)}",'')
    .replace('，点摊位号可手动定位','，未匹配馆区，请核对摊位号')
    .replace('标记入口后可按距离排序','选择入场口后可按距离排序')
    .replace('还有摊位待定位','还有摊号待核对')
    .replace('清除本机的展品和标点','清除本机的心愿单和进度')
    .replace('if(loaded){S=loaded.state;M=loaded.map}','if(loaded)S=loaded.state;')
    .replace(/^document\.addEventListener\('(dragover|drop)'.*$/gm,'')
    .replace(/^\s*const openPaste=.*$/m,'')
    .replace('setupPocket();','')
    .replace('OfflineTools.start();',"MiniUI.start();$('miniLoading').hidden=true;")
    .replace(/^\s*if\(openPaste.*$/m,'')
    .replace(/^\s*download\(new Blob\(.*$/gm,' return str')
    .replace("if(copy===true)return str;","")
    .replace(/^init\(\);$/m,"init().catch(()=>{$('miniLoading').hidden=false;$('miniLoading').textContent='逛本地图加载未完成，请退出小工具后重新打开。'})");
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
     .replace('<span class="tag pending">待定位','<span class="tag pending">核对摊号')
     .replace(/^    if\(g\.pos\.level==='识别待核'.*$/m,'')
     .replace("pending.length+' 摊待定位','link','MapPin'","pending.length+' 个摊号待核对','link','Pencil'")
     .replace('点「导入心愿单」或从展品库选择作品。','点「导入心愿单」选择截图或识别文字。')
     .replace("const demo=S.demo&&!route?'示例清单，导入或添加后替换':'';",'const demo=S.demo&&!route?sampleNotice():"";');
 case 'visit.css':
   return cut(s,'.search .openLibrary','@media(max-width:370px)').replace(/^.*(?:openLibrary|\.lib[A-Z]|\.library|#lib[A-Z]).*$/gm,'');
 case 'behavior.js':
   return s.replace(/^\s*\['mobileHome'.*$/m,'').replace("['offline','离线使用','MapPinned'],",'')
     .replace("['guide','使用帮助','CircleHelp']","['guide','使用帮助','CircleHelp'],['privacy','非营利与隐私','Info']").replace("+' · <span data-offline-label>'+esc(OfflineTools.label())+'</span>'",'')
     .replace(/^    \.\.\.\(M\?.*$/m,'')
     .replace(/^    action\('todo'.*$/m,'')
     .replace(/^  \$\('mapInfo'\)\.innerHTML=.*$/m,"  $('mapInfo').innerHTML=ic('Layers')+'<span>场馆示意图</span><small>仅显示馆或片区</small>';")
     .replace(/:!start\?button\('placeStart'.*$/m,':')
     .replace("pending.length+' 个摊位待定位','btn','MapPin'","'核对剩余 '+pending.length+' 个摊号','btn','Pencil'")
     .replace("first.pos?.level==='手动'?'手动标记':",'')
     .replace("toast('请先点摊位号，在地图上标记位置');resetFilter('pending');","toast('无法匹配馆区，请点摊位号核对。');resetFilter('all');")
     .replace('const gate=entrances.find(h=>h.id===S.gate);','const gate=chosenGate();')
     .replace("const selected=id===S.gate&&!start?.booth;", "const selected=(id==='pick'?'own':id)===start?.id;")
     .replace(/  \$\('gateOptions'\)\.innerHTML=.*\n    .*ownGate.*$/m,"  $('gateOptions').innerHTML=option('pick','在图上选起点',start?.id==='own'?'点此重选':'已在场内')+entrances.map(g=>option(g.id,Journey.tickets[g.id],dirs[Number(g.id)]+'入口')).join('');el.scrollTop=0;")
     .replace('OfflineTools.label()','MiniUI.label()');
 case 'itinerary.js':
   return s.replace("here?'定位当前摊位':start?'定位入口':'标记入口'","here?'查看当前摊位':'查看起点'")
     .replace('入口待标记','未选入口').replace('请先标记入场口','请先选择入场口')
     .replace('还有摊位待定位','剩余摊位未匹配馆区');
 case 'interactions.css':
   return s.replaceAll(',.toolOptions [data-do=mapInfo]','').replace(/^.*(?:\.ownGate|bunny\/upload\.svg).*$/gm,'');
 case 'cpp-flow.js':
   return own('card-import.js')+'\n'+own(file)+'\n'+wishBuild.paste(cut(from(s,'// SHARED_CPP_FLOW'),'// WEB_READ_START','// WEB_READ_END'))
     .replace("filename?button('import','重选文件'):","")
     .replace('只在本机识别，确认后才会加入清单。','确认后才会加入心愿单。')
     .replace('请先粘贴心愿单。','请用输入法的剪贴板插入文字，或选择心愿单截图。')
 case 'cpp-assistant.js':return from(s,'function importKey(a)');
 case 'read.js':
   return until(s,'  const tag=n=>')+'\nroot.CPPReader=Object.freeze({fromText,fromTable,parseLines,booth,booths,canonicalCode,needsCompanyPrefix,amount,clipboardText});})(window);';
 case 'importer.js':
   return until(s,'  // Decode only the visible sheets').replace('文件损坏或格式不受支持，请从 CPP 重新导出 .xlsx。','表格格式有误，请重新复制。')+'\nroot.CPImport=Object.freeze({paste});})(window);';
 case 'export-map.js':
   return cut(s,'      const img=new Image();img.src=data.source;', '    }catch{error(', "      const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=data.source});\n      return await MiniUI.images(data.sheets.length,'逛本地图 · '+data.label,i=>paint(data,img,i));\n").replace('当前浏览器','当前设备');
 case 'booth-view.js':return s.replace(/^\s*download\(new Blob\(.*$/gm,' return text');
 default:return s
 }
}
const code=['compat.js','notice.js','paste-fields.js','shot-scan.js','shot-names.js','shot-fields.js','shot-labels.js','shot-flow.js'].map(own),styles=[];
let html=source('index.html').replace(/<script\b[^>]*?\bsrc="([^"?]+)[^"]*"[^>]*>\s*<\/script>/gi,(_,f)=>{const js=linked.patch(f,convert(f));if(js)code.push(js);return ''})
 .replace(/<link rel="stylesheet" href="([^"?]+)[^"]*"\s*\/?>/gi,(_,f)=>{styles.push(convert(f));return ''})
 .replace(/<input hidden id="(?:loadPocket|xlsx|photo)".*?>/g,'')
 .replace(/<select hidden id="entry".*?<\/select>/,'')
 .replace('<div id="pick" hidden></div>','<div id="pick" role="status" hidden>轻点地图选择起点<button type="button" data-do="dismiss">取消</button></div>')
 .replace(/<button class="openLibrary".*?<\/button>/g,'').replace('搜索心愿单和展品库','搜索心愿单')
 .replace('导入 CPP 心愿单、标注场地图','导入 CPP 心愿单')
 .replace('data-do="offline"','data-do="profiles"')
 .replace('本机保存与离线使用','查看本机记录').replace('检查离线','读取中')
 .replace('<body>','<body>\n<div id="miniLoading" role="status"><div><img src="./mark.svg" width="40" height="40" alt=""><strong>逛本地图</strong><p>导入 CPP 心愿单，规划场馆内路线</p><span>正在读取本机清单和场馆图…</span><small>如长时间未打开，请退出小工具后重试。</small></div></div>')
 .replace('</head>','<link rel="stylesheet" href="./mini.css">\n<script defer src="./mini.js"></script>\n<script async src="./card-codec.js"></script>\n</head>')
 .replace(/\n{3,}/g,'\n');
styles.push(own('safe.css'),own('notice.css'),own('shot.css'));
html=localWords(html);
styles.push(own('drawer.css'));
html=linked.html(html);
styles.push(linked.css(),own('linked.css'));
code.push(own('linked-host.js'),linked.map());
assert.ok(code.length>20&&styles.length>12);
let raw=localWords(code.join('\n;\n'));
assert(raw.includes('WishPaste.read(text)')&&raw.includes('function canonicalCode(value)'));
assert(!/CPIndex|CP33_PUBLIC|catalogRows|openDirectory|openLibrary|展品库|searchPublic|catalog-data|catalog-parse|[Cc]atalog\b|\.library|\.libField|\.libRow/.test(raw+html+styles.join('')),'Library dependency left in package');
assert(!/\bseed\b/.test(convert('app.js')),'A removed entry still depends on a catalog item');
const retired=(raw+html+styles.join('')).match(/场地图|(?<!湖)底图|待定位|手动定位|手动标记|标记入口|校正位置|识别待核|CPMap\.|mapMenu|installMap|readMap\(|\$\('(?:photo|entry)'\)|placeStart|choosePhoto|firstPin|customPos|correctGate|defaultMap:|data-do=mapInfo|geolocation|getLocation\s*\(/);
assert(!retired,'Unexpected custom map dependency: '+retired?.[0]);
assert(raw.includes('在图上选起点')&&raw.includes('if(host.isPicking()){pickHere(')&&raw.includes('if(state.fromStart)return null;')&&(raw.match(/S.fromStart=false;/g)||[]).length===2,'Start picker needs gate, pointer and visit handlers');
assert(!/localStorage|sessionStorage|indexedDB|target="_blank"|摊主入口|摊主 COSER/.test(raw+html),'No external or obsolete map hooks');
new vm.Script(raw);
const opt={charset:'utf8',minify:true,target:['es2017','chrome61'],legalComments:'none'};
const license=get(path.join(base,'assets'),'lucide-license.txt').trim();
const js='/*\n'+license+'\n*/\n'+compiler.transformSync(raw,{...opt,loader:'js'}).code;
// Expand only simple :is lists used by the map and appearance selectors. Older
// WebViews otherwise discard the entire selector list, including pin offsets.
// Remove comments before expanding selector lists. Commas inside a comment
// otherwise break the .gate selector and the browser discards pin offsets.
const baselineCss=styles.join('\n').replace(/\/\*[\s\S]*?\*\//g,'').replace(/([^{}]+)\{/g,(all,selector)=>{
 if(!selector.includes(':is('))return all;
 return selector.split(/,(?![^()]*\))/).flatMap(part=>{
   const group=part.match(/:is\(([^()]+)\)/);
   return group?group[1].split(',').map(option=>part.replace(group[0],option.trim())):[part]
 }).join(',')+'{'
});
const css=compiler.transformSync(baselineCss,{...opt,loader:'css'}).code;
assert(css.includes('#stage #pins .pin,#stage #pins .gate{transform:')&&!css.includes('*/'));
assert(!css.includes(':is(')&&css.includes('#stage #pins .pin>span')&&!raw.includes('时间规划'));
acorn.parse(js,{ecmaVersion:2017,sourceType:'script'});
const files={'index.html':html,'mini.js':js,'mini.css':css,'card-codec.js':own('card-codec.js')};
acorn.parse(files['card-codec.js'],{ecmaVersion:2017,sourceType:'script'});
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
assert.ok(sizes<5*1024*1024&&zip.length<2*1024*1024&&Object.keys(entries).length<2000);
fs.mkdirSync(path.join(dist,'bunny'),{recursive:true});for(const f of Object.keys(files))fs.writeFileSync(path.join(dist,f),files[f]);
fs.writeFileSync(path.join(__dirname,'CP33.zip'),zip);
console.log('XHS mini tool',Object.keys(entries).length,'files,',sizes,'raw bytes,',zip.length,'compressed; ES2017 verified.');
// Offline input validation shared with the MiniTool CLI. No requests and no account required.
require('@skillbuilder/minitool-core').inspectMiniToolFile(path.join(__dirname,'CP33.zip'),'pkg').then(data=>{
 assert.equal(data.format,'zip');assert.equal(data.size,zip.length);
 console.log('MiniTool local package inspection passed. SHA256',data.sha256)
}).catch(err=>{console.error(err.message);process.exitCode=1});

