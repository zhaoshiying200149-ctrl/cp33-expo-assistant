'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const src=name=>fs.readFileSync(path.join(__dirname,'../cp33-release/src',name+'.js'),'utf8');
const defs=src('app').split('const uid=')[1].split('function samples')[0];
const setup=[src('venue'),src('journey'),'const uid='+defs,src('mobile-pack'),src('mobile')].join('\n');
require('../cp33-release/src/order.js');
const fflate=require('../cp33-release/assets/vendor/fflate.js');
const {m,pocketText}=Function('fflate',setup+'\nreturn {m:MobilePack,pocketText}')(fflate);
const booth=['壹B12','贰S16','贰S16','贰S16','肆Z07','捌A25','叁H38'];
function demo(){
 const items=booth.map((booth,i)=>({uid:'id'+i,booth,title:'示例'+i,done:[0,1,4].includes(i)}));
 return {items,event:'COMICUP 33',gate:'0',mode:'short',pins:{},arrival:'m2',
   deferred:['捌A25','贰S16'],visitTrail:['壹B12','捌A25','肆Z07','贰S16']};
}
test('文件及二维码保留稍后顺序、混合打卡轨迹以及部分已逛的同摊作品',()=>{
 const state=demo(),before=structuredClone(state),p=m.pack(state);
 assert.deepEqual(state,before);
 assert.deepEqual(p.later,[5,2]);assert.deepEqual(p.path,[0,5,4,2]);assert.equal(p.trail,undefined);
 const url=new URL(m.encode(p,'https://example.test/'));
 for(const restored of [m.restore(JSON.parse(JSON.stringify(p))),m.restore(m.decode(url.hash))]){
   assert.deepEqual(restored.deferred,state.deferred);
   assert.deepEqual(restored.visitTrail,state.visitTrail);
   assert.deepEqual(restored.items.map(a=>a.done),state.items.map(a=>a.done));
   assert.deepEqual(m.pack(restored),p);
 }
});
test('重新选择入口后保留稍后项，没有打卡记录时不猜位置',()=>{
 const state=demo();state.visitTrail=[];
 const p=m.pack(state),next=m.restore(p);
 assert.deepEqual(next.deferred,state.deferred);
 assert.deepEqual(next.visitTrail,[]);
 assert.equal(p.path,undefined);assert.equal(p.trail,undefined);
});
test('不带稍后项的旧版文件和纯已逛记录仍兼容',()=>{
 const state=demo();state.visitTrail=['肆Z07','壹B12'];
 const p=m.pack(state);
 assert.deepEqual(p.trail,[4,0]);assert.equal(p.path,undefined);
 delete p.later;
 const next=m.restore(p);
 assert.deepEqual(next.deferred,[]);assert.deepEqual(next.visitTrail,state.visitTrail);
 assert.deepEqual(m.pack(next),p);
});
test('本机轨迹删除失效记录，重复推迟只保留最后一次',()=>{
 const p=m.pack({...demo(),deferred:['贰S16','肆Z07','捌A25','叁A09','贰S16'],
   visitTrail:['贰S16','肆Z07','叁H38','捌A25','贰S16','叁A09']});
 assert.deepEqual(p.later,[5,2]);assert.deepEqual(p.path,[4,5,2]);
});
test('拒绝伪造的稍后进度、已逛项、重复摊位及不一致的混合轨迹',()=>{
 const p=m.pack(demo());
 for(const patch of [
   {later:[0]},{later:[1]},{later:[2,3]},{later:[5,5]},{later:null},{later:{}},{later:[]},
   {trail:[4]},{path:[1]},{path:[2,3]},{path:[2,6]},{path:[4]},{path:[]},{path:null},
   ...[-1,9,'2',2.5,null,false].flatMap(x=>[{later:[5,2,x]},{path:[5,x]}])
 ])assert.throws(()=>m.restore({...p,...patch}));
});
test('离线文字从刚打卡的稍后摊位出发，稍后项和待定位项均有标注',()=>{
 const state=demo(),groups=[...new Set(booth)].map(b=>({booth:b,
   items:state.items.filter(a=>a.booth===b),pos:b==='捌A25'?null:{level:'片区'},
   done:['壹B12','肆Z07'].includes(b),deferred:state.deferred.includes(b)}));
 const current=groups[1];
 const t=pocketText({native:true,title:'入场路线'},null,[groups[4],current],groups,'CP33','按距离',current);
 assert.match(t,/从 贰S16 出发\n1\. 叁H38/);
 assert.match(t,/2\. 贰S16 .*稍后再逛/);
 assert.match(t,/待定位 捌A25 .*稍后再逛/);
 assert.doesNotMatch(t,/示例1|入场路线/);
 assert.equal(t.match(/稍后再逛/g).length,2);
});
test('确认界面标明稍后展品，合并保留本机状态，替换接收完整状态',()=>{
 const remote=demo(),p=m.pack(remote),noop=()=>{};
 for(const replace of [true,false]){
   const S={...demo(),visitTrail:['肆Z07'],deferred:['叁H38']};
   let html='';
   const env={S,M:null,fflate,window:{},actions:{},ic:noop,button:noop,end:noop,close:noop,esc:String,
     $:()=>({checked:replace}),modal:(_,content)=>{html=content},forgetRemoval:noop,dismiss:noop,
     indexMap:noop,refresh:noop,save:noop,toast:noop};
   const receive=Function(...Object.keys(env),setup+'\nreturn pack=>{receivePocket(pack);actions.acceptPocket();return S}')(...Object.values(env));
   const next=receive(p);
   assert.match(html,/2 摊稍后再逛/);assert.match(html,/示例1 · 已逛/);assert.match(html,/示例2 · 稍后再逛/);
   assert.match(html,/上次逛到 贰S16/);
   assert.deepEqual(next.deferred,replace?remote.deferred:['叁H38']);
   assert.deepEqual(next.visitTrail,replace?remote.visitTrail:['肆Z07']);
 }
});
