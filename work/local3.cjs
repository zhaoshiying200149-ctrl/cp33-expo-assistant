'use strict';
// Rebuild the single-file local preview from the current cp33 directory.
// No credentials, browser storage or personal lists are read while packing.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {deflateRawSync} = require('node:zlib');

const site = path.resolve(__dirname, 'cp33-release/dist');
const output = path.resolve(__dirname, '../outputs/CP33-今日行程本地版.html');
function source(name) {
  if(!name.includes('/')&&/\.(?:css|js|html)$/.test(name))return fs.readFileSync(path.resolve(site,'../src',name));const filename = path.resolve(site,name);
  assert(filename.startsWith(site + path.sep) && fs.lstatSync(filename).isFile(), 'Not a local asset: '+name);
  return fs.readFileSync(filename);
}
const read = name => source(name).toString('utf8').replaceAll('\r\n','\n');
const names = dir => fs.readdirSync(path.join(site, dir)).sort().map(n=>dir+'/'+n);

const images = {};
for (const filename of ['mark.svg', ...names('bunny').filter(f=>f.endsWith('.svg'))]) {
  // Preserve the basename in the URL fragment for Appearance.apply()'s original
  // regular expression. The fragment does not form part of the base64 bytes.
  images[filename] = 'data:image/svg+xml;base64,'+source(filename).toString('base64')+'#/'+filename;
}
const helper = 'data:application/zip;base64,'+source('cp33-helper.zip').toString('base64');
const resources = {};
const scripts = ['pdf.min.js','pdf.worker.min.js','worker.min.js','tesseract-core-lstm.wasm.js','tesseract.min.js'];
const fontFiles = [...names('vendor/cmaps'), ...names('vendor/standard_fonts')];
for(const file of [...scripts.map(n=>'vendor/'+n), ...fontFiles.filter(f=>!f.includes('LICENSE')), 'vendor/chi_sim.traineddata.gz','vendor/eng.traineddata.gz']){
  const bytes = source(file);
  const packed = file.endsWith('.gz') ? bytes : deflateRawSync(bytes, {level:9});
  resources[file.substring('vendor/'.length)] = packed.toString('base64');
}

// The bundled runtime only expands large assets when the associated action
// runs. Blob URLs work under file: and avoid external script/font requests.
function embedded(resources, images) {
  const urls=new Map();
  function bytes(file) {
    if (!Object.hasOwn(resources,file)) throw Error('未找到本地资源 '+file);
    const raw=atob(resources[file]);
    const data=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++) data[i]=raw.charCodeAt(i);
    return file.endsWith('.gz')?data:fflate.inflateSync(data);
  }
  function js(file) {
    if(!urls.has(file)) urls.set(file,URL.createObjectURL(new Blob([bytes(file)], {type:'text/javascript'})));
    return urls.get(file);
  }
  // PDF.js uses these factories on the main thread for non-embedded fonts.
  class CMapReaderFactory {
    async fetch({name}){return {cMapData:bytes('cmaps/'+name+'.bcmap'),isCompressed:true}}
  }
  class StandardFontDataFactory {
    async fetch({filename}){return bytes('standard_fonts/'+filename)}
  }
  function ocrWorker() {
    if(!urls.has('ocr')) {
      // Tesseract 6 uses fetch() inside its dedicated worker for language
      // files. Serve the two built-in models from this worker's private memory.
      // No patches to the main thread or to Tesseract's own code are required.
      function offlineLanguage(models) {
        self.fetch=async function(request) {
          const key=String(request?.url||request).split('/').pop();
          if(!Object.hasOwn(models,key)) throw Error('未打包该识别语言');
          const raw=atob(models[key]);
          const data=new Uint8Array(raw.length);
          for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i);
          return new Response(data,{headers:{'Content-Type':'application/gzip'}});
        };
      }
      const models={};
      for(const lang of ['chi_sim','eng']){
        const name=lang+'.traineddata.gz';
        models[name]=resources[name];
      }
      const code = ['(',offlineLanguage.toString(),')(',JSON.stringify(models),');\n',
        bytes('tesseract-core-lstm.wasm.js'),'\n;\n',bytes('worker.min.js')];
      urls.set('ocr',URL.createObjectURL(new Blob(code,{type:'text/javascript'})));
    }
    return urls.get('ocr');
  }
  return Object.freeze({images, js, ocrWorker, CMapReaderFactory, StandardFontDataFactory});
}
function localJS(name) {
  let code=read(name);
  function change(needle, replacement) {
    const next=code.replace(needle,()=>replacement);
    assert(next!==code, name+': missing '+needle);
    code=next;
  }
  if(name==='offline-ui.js'){change("window.isSecureContext&&'serviceWorker' in navigator&&'caches' in window",'false'); change("if(!hasWorker()){","if(location.protocol==='file:'){state('ready','本地文件已包含地图、识别组件与排序程序。请保存好该文件，CPP 官网需要联网。');return}if(!hasWorker()){");change('出发前用常用浏览器打开一次。离线时请从同一浏览器的收藏重新进入，别清理网站数据。微信有时会拦截断网打开，建议另存图片。','打开同一个文件继续使用。移动文件、清理数据或切换浏览器前，请先在本机备份。');change('CPP 官网及首次加载 PDF、图片识别组件需要联网。已保存的底图可继续查看，导出的图片不会随打卡自动更新。','请另存个人底图。导出的路线图不会随打卡更新。')}
  if(name==='map-reader.js'){
    change(/^\s*if \(location\.protocol==='file:'\) throw new Error\([^\n]+/gm,'');
    change("import(vendor+'pdf.min.js')","import(CPEmbedded33.js('pdf.min.js'))");
    change("workerSrc=vendor+'pdf.worker.min.js'","workerSrc=CPEmbedded33.js('pdf.worker.min.js')");
    change(/cMapUrl:vendor\+'cmaps\/',cMapPacked:true,\s*standardFontDataUrl:vendor\+'standard_fonts\/',/,
        'useWorkerFetch:false,CMapReaderFactory:CPEmbedded33.CMapReaderFactory,StandardFontDataFactory:CPEmbedded33.StandardFontDataFactory,');
    change("el.src=vendor+'tesseract.min.js'","el.src=CPEmbedded33.js('tesseract.min.js')");
    change("workerPath:vendor+'worker.min.js'","workerPath:CPEmbedded33.ocrWorker()");
    change("corePath:vendor+'tesseract-core-lstm.wasm.js',langPath:vendor,","langPath:vendor,");
  }
  if(name==='cloud-account.js') change("import('./vendor/cloudbase.js')","import(CPEmbedded33.js('cloudbase.js'))");
  if(name==='cpp-assistant.js') change('href="./cp33-helper.zip?v=102"','href="'+helper+'"');
  code=code.replace(/(['"])bunny\/\1\s*\+\s*([A-Za-z_$][\w$.]*)\s*\+\s*(['"])\.svg\3/g,
    (_,a,key)=>"CPEmbedded33.images['bunny/'+ "+key+" +'.svg']");
  code=code.replace(/(?:bunny\/[a-z]+|mark)\.svg\b/g,key=>images[key]||key);
  new vm.Script(code,{filename:name});
  assert(!/<\/script\b/i.test(code), 'Unexpected end tag in '+name);
  return '\n<script>\n'+code+'\n</script>';
}
const credits = [
 'lucide-license.txt', 'qrcode-license.txt', ...names('vendor').filter(n=>n.endsWith('.txt')),
 ...fontFiles.filter(n=>n.includes('LICENSE'))
].map(n=>n+'\n'+read(n)).join('\n\n');
let html=read('index.html');
const scriptNames=[];
html=html.replace(/<script\b[^>]*?\bsrc="([^"?]+)[^"]*"[^>]*>\s*<\/script>/gi,(_,name)=>{
  scriptNames.push(name.replace(/^\.\//,''));return '';
});
assert(scriptNames.includes('vendor/fflate.js')&&scriptNames.includes('app.js'),'Missing script declarations');
html=html.replace(/<link rel="stylesheet" href="([^"?]+)[^"]*"\s*\/?>/gi,(_,name)=>'<style>\n'+read(name)+'\n</style>')
  .replace(/\b(src|href)="(?:\.\/)?((?:bunny\/[a-z]+|mark)\.svg)"/gi,(_,attr,n)=>attr+'="'+images[n]+'"')
  .replace(/url\("(bunny\/[a-z]+\.svg)"\)/g,(_,n)=>'url("'+images[n]+'")');
const block='<script type="application/json" id="localNotices">'+JSON.stringify(credits).replaceAll('<','\\u003c')+'</script>\n'+
  '<script>\nconst CPEmbedded33=('+embedded.toString()+')('+JSON.stringify(resources)+','+JSON.stringify(images)+');\n</script>\n'+
  scriptNames.map(localJS).join('\n');
assert(html.includes('</body>'));
assert(!/<script\b[^>]*\bsrc=|<link rel="stylesheet"|<img\b[^>]*\bsrc="(?!data:)/i.test(html),'Non-embedded asset');
html=html.replace('</body>',()=>block+'\n</body>');
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,html,'utf8');
console.log(path.basename(output), fs.statSync(output).size+' bytes', scriptNames.length+' scripts', Object.keys(resources).length+' data files');

