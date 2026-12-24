'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('../cp33-release/src/smart-rank.js');
require('../cp33-release/src/route-engine.js');
require('../cp33-release/src/order.js');
const Passages=require('../cp33-release/src/passages.js');
const {arrange,customRows}=globalThis.WishOrder;
// Passages.make asks the page for exit guidance; the tests only read the slots.
globalThis.exitGuidance=()=>null;
const entry={id:'0',x:0,y:0};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const leg=(a,b)=>({length:dist(a,b),via:'direct'});
// Booth groups on a straight line from the entry; the pickup ones skip the queue order.
const stop=(booth,x,y,extra={})=>({booth,x,y,hall:'壹',heat:50,pos:{x:x/1120,y:y/840},...extra});
const pickup=(booth,x,y,extra={})=>stop(booth,x,y,{pickupOnly:true,...extra});
const codes=rows=>rows.map(g=>g.booth);
// Fixed clock at 10:00, 10 minutes per regular booth, 5 walking per leg.
function run(groups,{mode='short',start=entry,startAt='10:00',manual=null,autoRank=true}={}){
 const [hh,mm]=startAt.split(':').map(Number);
 const items=groups.map(g=>({uid:g.booth,booth:g.booth,done:!!g.done,heat:g.heat}));
 const state={items,deferred:groups.filter(g=>g.deferred).map(g=>g.booth),visitTrail:[],manualOrder:manual,autoRank,
  dayPlan:{mode:'fixed',start:hh*60+mm,pace:10,walk:5,extra:5,leave:10,date:'2026-12-26'}};
 const time=Passages.clock(state,Date.parse('2026-12-26T10:00:00+08:00'),0,false);
 const policy={time,peak:false,leg:(a,b)=>leg(a,b),step:(minute,prev,next)=>Passages.step(time,minute,prev,next,leg),peakAt:()=>false};
 const hand=mode==='custom'?customRows(state,groups,start,policy):state.items;
 const result=arrange(hand,groups,start,mode,false,true,policy);
 return {state,time,policy,...result};
}
test('按距离：场取摊放在所在馆的普通摊之后，同馆多个按场取时间先后',()=>{
 // 壹馆: A, B, C; 贰馆: D. Distance order from the gate is A, B, C, D.
 const base=[stop('A',100,0),stop('B',200,0),stop('C',300,0),stop('D',400,0,{hall:'贰'})];
 // 壹馆的两个场取摊故意按时间倒着给：P2 10:00、P1 11:00。
 const oneHall=[...base,pickup('P1',150,60,{pickupAt:'11:00'}),pickup('P2',100,60,{pickupAt:'10:00'})];
 assert.deepEqual(codes(run(oneHall).trip),['A','B','C','P2','P1','D']);
 // 两个馆各有场取摊时，各自跟在本馆普通摊后面，互不影响。
 const twoHalls=[...base,pickup('P1',150,60,{pickupAt:'11:00'}),pickup('P2',350,60,{hall:'贰',pickupAt:'10:00'})];
 assert.deepEqual(codes(run(twoHalls).trip),['A','B','C','P1','D','P2']);
});
test('按热度：场取摊全部放在整条路线最后，按场取时间先后',()=>{
 const groups=[stop('H1',100,0,{heat:50}),stop('H2',200,0,{heat:30}),stop('H3',300,0,{heat:10}),
  pickup('P1',150,60,{heat:99,pickupAt:'14:00'}),pickup('P2',250,60,{heat:99,pickupAt:'10:00'})];
 assert.deepEqual(codes(run(groups,{mode:'hot'}).trip),['H1','H2','H3','P2','P1']);
});
test('自定义和 AI 智能排序：场取摊也放在整条路线最后，按时间先后',()=>{
 // The manual order puts the pickup first; with pickup planning on it still waits at the end.
 const groups=[stop('A',100,0),stop('B',200,0),pickup('P',150,60,{hall:'贰',pickupAt:'10:00'})];
 assert.deepEqual(codes(run(groups,{mode:'custom',manual:['P','A','B'],autoRank:false}).trip),['A','B','P']);
 // AI ranking does not score the pickup stop either.
 const ai=[stop('A',100,0,{heat:50}),stop('B',200,0,{heat:10}),pickup('P',150,60,{pickupAt:'10:20'})];
 assert.deepEqual(codes(run(ai,{mode:'custom'}).trip),['A','B','P']);
});
test('所在馆没有普通摊的场取摊按最顺路空隙插入',()=>{
 const groups=[stop('A',100,0),stop('B',200,0),stop('C',300,0),pickup('P',150,60,{hall:'贰'})];
 assert.deepEqual(codes(run(groups).trip),['A','P','B','C']);
 // No hall at all: the same rule.
 const plain=groups.map(g=>({...g,hall:''}));
 assert.deepEqual(codes(run(plain).trip),['A','P','B','C']);
 // Without a walking policy it can only go last.
 const items=groups.map(g=>({uid:g.booth,booth:g.booth,heat:g.heat}));
 assert.deepEqual(codes(arrange(items,groups,entry,'short').trip),['A','B','C','P']);
});
test('推迟的场取摊留在队尾，不被顺路插入拉回中间',()=>{
 const groups=[stop('A',100,0),stop('B',200,0),pickup('P',150,60,{pickupAt:'10:20'}),pickup('D',250,0,{deferred:true})];
 assert.deepEqual(codes(run(groups).trip),['A','B','P','D']);
});
test('取消场取路线规划时，场取摊按普通摊位排队',()=>{
 const groups=[stop('A',100,0),stop('B',200,0),stop('C',300,0),stop('P',150,60,{pickupOnly:false,pickupAt:'11:00'})];
 const {trip,time}=run(groups);
 assert.deepEqual(codes(trip),['A','P','B','C']);
 Passages.make(time,entry,trip,leg,true);
 assert.equal(trip.find(g=>g.booth==='P').slot.duration,10);
});
test('场取摊按交接算停留 2 分钟，普通摊不变',()=>{
 const groups=[stop('A',100,0),pickup('P',150,60,{pickupAt:'10:20'})];
 const {trip,time}=run(groups);
 assert.deepEqual(codes(trip),['A','P']);
 Passages.make(time,entry,trip,leg,true);
 const slot=b=>trip.find(g=>g.booth===b).slot;
 assert.equal(slot('A').duration,10);assert.equal(slot('P').duration,2);
 assert.equal(slot('P').arrive,'10:20');assert.equal(slot('P').end,'10:22');
});