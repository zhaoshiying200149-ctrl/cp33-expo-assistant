'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../cp33-release/src/smart-rank.js');
require('../cp33-release/src/order.js');
const {plan}=globalThis.SmartRank;
const {current,customRows,arrange,moveBooth}=globalThis.WishOrder;
const gate={x:0,y:0};
const codes=rows=>rows.map(a=>a.booth);
const ids=rows=>rows.map(a=>a.uid);

// x is a fake map pixel, pos is a fraction. A missing pin is still a wishlist item.
function fixture(spec,{later=[],trail=[],done=[]}={}){
  const groups=Object.entries(spec).map(([booth,value])=>{
    const {x,heat=null,must=false,urgent=false,n=1}=typeof value==='object'&&value!==null?value:{x:value};
    const items=Array.from({length:n},(_,j)=>({booth,uid:booth+'-'+j,heat,must,urgent,done:done.includes(booth)}));
    return {booth,x,y:0,hall:'H',pos:x==null?null:{x:x/240,y:0},heat,must,urgent,items};
  });
  const state={items:groups.flatMap(g=>g.items),manualOrder:null,autoRank:true,
    deferred:later.slice(),visitTrail:trail.slice()};
  const at=b=>groups.find(g=>g.booth===b);
  function sync(){
    for(const g of groups){
      g.done=g.items.every(a=>a.done);
      g.deferred=!!state.deferred?.includes(g.booth);
    }
  }
  function route(mode='custom'){
    sync();
    const hand=mode==='custom'?customRows(state,groups,gate):state.items;
    const out=arrange(hand,groups,gate,mode);
    const rows=out.rows.filter(a=>!a.done);
    assert.deepEqual(ids(rows).sort(),ids(state.items.filter(a=>!a.done)).sort(),'所有未完成作品均应保留且只保留一次');
    assert.deepEqual(codes(out.trip).sort(),codes(groups.filter(g=>g.pos&&!g.done)).sort(),'只访问有位置且未完成的摊位，每摊一次');
    return {rows,trip:codes(out.trip)};
  }
  sync();
  return {state,groups,at,route,sync};
}

test('当前所在摊位按到访先后选取，跳过已取消推迟、删除和未定位的记录',()=>{
  const {state,groups,at,sync}=fixture({A:10,B:60,C:90,X:null},
    {later:['B','X'],trail:['A','B','C','X','gone'],done:['A']});
  assert.equal(current(state,groups),at('B'));
  at('C').items[0].done=true;sync();
  assert.equal(current(state,groups),at('C'));
  at('C').items[0].done=false;state.deferred=[];sync();
  assert.equal(current(state,groups),at('A'));
  state.visitTrail=[];
  assert.equal(current(state,groups),null);
});

test('先按刚推迟的摊位规划普通段，再从该段终点重算补逛段',()=>{
  const {route,at,state,groups}=fixture({A:10,B:80,C:90,D:30},{later:['D','C'],trail:['D','C']});
  assert.equal(current(state,groups),at('C'));
  const front=[at('A'),at('B')],back=[at('C'),at('D')];
  assert.deepEqual(codes(plan(front,gate)),['A','B']);
  assert.deepEqual(codes(plan(front,at('C'))),['B','A']);
  assert.deepEqual(codes(plan(back,at('C'))),['C','D']);
  assert.deepEqual(codes(plan(back,at('A'))),['D','C']);
  assert.deepEqual(route().trip,['B','A','D','C']);
  assert.deepEqual(state.deferred,['D','C']);
  assert.deepEqual(state.visitTrail,['D','C']);
  assert.ok(state.items.every(item=>!item.done));
});

test('补逛不是按推迟时间排，定位丢失的展品保留，完成后不重排进待逛区',()=>{
  const {at,route}=fixture({C:90,D:30,A:10,B:80,Z:100,X:null},
    {later:['C','D','X'],trail:['C','D','X','Z'],done:['Z']});
  const first=route();
  assert.deepEqual(first.trip,['B','A','D','C']);
  assert.equal(first.rows.at(-1).booth,'X');
  at('D').items[0].done=true;
  assert.deepEqual(route().trip,['B','A','C']);
});

test('同片区的必买热门限量摊可按整摊推迟，多件作品保持顺序，局部完成不丢剩余作品',()=>{
  const {route,at}=fixture({A:{x:25,n:3,heat:4200,must:true,urgent:true},B:25,C:150},
    {later:['A'],trail:['A']});
  const first=route();
  assert.deepEqual(first.trip,['B','C','A']);
  assert.deepEqual(ids(first.rows),['B-0','C-0','A-0','A-1','A-2']);
  at('A').items[1].done=true;
  assert.deepEqual(ids(route().rows),['B-0','C-0','A-0','A-2']);
});

test('所有摊均推迟时先换摊，即使当前摊必买、热度最高或与另一摊同点',()=>{
  for(const x of [15,90]){
    const {route}=fixture({A:{x:15,heat:9000,must:true,urgent:true},B:x,C:160},
      {later:['B','C','A'],trail:['B','C','A']});
    assert.notEqual(route().trip[0],'A');
  }
  assert.deepEqual(fixture({A:50,B:30},{later:['B','A'],trail:['B','A']}).route().trip,['B','A']);
});

test('仅剩当前推迟的一摊仍可访问，全部完成后不生成虚构站点',()=>{
  const {route,at}=fixture({A:70,B:30,X:null},{later:['A','X'],trail:['B','A'],done:['B']});
  assert.deepEqual(route().trip,['A']);
  at('A').items[0].done=true;
  const last=route();
  assert.deepEqual(last.trip,[]);
  assert.deepEqual(codes(last.rows),['X']);
});

test('拖动的顺序保持不动，按热度视图忽略推迟、必买和距离',()=>{
  const {route,state}=fixture({A:{x:20,heat:2000},B:{x:5,heat:50,must:true},C:{x:50,heat:500}},
    {later:['A'],trail:['A']});
  const initial=route();
  assert.deepEqual(initial.trip,['B','C','A']);
  state.manualOrder=ids(moveBooth(initial.rows,'A-0','C-0',false));
  state.autoRank=false;
  const saved=state.manualOrder.slice();
  assert.deepEqual(route().trip,['B','A','C']);
  assert.deepEqual(route('hot').trip,['A','C','B']);
  assert.deepEqual(route().trip,['B','A','C']);
  assert.deepEqual(state.manualOrder,saved);
});

test('旧记录缺少推迟或到访字段时，仍能用最近完成的摊位或入口',()=>{
  const {state,route,groups,at}=fixture({A:10,B:80,C:90},{done:['C'],trail:['C']});
  delete state.deferred;
  assert.equal(current(state,groups),at('C'));
  assert.deepEqual(route().trip,['B','A']);
  delete state.visitTrail;
  assert.equal(current(state,groups),null);
  assert.deepEqual(route().trip,['A','B']);
});

test('五摊各种推迟组合，分两次调用真实模型复核两段排序',()=>{
  const spec={A:11,B:{x:34,heat:2600},C:{x:99,must:true},D:{x:140,heat:650,urgent:true},E:208};
  const all=Object.keys(spec);
  let checked=0;
  for(let mask=1;mask<(1<<all.length)-1;mask++){
    const later=all.filter((_,i)=>mask&(1<<i));
    for(const last of later){
      const trail=later.filter(b=>b!==last).concat(last);
      const {groups,route,at}=fixture(spec,{later:trail,trail});
      const now=plan(groups.filter(g=>!g.deferred),at(last));
      const back=plan(groups.filter(g=>g.deferred),now.at(-1));
      assert.deepEqual(route().trip,codes(now.concat(back)),trail.join(','));
      checked++;
    }
  }
  assert.equal(checked,75);
});

test('实际逛完两摊后在下一段顺路回访，保留同摊作品和原下一站',()=>{
  const {route,at,state,groups}=fixture({A:{x:40,n:2},B:{x:10,must:true},C:30,D:60,E:170},
    {later:['A'],trail:['A']});
  const complete=b=>{
    at(b).items.forEach(a=>a.done=true);
    state.visitTrail.push(b);
  };
  assert.deepEqual(route().trip,['B','C','D','E','A']);
  complete('B');
  assert.deepEqual(route().trip,['C','D','E','A']);
  complete('C');
  const snapshot=structuredClone(state.items);
  for(let n=0;n<3;n++){
    const r=route();
    assert.deepEqual(r.trip,['A','D','E']);
    assert.deepEqual(ids(r.rows),['A-0','A-1','D-0','E-0']);
    assert.deepEqual(codes(groups.filter(g=>g.onWay)),['A']);
    assert.equal(at('A').deferred,true);
    assert.deepEqual(state.items,snapshot);
  }
  // Again too busy: the completed booths preceding this latest tap do not count.
  state.visitTrail=['B','C','A'];
  assert.deepEqual(route().trip,['D','E','A']);
  assert.ok(!at('A').onWay);
});

test('重复打卡、只完成部分作品、取消进度、丢失位置或改入口都不会提前促成回访',()=>{
  const {route,at,state}=fixture({A:40,B:5,C:{x:30,n:2},D:60,U:null},
    {later:['A'],trail:['A','C','C','U','unknown'],done:['C','U']});
  assert.equal(route().trip.at(-1),'A');
  state.visitTrail=['A','B','C'];
  at('B').items[0].done=true;
  at('C').items[0].done=false;
  assert.equal(route().trip.at(-1),'A');
  at('C').items[0].done=true;
  assert.equal(route().trip[0],'A');
  at('B').items[0].done=false;
  assert.equal(route().trip.at(-1),'A');
  at('B').items[0].done=true;
  state.visitTrail=[];
  assert.equal(route().trip.at(-1),'A');
  assert.ok(!at('A').onWay);
});

test('在同馆路段上可以提前回访，远离路段或另一馆的中点不算顺路',()=>{
  const {at,route}=fixture({A:40,B:10,C:30,D:60},
    {later:['A'],trail:['A','B','C'],done:['B','C']});
  assert.deepEqual(route().trip,['A','D']);
  at('A').y=40;at('A').pos.y=40/240;
  assert.deepEqual(route().trip,['D','A']);
  at('A').y=0;at('A').pos.y=0;
  at('A').hall='K';
  assert.deepEqual(route().trip,['D','A']);
  at('D').hall='L';
  assert.deepEqual(route().trip,['D','A']);
  at('A').hall='L';
  assert.deepEqual(route().trip,['D','A']);
  at('A').pos.x=at('D').pos.x;at('A').x=at('D').x;
  assert.deepEqual(route().trip,['A','D']);
  assert.equal(at('A').onWay,true);
});

test('同馆同片区和跨馆出发处允许回访，不能压过必买或限量的下一站',()=>{
  const {at,route}=fixture({A:30,B:10,C:30,D:100},
    {later:['A'],trail:['A','B','C'],done:['B','C']});
  assert.deepEqual(route().trip,['A','D']);
  at('D').hall='J';
  assert.deepEqual(route().trip,['A','D']);
  at('D').must=true;
  assert.deepEqual(route().trip,['D','A']);
  at('D').must=false;at('D').urgent=true;
  assert.deepEqual(route().trip,['D','A']);
  at('A').must=true;
  assert.deepEqual(route().trip,['A','D']);
});

test('如果原下一站热度更高则收窄允许的绕行距离',()=>{
  const {at,route}=fixture({A:{x:60,heat:100},B:10,C:30,D:{x:90,heat:80}},
    {later:['A'],trail:['A','B','C'],done:['B','C']});
  at('A').pos.y=12/240;at('A').y=12;
  assert.deepEqual(route().trip,['A','D']);
  at('D').heat=9000;
  assert.deepEqual(route().trip,['D','A']);
});

test('多个顺路回访只推荐一个，优先同点热门，完成后重新评估',()=>{
  const {at,state,groups,route}=fixture({A:{x:40,heat:90},J:{x:40,heat:4300},B:10,C:30,D:60},
    {later:['A','J'],trail:['A','J','B','C'],done:['B','C']});
  assert.deepEqual(route().trip,['J','D','A']);
  assert.deepEqual(codes(groups.filter(g=>g.onWay)),['J']);
  at('J').items[0].done=true;
  state.deferred=['A'];state.visitTrail=['A','B','C','J'];
  assert.deepEqual(route().trip,['A','D']);
  assert.deepEqual(codes(groups.filter(g=>g.onWay)),['A']);
  at('D').items[0].done=true;
  assert.deepEqual(route().trip,['A']);
  assert.ok(!at('A').onWay);
});

test('顺路提示只在自动排序出现，手排、热度和距离视图不受影响',()=>{
  const {at,state,route}=fixture({A:{x:40,heat:120},B:10,C:30,D:{x:60,heat:200}},
    {later:['A'],trail:['A','B','C'],done:['B','C']});
  assert.deepEqual(route().trip,['A','D']);
  assert.deepEqual(route('hot').trip,['D','A']);
  assert.ok(!at('A').onWay);
  assert.deepEqual(route().trip,['A','D']);
  assert.equal(at('A').onWay,true);
  assert.deepEqual(route('short').trip,['A','D']);
  assert.ok(!at('A').onWay);
  route();
  state.autoRank=false;state.manualOrder=['D-0','A-0','B-0','C-0'];
  assert.deepEqual(route().trip,['D','A']);
  assert.ok(!at('A').onWay);
});

test('内置场馆图离开壹馆 A–C 片区前提醒回访，优先于下一站贰馆',()=>{
  const venue=require('node:fs').readFileSync(__dirname+'/../cp33-release/src/venue.js','utf8');
  const atlas=Function(venue+'\nreturn Atlas')();
  const {at,route,groups}=fixture({'壹C04':0,'壹C05':0,'壹A01':0,'贰S16':0},
    {later:['壹C04'],trail:['壹C04','壹C05','壹A01'],done:['壹C05','壹A01']});
  for(const g of groups){
    g.pos=atlas.locate(g.booth);
    g.x=g.pos.x*1120;
    g.y=g.pos.y*840;
    g.hall=g.pos.hall;
  }
  assert.deepEqual(route().trip,['壹C04','贰S16']);
  assert.equal(at('壹C04').onWay,true);
});
