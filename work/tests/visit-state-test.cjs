'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../cp33-release/src/smart-rank.js');
require('../cp33-release/src/order.js');
const {byBooth,moveBooth,customRows,arrange,current}=globalThis.WishOrder;
const {plan}=globalThis.SmartRank;
const ids=rows=>rows.map(r=>r.uid);
const codes=groups=>groups.map(g=>g.booth);
const west={x:10,y:0},east={x:20,y:0};
function fixture(points={A:13,B:16,C:6}){
 const items=['B','A','C','A','B','X',...Object.keys(points).filter(k=>!['A','B','C'].includes(k))].map((booth,i)=>({booth,uid:String(i),done:false,heat:null}));
 const state={items,manualOrder:null,visitTrail:[]};
 const groups=byBooth(items).map(works=>{
   const booth=works[0].booth,x=points[booth];
   // Like the live map, pos is fractional while group coordinates are pixels.
   return {booth,items:works,x,y:0,pos:Number.isFinite(x)?{x:x/240,y:0}:null,done:false};
 });
 const at=code=>groups.find(g=>g.booth===code);
 function complete(code){
   for(const a of at(code).items)a.done=true;
   state.visitTrail.push(code);
 }
 function route(entry=west){
   for(const g of groups){
     g.done=g.items.every(a=>a.done);
     const heat=g.items.filter(a=>!a.done).map(a=>a.heat).filter(Number.isFinite);
     g.heat=heat.length?Math.max(...heat):null;
   }
   const hand=customRows(state,groups,entry,JSON.stringify(entry));
   return arrange(hand,groups,entry,'custom');
 }
 return {state,groups,route,at,complete};
}
test('同摊作品保持原顺序，拖动第二件也移动整摊，不修改原清单',()=>{
 const {state:{items}}=fixture(),before=structuredClone(items);
 assert.deepEqual(byBooth(items).map(ids),[['0','4'],['1','3'],['2'],['5']]);
 assert.deepEqual(ids(moveBooth(items,'3','4',false)),['1','3','0','4','2','5']);
 assert.deepEqual(ids(moveBooth(items,'4','2',true)),['1','3','2','0','4','5']);
 assert.deepEqual(ids(moveBooth(items,'3','1',true)),['0','4','1','3','2','5']);
 assert.deepEqual(items,before);
});
test('自动排序随入口改变，未定位作品保留在清单末尾',()=>{
 const {state,groups,route}=fixture(),pins=groups.filter(g=>g.pos);
 assert.deepEqual(codes(plan(pins,west)),['A','B','C']);
 assert.deepEqual(codes(plan(pins,east)),['B','A','C']);
 assert.deepEqual(codes(route(null).trip),[]);
 assert.deepEqual(codes(route().trip),['A','B','C']);
 assert.equal(state.autoRank,true);
 assert.deepEqual(codes(route(east).trip),['B','A','C']);
 assert.deepEqual(state.manualOrder,['0','4','1','3','2','5']);
});
test('手动拖动后保留整摊顺序，刷新或换入口不覆盖',()=>{
 const {state,route}=fixture(),initial=route();
 state.manualOrder=ids(moveBooth(initial.rows,'2','3',false));
 state.autoRank=false;
 for(const entry of [west,east,west]){
   const {rows,trip}=route(entry);
   assert.deepEqual(ids(rows),['2','1','3','0','4','5']);
   assert.deepEqual(codes(trip),['C','A','B']);
   assert.equal(state.autoRank,false);
 }
});
test('同摊部分完成仍停留，全部完成后从该摊出发，撤销后恢复入口',()=>{
 const {state,groups,route,complete}=fixture();
 const first=route();
 assert.deepEqual(codes(first.trip),['A','B','C']);
 const a=first.trip[0];
 a.items[0].done=true;
 assert.deepEqual(codes(route().trip),['A','B','C']);
 assert.equal(current(state,groups),null);
 complete('A');
 const next=route();
 assert.equal(current(state,groups),a);
 assert.deepEqual(codes(plan(groups.filter(g=>g.pos&&!g.done),west)),['C','B']);
 assert.deepEqual(codes(next.trip),['B','C']);
 assert.deepEqual(ids(next.rows.filter(a=>!a.done)),['0','4','2','5']);
 a.items[0].done=false;
 assert.deepEqual(codes(route().trip),['A','B','C']);
 assert.equal(current(state,groups),null);
});

test('位置取最近完成且仍有坐标的一摊，跳过删除、未知、未定位及部分恢复，兼容旧清单',()=>{
 const {state,groups,at,complete,route}=fixture();
 complete('B');complete('A');complete('C');complete('X');
 state.visitTrail.push('unknown');
 route();
 assert.equal(current({},groups),null);
 assert.equal(current(state,groups),at('C'));
 const reduced=groups.filter(g=>g.booth!=='C');
 assert.equal(current(state,reduced),at('A'));
 at('A').items[0].done=false;route();
 assert.equal(current(state,reduced),at('B'));
 at('B').pos=null;
 assert.equal(current(state,reduced),null);
});

test('临时改道先逛原末站，剩余路线从实际位置重排，与从入口计算和从原路线删除均不同',()=>{
 const {state,groups,at,complete,route}=fixture({A:11,D:30,B:80,C:90});
 const initial=route();
 assert.deepEqual(codes(initial.trip),['A','D','B','C']);
 complete('C');
 const next=route();
 const open=groups.filter(g=>!g.done&&g.pos);
 assert.equal(current(state,groups),at('C'));
 assert.deepEqual(codes(plan(open,west)),['A','D','B']);
 assert.deepEqual(codes(plan(open,at('C'))),['B','D','A']);
 assert.deepEqual(codes(next.trip),['B','D','A']);
 assert.deepEqual(codes(next.rows.filter(a=>!a.done)),['B','B','D','A','A','X']);
 assert.deepEqual(codes(route().trip),['B','D','A']);
});

test('连逛两摊后撤销最近一次，回到上一处，全部撤销后回到入口',()=>{
 const {state,groups,at,complete,route}=fixture({A:11,D:30,B:80,C:90});
 route();complete('C');route();complete('A');
 assert.deepEqual(codes(route().trip),['D','B']);
 assert.equal(current(state,groups),at('A'));
 for(const a of at('A').items)a.done=false;
 assert.deepEqual(codes(route().trip),['B','D','A']);
 assert.equal(current(state,groups),at('C'));
 at('C').items[0].done=false;
 assert.deepEqual(codes(route().trip),['A','D','B','C']);
 assert.equal(current(state,groups),null);
});

test('当前位置和入口不变，热度升高可以改变下一站，已买作品的热度不再干扰同摊剩余作品',()=>{
 const {at,route,complete}=fixture({A:100,B:90,C:200});
 route();complete('C');
 assert.deepEqual(codes(route().trip),['A','B']);
 const featured=at('B').items[0];
 featured.heat=4000;
 assert.deepEqual(codes(route().trip),['B','A']);
 featured.done=true;
 const after=route();
 assert.deepEqual(codes(after.trip),['A','B']);
 assert.deepEqual(ids(after.rows.filter(a=>!a.done)),['1','3','4','5']);
});

test('整摊手动拖动后，后续打卡、热度变化和恢复都不覆盖手动顺序',()=>{
 const {state,at,route,complete}=fixture({A:11,D:30,B:80,C:90});
 const initial=route();
 state.manualOrder=ids(moveBooth(initial.rows,'3','2',true));
 state.autoRank=false;
 const saved=state.manualOrder.slice();
 assert.deepEqual(codes(route().trip),['D','B','C','A']);
 complete('C'); at('B').items[0].heat=4000;
 assert.deepEqual(codes(route().trip),['D','B','A']);
 assert.deepEqual(state.manualOrder,saved);
 at('C').items[0].done=false;
 assert.deepEqual(codes(route(east).trip),['D','B','C','A']);
 assert.deepEqual(state.manualOrder,saved);
});

test('四摊 24 种顺序逐步打卡，每一步都与从最后完成处直接调用模型一致',()=>{
 function* permutations(remaining,chosen=[]){
   if(!remaining.length)yield chosen;
   for(const b of remaining)yield* permutations(remaining.filter(key=>key!==b),chosen.concat(b));
 }
 const points={A:11,D:30,B:80,C:90};
 let checked=0;
 for(const order of permutations(Object.keys(points))){
   const {groups,route,at,complete}=fixture(points);
   route();
   for(const code of order){
     complete(code);
     const {rows,trip}=route();
     const left=groups.filter(g=>g.pos&&!g.done);
     const expected=plan(left,at(code));
     assert.deepEqual(codes(trip),codes(expected),order.join('')+' at '+code);
     assert.deepEqual(codes(rows.filter(a=>!a.done)),expected.flatMap(g=>codes(g.items)).concat('X'));
     checked++;
   }
 }
 assert.equal(checked,96);
});
