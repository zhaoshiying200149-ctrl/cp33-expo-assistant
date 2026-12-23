'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const src=k=>fs.readFileSync(path.join(__dirname,'../cp33-release/src',k+'.js'),'utf8');
const defs=src('app').split('const uid=')[1].split('function samples')[0];
const setup=[src('venue'),src('journey'),'const uid='+defs,src('mobile-pack'),src('mobile')].join('\n');
require('../cp33-release/src/order.js');
const fflate=require('../cp33-release/assets/vendor/fflate.js');
const {m,pocketText}=Function('fflate',setup+'\nreturn {m:MobilePack,pocketText}')(fflate);
function demo(){
  const items=['壹B12','壹B12','贰S16','肆Z07','捌A25','捌A25'].map((booth,i)=>({
    uid:'id'+i,booth,title:'样例'+i,done:i<3||i===4,price:i,heat:100-i
  }));
  return {mode:'custom',gate:'0',arrival:'m2',event:'COMICUP 33',pins:{},items,
    manualOrder:items.map(a=>a.uid).reverse(),visitTrail:['贰S16','壹B12'],autoRank:true,followAI:false}
}
test('个人码保留真实打卡顺序和手动、AI、距离排序偏好',()=>{
  for(const autoRank of [true,false,undefined]){
    const state={...demo(),autoRank},before=structuredClone(state);
    const p=m.pack(state);
    assert.deepEqual(state,before);
    assert.deepEqual(p.trail,[2,0]);
    const url=new URL(m.encode(p,'https://example.test/'));
    const next=m.restore(m.decode(url.hash));
    assert.deepEqual(next.visitTrail,state.visitTrail);
    assert.equal(next.autoRank,autoRank);assert.equal(next.followAI,false);
    assert.deepEqual(m.pack(next),p);
  }
});
test('旧个人码不按展品行顺序猜当前位置，忽略已移除的预算和热度策略',()=>{
  const {trail,ai,followAI,...p}=m.pack(demo());
  const next=m.restore({...p,budget:200,strategy:3});
  assert.deepEqual(next.visitTrail,[]);assert.equal(next.autoRank,undefined);
  assert.equal(next.followAI,undefined);
  assert.deepEqual(next.smart,{short:true});assert.equal(next.budget,undefined);
  assert.equal(next.items[0].done,true);assert.equal(next.items[2].price,2);
  assert.equal(m.pack(next).trail,undefined);
});
test('剔除已删除、未逛完或重复的旧位置，拒绝传输文件伪造的进度及偏好',()=>{
  const p=m.pack({...demo(),visitTrail:['壹B12','捌A25','贰S16','壹B12','壹X01','肆Z07']});
  assert.deepEqual(p.trail,[2,0]);
  for(const trail of [[-1],[0,0],[0,1],[9999],[0.1],['1'],[4],[3],[null],null,{},'abc']){
    assert.throws(()=>m.restore({...p,trail}));
  }
  for(const bad of [{ai:1},{ai:null},{followAI:'true'},{followAI:0}])assert.throws(()=>m.restore({...p,...bad}));
});
test('已打卡的离线文字以当前摊位为起点，未打卡时沿用入口，逛完时隐藏位置',()=>{
  const leg={native:true,title:'入场路线',brief:'排队入口'};
  const old={booth:'壹B12',done:true},next={booth:'贰S16',pos:{level:'片区'},items:[{title:'新刊'}]};
  const run=current=>pocketText(leg,null,[next],[old,next],'CP33','距入口由近到远',current);
  assert.match(run(null),/入场路线\n排队入口/);
  assert.match(run(old),/从 壹B12 出发\n1\. 贰S16/);
  assert.doesNotMatch(run(old),/入场路线|入口/);
  const end=pocketText(leg,null,[],[old],'CP33','按热度',old);
  assert.match(end,/全部逛完/);assert.doesNotMatch(end,/壹B12|入口/);
});
test('合并保留本机进度、位置和排序，整体接收才恢复对方位置、进度和偏好',()=>{
  const noop=()=>{},remote=demo(),payload=m.pack(remote);
  for(const replace of [false,true]){
    const local={...demo(),visitTrail:['贰S16'],autoRank:false,followAI:true,mode:'short'};
    local.items[0].done=false;
    local.items.pop();
    const scope={fflate,S:local,M:null,actions:{},window:{},$:()=>({checked:replace}),esc:String,ic:noop,
      button:noop,end:noop,modal:noop,forgetRemoval:noop,close:noop,dismiss:noop,indexMap:noop,
      refresh:noop,save:noop,toast:noop};
    const receive=Function(...Object.keys(scope),setup+'\nreturn data=>{receivePocket(data);actions.acceptPocket();return S}')(...Object.values(scope));
    const next=receive(payload);
    assert.equal(next.items.length,remote.items.length);
    assert.deepEqual(next.visitTrail,replace?['贰S16','壹B12']:['贰S16']);
    assert.equal(next.items[0].done,replace);assert.equal(next.autoRank,replace);
    assert.equal(next.followAI,!replace);
  }
});
