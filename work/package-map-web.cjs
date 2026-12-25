'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const f=require('./cp33-release/dist/vendor/fflate.js');
const crypto=require('node:crypto');
const posters=['entry','exit','parking','leaving','metro','vendor','vendor-notice'].map(key=>'guide/'+key+'.jpg');
const routeMaps=['vendor-coser-route','vendor-route'].map(key=>'guide/'+key+'.png');
const guides=[...posters,...routeMaps];
const dist=path.join(__dirname,'cp33-release/dist'),dir=path.join(__dirname,'../outputs'),files=Object.create(null);
function visit(folder){
 // Preserve the original Windows archive order on Linux runners as well.
 const entries=fs.readdirSync(path.join(dist,folder),{withFileTypes:true});
 entries.sort((a,b)=>a.name.toLowerCase()<b.name.toLowerCase()?-1:a.name.toLowerCase()>b.name.toLowerCase()?1:0);
 for(const d of entries){
   const name=path.posix.join(folder,d.name);
   assert(!d.name.startsWith('.')&&!d.isSymbolicLink(),name);
   if(d.isDirectory()){visit(name);continue}
   assert(d.isFile()&&(guides.includes(name)||/^(?:vendor\/|bunny\/|mark\.svg$|index\.html$|map-03[45]\.html$|(?:lucide|qrcode)-license\.txt$|sw\.js$|cp33-helper\.zip$|cp33-[a-f0-9]{12}\.(js|css)$)/.test(name)),name);
   files[name]=fs.readFileSync(path.join(dist,name));
 }
}
visit('');
const html=files['index.html'].toString(),sw=files['sw.js'].toString(),build=html.match(/name="cp33-build" content="([a-f0-9]{12})"/)[1];
assert(sw.includes("const BUILD='"+build+"'"));
for(const alias of ['map-034.html','map-035.html'])assert(files[alias].equals(files['index.html'])&&sw.includes(alias),alias);
for(const name of guides){
  const original=fs.readFileSync(path.join(__dirname,'cp33-release/assets',name));
  assert(files[name]&&original.equals(files[name]),'Missing or stale guide: '+name);
  const url=name+'?v='+crypto.createHash('sha256').update(original).digest('hex').slice(0,16);
  assert(sw.includes('./'+url)&&files['cp33-'+build+'.js'].toString().includes(url),'Uncached guide: '+name);
}
for(const suffix of ['.js','.css']){
  const name='cp33-'+build+suffix;
  assert(html.includes(name)&&sw.includes(name)&&files[name].length);
}
assert(files['cp33-helper.zip'].length && files['vendor/fflate.js'].length);
assert.deepEqual(Object.keys(files).filter(k=>k.startsWith('vendor/')).sort(),['vendor/fflate.LICENSE.txt','vendor/fflate.js']);
assert(!html.includes('id="photo"')&&!/CPMap\.|上传场地图|choosePhoto|选择图片或 PDF/.test(files['cp33-'+build+'.js'].toString()));
assert(html.includes('snapUp')&&html.includes('snapDown'));
assert(files['cp33-'+build+'.js'].toString().includes('welcomeTip'));
const client=html+files['cp33-'+build+'.js'].toString()+files['cp33-'+build+'.css'].toString();
assert(!/时间管理|展品库|CP33_PUBLIC|CPDirectoryParse|openDirectory|openLibrary|TimeManager|TimePlan|tmStrip|tmTrial|planForTime|libResults/.test(client),'Unexpected retired tools in client');
assert(client.includes('routeImport')&&client.includes('导入心愿单'),'Missing route import button');
assert(client.includes('pickupTime')&&client.includes('pickupTag')&&!/samplePickup|pickup027-demo-|场取演示/.test(client),'Unexpected pickup build');
const data=f.zipSync(files,{level:7,mtime:new Date(2026,11,22)}),roundTrip=f.unzipSync(data);
assert.deepEqual(Object.keys(roundTrip).sort(),Object.keys(files).sort());
for(const [k,v] of Object.entries(files))assert(v.equals(roundTrip[k]),k);
fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(path.join(dir,'CP33-CloudBase.zip'),data);
console.log({build,verified:Object.keys(files).length,bytes:data.length});
