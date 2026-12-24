'use strict';
// Run after npm run build:xhs. Only copy verified offline ZIPs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const f=require('./cp33-release/assets/vendor/fflate.js'),out=path.resolve(__dirname,'../outputs');
fs.mkdirSync(out,{recursive:true});
for(const [dir,name] of [['xhs-review','CP33-XHS-Review.zip'],['xhs','CP33-XHS.zip']]){
 const data=fs.readFileSync(path.join(__dirname,dir,'CP33.zip')),entries=f.unzipSync(data);
 for(const [n,bytes] of Object.entries(entries)){
   assert(!n.includes('..')&&!path.isAbsolute(n));
   assert(fs.readFileSync(path.join(__dirname,dir,'dist',n)).equals(bytes),n)
 }
 const html=f.strFromU8(entries['index.html']),js=f.strFromU8(entries['mini.js']),css=f.strFromU8(entries['mini.css']);
 assert(html.includes('id="deleteWishes"')&&js.includes('confirmWipe')&&js.includes('wipeAll')&&js.includes('drag-ghost')&&js.includes('selectstart'));
 assert(css.includes('touch-callout:none')&&css.includes('#wipePanel'));
 assert(!/示例清单|时间规划|上传场地图|requestFullscreen|choosePhoto/.test(html+js));
 assert(!/id="photo"/.test(html));
 assert(js.includes('禁止商用')&&js.includes('事先书面授权'),name+' 缺少禁止商用声明');
 if(dir==='xhs-review')assert(entries['card-codec.js']&&js.includes('非营利声明')&&js.includes('shotFiles'));
 const dest=path.join(out,name);
 fs.writeFileSync(dest,data);
 assert(fs.readFileSync(dest).equals(data));console.log(name,data.length,crypto.createHash('sha256').update(data).digest('hex'));
}
