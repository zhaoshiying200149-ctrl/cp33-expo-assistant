'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../cp33-release/src/smart-rank.js');
require('../cp33-release/src/order.js');
const {customRows,arrange}=globalThis.WishOrder;
const gate={x:0,y:0};
const pin=(booth,x,hall,extra={})=>({
  booth,x,y:200,hall,heat:25,pos:{x:x/1120,y:200/840},...extra
});
const codes=rows=>rows.map(g=>g.booth);
const direct=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const west=(a,b)=>a.hall==='肆'&&b.hall==='CPB'||a.hall==='CPB'&&b.hall==='肆';
const peak={peak:true,leg:(a,b)=>({length:direct(a,b)+(west(a,b)?120:0),via:west(a,b)?'detour':''})};
const normal={peak:false,leg:(a,b)=>({length:direct(a,b),via:''})};
const peakCost=(a,b)=>peak.leg(a,b).length;
const length=(origin,rows,cost)=>rows.reduce((s,p,i)=>s+cost(i?rows[i-1]:origin,p),0);
function route(groups,policy,extra={},entry=gate){
  const items=groups.map(g=>({uid:g.booth,booth:g.booth,done:!!g.done,heat:g.heat}));
  const state={items,visitTrail:groups.filter(g=>g.done).map(g=>g.booth),...extra};
  const hand=customRows(state,groups,entry,policy);
  return arrange(hand,groups,entry,'custom').trip;
}
function westStops(extra={}){
  return [pin('a',100,'肆',{done:true}),pin('b',110,'CPB',extra),pin('c',130,'肆')];
}

test('使用最近实际打卡位置，西侧通道关闭后减少一次 4、5 馆间往返',()=>{
  const groups=westStops(),start=groups[0];
  const before=route(groups,normal);
  const after=route(groups,peak);
  assert.deepEqual(codes(before),['b','c']);
  assert.deepEqual(codes(after),['c','b']);
  assert.ok(length(start,after,peakCost)<length(start,before,peakCost));
  assert.deepEqual(codes(route(groups,normal)),codes(before));
});
test('必买、限量或热度更高的摊位不会被普通摊位挤到后面',()=>{
  for(const tag of [{must:true},{urgent:true},{heat:26}]){
    const groups=westStops(tag);
    assert.equal(route(groups,peak)[0].booth,'b');
  }
});
test('合并同点作品，保留原有同坐标热度顺序，手动模式不运行成本计算',()=>{
  const groups=westStops().concat(pin('d',130,'肆',{heat:8}));
  assert.deepEqual(codes(route(groups,peak)),['c','d','b']);
  const manual=['b','c','d'];
  assert.deepEqual(codes(route(groups,{leg:()=>assert.fail('手动模式被重排')},
    {autoRank:false,manualOrder:manual})),manual);
});
test('同距离、不可用距离或无传参保持原排序，入口到首站也按通行成本复查',()=>{
  const groups=westStops().slice(1),entry={x:100,y:200};
  const original=codes(route(groups,undefined,{},entry));
  assert.deepEqual(original,['b','c']);
  for(const value of [Infinity,NaN,5])assert.deepEqual(codes(route(groups,{leg:()=>({length:value})},{},entry)),original);
  const policy={leg:(a,b)=>({length:direct(a,b)+(a===entry&&b===groups[0]?120:0)})};
  assert.deepEqual(codes(route(groups,policy,{},entry)),['c','b']);
});
test('推迟标记不被通行成本覆盖，顺路回访提醒保持首位，所有摊都推迟时仍先离开当前摊',()=>{
  const groups=[...westStops(),pin('d',100,'肆',{deferred:true}),pin('e',80,'肆',{done:true})];
  assert.equal(route(groups,peak,{deferred:['d'],visitTrail:['d','a']}).at(-1).booth,'d');
  const first=route(groups,peak,{deferred:['d'],visitTrail:['d','e','a']})[0];
  assert.equal(first.booth,'d');assert.equal(first.onWay,true);
  const last=route(groups,peak,{deferred:['b','c','d'],visitTrail:['a','e','d']});
  assert.equal(last.at(-1).booth,'d');assert.ok(!last.some(g=>g.onWay));
});
test('窗口受限，长清单不会增加总长度或换馆次数，保留每个摊位',()=>{
  const groups=Array.from({length:450},(_,i)=>pin('B'+i,(i*71)%983,['肆','CPB','叁','壹'][i%4],{y:(i*121)%799}));
  let calls=0;
  const initial=route(groups),after=route(groups,{peak:true,leg:(a,b)=>{calls++;return peak.leg(a,b)}});
  assert.ok(calls>0&&calls<=36*groups.length);
  assert.deepEqual(codes(initial).sort(),codes(after).sort());
  const transitions=(a,b)=>Number(a.hall!==b.hall);
  for(const cost of [peakCost,transitions,(a,b)=>Number(west(a,b))]){
    assert.ok(length(gate,after,cost)<=length(gate,initial,cost)+1e-6);
  }
});
test('常服普票入口到叁、肆、CPB 三馆，高峰按实际绕行复查，仅经西侧绕行一次',()=>{
  const read=name=>require('node:fs').readFileSync(__dirname+'/../cp33-release/src/'+name+'.js','utf8');
  const {Atlas,passageLeg}=Function(read('venue')+'\n'+read('itinerary')+
    '\nconst M=null,start={id:"0"};return {Atlas,passageLeg}')();
  const [,x,y]=Atlas.gates[0],entry={x,y};
  const groups=['叁A55','叁U07','肆L01','CPB02'].map(booth=>{
    const pos=Atlas.locate(booth);
    return {booth,pos,hall:pos.hall,x:pos.x*1120,y:pos.y*840,heat:null};
  });
  const walk=peak=>route(groups,{peak,leg:(a,b)=>passageLeg(a,b,peak)},{},entry);
  const before=walk(false),after=walk(true);
  const via=(a,b)=>Number(passageLeg(a,b,true).via==='detour');
  const cost=(a,b)=>passageLeg(a,b,true).length;
  assert.equal(length(entry,before,via),2);
  assert.equal(length(entry,after,via),1);
  assert.ok(length(entry,after,cost)<length(entry,before,cost));
  assert.deepEqual(codes(walk(false)),codes(before));
});
