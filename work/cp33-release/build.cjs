'use strict';
// Precompile static files with Node and esbuild 0.25.12. No runtime dependencies.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),esbuild=require('esbuild'),vm=require('node:vm');
const src=path.join(__dirname,'src'),dist=path.join(__dirname,'dist');
// The web app needs compression for wishlists and backups, but no map reader.
const assets=path.join(__dirname,'assets');
// Keep the reference posters and route images byte-for-byte intact. Include their digests
// in the public URLs so an older browser or CDN cache cannot mix releases.
const posters=['entry','exit','parking','leaving','metro','vendor','vendor-notice'].map(key=>'guide/'+key+'.jpg');
const routeMaps=['vendor-coser-route','vendor-route'].map(key=>'guide/'+key+'.png');
const guides=[...posters,...routeMaps];
fs.cpSync(assets,dist,{recursive:true,filter:file=>{
  const rel=path.relative(assets,file).split(path.sep).join('/');
  if(rel.startsWith('guide/'))return guides.includes(rel);
  if(rel.startsWith('vendor/'))return ['vendor/fflate.js','vendor/fflate.LICENSE.txt'].includes(rel);
  return rel!=='bunny/train.svg'&&rel!=='bunny/upload.svg'
}});
// Resolve web-specific files first. The mini tools continue to use src directly.
const web=path.join(__dirname,'web');
const read=file=>fs.readFileSync(path.join(file.startsWith('vendor/')?dist:fs.existsSync(path.join(web,file))?web:src,file),'utf8').replace(/\r\n?/g,'\n');
const write=(file,data)=>fs.writeFileSync(path.join(dist,file),data);
const homepage=new URL(process.env.CP33_PUBLIC_URL||'https://cp33-route-inclined-wasp-d5gs75cyr39464f92.webapps.tcloudbase.com/');
if(homepage.protocol!=='https:'||homepage.search||homepage.hash||!homepage.pathname.endsWith('/'))throw Error('Expected HTTPS site root with a trailing slash');
const fflate=require('./dist/vendor/fflate.js');
const helperDir=path.join(__dirname,'../cpp-helper');
const files=['manifest.json','16.png','32.png','48.png','128.png','popup.css','popup.html','popup.js','read.js','transfer.js','fflate.js','fflate.LICENSE.txt'];
const ext=Object.fromEntries(files.map(name=>[name,fs.readFileSync(path.join(helperDir,name))]));
// The helper reads the same booth codes and CPP layouts as the website.
ext['read.js']=fflate.strToU8(read('read.js'));
const manifest=JSON.parse(fflate.strFromU8(ext['manifest.json']));
ext['manifest.json']=fflate.strToU8(JSON.stringify(manifest,null,2));
const transfer=fflate.strFromU8(ext['transfer.js']).replace(/const homepage='[^']+';/,"const homepage='"+homepage.href+"';");
if(!transfer.includes(homepage.href))throw Error('Assistant homepage not updated');
ext['transfer.js']=fflate.strToU8(transfer);
write('cp33-helper.zip',fflate.zipSync(ext,{level:8,mtime:new Date(2026,11,22)}));
const images={};
for(const f of ['mark.svg',...fs.readdirSync(path.join(dist,'bunny')).filter(n=>n.endsWith('.svg')).map(n=>'bunny/'+n)]){
  images[f]='data:image/svg+xml;base64,'+fs.readFileSync(path.join(dist,f)).toString('base64')+'#/'+f;
}
const embed=s=>s.replace(/(?:bunny\/[a-z]+|mark)\.svg\b/g,k=>images[k]||k);
const linked=name=>fs.readFileSync(path.join(__dirname,'../../fusion',name),'utf8').replace(/\r\n?/g,'\n');
const engine=require('../../fusion/engine.cjs')();
const map=linked('map.js').replace('/* LINKED_MAP_CORE */',()=>engine);
const code=[],styles=[];
const html=embed(read('index.html').replace('<!-- LINKED_CONTROLS -->',()=>linked('controls.html')).replace(/<script\b[^>]*?\bsrc="([^"?]+)[^"]*"[^>]*>\s*<\/script>/gi,(_,file)=>{code.push(read(file));if(file==='app.js')code.push(linked('../community/ui.js'),linked('../community/board-keys.js'),linked('../community/layer.js'),linked('host.js'),map,'init();watchPassages();');return ''})
  .replace(/<link rel="stylesheet" href="([^"?]+)[^"]*"\s*\/?>/gi,(_,file)=>{styles.push(read(file));return ''})).replace(/\n{3,}/g,'\n');
styles.push(linked('map.css'),linked('../community/style.css'));
if(code.length<25||styles.length<10||/<script\b/.test(html))throw Error('Unexpected asset list');
const sample=Object.fromEntries(['map','wish','route'].map(k=>[k,images['bunny/'+k+'.svg']]));
let rawJS='const CP33Look='+JSON.stringify(sample)+';\n'+embed(code.join('\n;\n').replace(/(['"])bunny\/\1\s*\+\s*([A-Za-z_$][\w$.]*)\s*\+\s*(['"])\.svg\3/g,(_,a,key)=>'CP33Look['+key+']'));
const guideUrls=guides.map(name=>{
  const bytes=fs.readFileSync(path.join(assets,name));
  const valid=name.endsWith('.png')?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):bytes.readUInt16BE(0)===0xffd8;
  if(!valid||!rawJS.includes(name))throw Error('Invalid or unused guide: '+name);
  const url=name+'?v='+crypto.createHash('sha256').update(bytes).digest('hex').slice(0,16);
  rawJS=rawJS.replaceAll(name,url);
  return './'+url;
});
new vm.Script(rawJS);
const common={charset:'utf8',minify:true,legalComments:'inline',target:['chrome90','safari15','firefox100']};
// Only the CloudBase package uses the public board endpoint by default.
const boardUrl=process.env.CP33_BOARD_URL||(process.argv.includes('--cloudbase')?"https://inclined-wasp-d5gs75cyr39464f92-1571704865.ap-shanghai.app.tcloudbase.com/cp33-board/api/community/":'');
if(boardUrl){
 const boardEndpoint=new URL(boardUrl);
 if(boardEndpoint.protocol!=='https:'||boardEndpoint.username||boardEndpoint.password||boardEndpoint.search||boardEndpoint.hash||!boardEndpoint.pathname.endsWith('/api/community/'))throw Error('Invalid board API base');
 rawJS='const CP33_BOARD_URL='+JSON.stringify(boardEndpoint.href)+';\n'+rawJS;
}
const js=esbuild.transformSync(rawJS,{...common,loader:'js'}).code;
const css=esbuild.transformSync(embed(styles.join('\n')),{...common,loader:'css'}).code;
const sw=read('worker.template.js').replace('__BOARD__',JSON.stringify(boardUrl?new URL(boardUrl).href:''));
const build=crypto.createHash('sha256').update([js,css,html,sw].join('\n')).digest('hex').slice(0,12);
const script='cp33-'+build+'.js',style='cp33-'+build+'.css';
const worker=sw.replaceAll('__BUILD__',build).replace('__ASSETS__',JSON.stringify(['./'+script,'./'+style,...guideUrls]));
const page=html.replace('</head>','<meta name="cp33-build" content="'+build+'">\n<link rel="stylesheet" href="'+style+'">\n<script defer src="'+script+'"></script>\n</head>');
new vm.Script(js);new vm.Script(worker);
write(script,js);write(style,css);write('index.html',page);write('sw.js',worker);
// A previous worker serves '/' from cache even with a query string.
// Retain existing shared URLs and give users an uncached entry to this release.
for(const alias of ['map-034.html','map-035.html'])write(alias,page);
for(const name of fs.readdirSync(dist))if(/^cp33-[a-f0-9]{12}\.(js|css)$/.test(name)&&![script,style].includes(name))fs.unlinkSync(path.join(dist,name));
console.log({build,scripts:code.length,styles:styles.length,bytes:[page,js,css].map(s=>Buffer.byteLength(s)),gzip:[page,js,css].map(s=>require('node:zlib').gzipSync(s).length)});
