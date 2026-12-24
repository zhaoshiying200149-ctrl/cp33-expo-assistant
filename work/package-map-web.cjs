'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const f=require('./cp33-release/dist/vendor/fflate.js');
const dist=path.join(__dirname,'cp33-release/dist'),dir=path.join(__dirname,'../outputs'),files=Object.create(null);
function visit(folder){
 for(const d of fs.readdirSync(path.join(dist,folder),{withFileTypes:true})){
   const name=path.posix.join(folder,d.name);
   assert(!d.name.startsWith('.')&&!d.isSymbolicLink(),name);
   if(d.isDirectory()){visit(name);continue}
   assert(d.isFile()&&/^(?:vendor\/|bunny\/|mark\.svg$|index\.html$|(?:lucide|qrcode)-license\.txt$|sw\.js$|cp33-helper\.zip$|cp33-[a-f0-9]{12}\.(js|css)$)/.test(name),name);
   files[name]=fs.readFileSync(path.join(dist,name));
 }
}
visit('');
const html=files['index.html'].toString(),sw=files['sw.js'].toString(),build=html.match(/name="cp33-build" content="([a-f0-9]{12})"/)[1];
assert(sw.includes("const BUILD='"+build+"'"));
for(const suffix of ['.js','.css']){
  const name='cp33-'+build+suffix;
  assert(html.includes(name)&&sw.includes(name)&&files[name].length);
}
assert(files['cp33-helper.zip'].length && files['vendor/fflate.js'].length);
assert.deepEqual(Object.keys(files).filter(k=>k.startsWith('vendor/')).sort(),['vendor/fflate.LICENSE.txt','vendor/fflate.js']);
assert(!html.includes('id="photo"')&&!/CPMap\.|上传场地图|choosePhoto|选择图片或 PDF/.test(files['cp33-'+build+'.js'].toString()));
assert(html.includes('snapUp')&&html.includes('snapDown'));
assert(files['cp33-'+build+'.js'].toString().includes('welcomeTip'));
const data=f.zipSync(files,{level:7}),roundTrip=f.unzipSync(data);
assert.deepEqual(Object.keys(roundTrip).sort(),Object.keys(files).sort());
for(const [k,v] of Object.entries(files))assert(v.equals(roundTrip[k]),k);
fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(path.join(dir,'CP33-CloudBase.zip'),data);
console.log({build,verified:Object.keys(files).length,bytes:data.length});
