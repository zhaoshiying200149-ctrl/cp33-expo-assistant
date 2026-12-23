'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),f=require('./cp33-release/dist/vendor/fflate.js');
const out=path.resolve(__dirname,'../outputs'),root=path.resolve(__dirname,'cp33-release/dist'),sub=path.resolve(__dirname,'xhs/CP33.zip'),prod=new URL(process.env.CP33_PUBLIC_URL||'https://cp33-route-inclined-wasp-d5gs75cyr39464f92.webapps.tcloudbase.com/').href;
fs.mkdirSync(out,{recursive:true});
const entries={},mini=f.unzipSync(fs.readFileSync(sub));
function collect(dir){
 for(const i of fs.readdirSync(dir,{withFileTypes:true})){
  const file=path.join(dir,i.name),key=path.relative(root,file).replaceAll('\\','/');
  if(i.isDirectory())collect(file);else if(i.isFile())entries[key]=fs.readFileSync(file);
 }
}
collect(root);
const helper=f.unzipSync(entries['cp33-helper.zip']);
assert(f.strFromU8(helper['transfer.js']).includes(prod));assert.equal(JSON.parse(f.strFromU8(helper['manifest.json'])).version,'1.0.2');
const list=Object.keys(entries);
assert(list.includes('sw.js')&&list.includes('index.html')&&list.includes('vendor/chi_sim.traineddata.gz'));
assert(!list.some(n=>/sync-engine|cloud-account|cloudbase|^\.|\.map$/.test(n)));
for(const [k,v] of [...Object.entries(entries),...Object.entries(helper),...Object.entries(mini)])if(/\.(?:m?js|html|json|css|txt|svg)$/.test(k))assert(!/chatgpt\.site|127\.0\.0\.1:5796|cp33-wish-preview/.test(f.strFromU8(v)),k);
assert(Object.keys(mini).length===13&&mini['index.html']&&mini['mini.js']);
for(const file of [mini['mini.js'],entries[list.find(s=>/^cp33-.*js$/.test(s))]]){
 const js=f.strFromU8(file);
 assert(js.includes('今日行程')&&js.includes('添加休息')&&js.includes('时间规划')&&!js.includes('账号同步')&&!js.includes('手机号登录'));
}
fs.copyFileSync(sub,path.resolve(out,'CP33-XHS.zip'));
fs.copyFileSync(path.resolve(__dirname,'xhs-review/CP33.zip'),path.resolve(out,'CP33-XHS-Review.zip'));
const zip=f.zipSync(entries,{level:7});fs.writeFileSync(path.resolve(out,'CP33-CloudBase.zip'),zip);
const test=f.unzipSync(zip);assert.equal(list.length,Object.keys(test).length);for(const [k,v] of Object.entries(test))assert(Buffer.from(v).equals(entries[k]));
console.log('verified',list.length,zip.length);
const shots={'paste-xhs-390-blank':'粘贴导入','day-xhs-form':'今日行程','day-xhs-slots':'逐摊用时','day-xhs-route':'散场方向'};
for(const [raw,tag] of Object.entries(shots)){
 const picture=path.join(__dirname,'output/playwright',raw+'.png');
 if(fs.existsSync(picture))fs.copyFileSync(picture,path.resolve(out,'CP33-'+tag+'.png'));
}
