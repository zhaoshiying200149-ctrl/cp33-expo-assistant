'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=n=>fs.readFileSync(path.join(__dirname,'../cp33-release/src',n+'.js'),'utf8');
const ms=Date.parse('2026-12-26T06:59:59.999Z'),date='2026-12-26';
class Clock extends Date {static now(){return ms}}
// The web bundle shares exitGuidance and passageLeg between these three scripts.
const {Atlas,P,leg}=Function('module','Date',[
  read('venue'),read('itinerary'),read('passages'),
  'const M=null,start={id:"current"};return {Atlas,P:Passages,leg:passageLeg}'
].join('\n'))(undefined,Clock);
function hall(booth){
  const pos=Atlas.locate(booth);
  return {booth,pos,hall:pos.hall,x:pos.x*1120,y:pos.y*840};
}
function route(start,extras={}){
  const stops=['CPB02','肆M06','CPB10'].map(hall);
  const time=P.clock({items:stops,dayPlan:{mode:'fixed',start,pace:10,walk:5,...extras}});
  return P.make(time,hall('肆A10'),stops,leg,true);
}
test('上海时间 15:00 起关闭直连，前一天的临时封路设置不沿用',()=>{
  assert.equal(P.clock({items:[]},ms).stamp,'14:59');
  assert.equal(P.clock({items:[]},ms).peak,false);
  assert.equal(P.clock({items:[]},ms+1).peak,true);
  assert.equal(P.clock({items:[],dayPlan:{closed:true,date}}).peak,true);
  assert.equal(P.clock({items:[],dayPlan:{closed:true,date:'2026-12-25'}}).peak,false);
});
test('预计到达时已封路就绕行，往返都不经过直连通道',()=>{
  const a=route(880);
  assert.deepEqual(a.legs.map(x=>x.via),['direct','detour','detour']);
  assert.deepEqual(a.legs.map(x=>x.leave),['14:40','14:55','15:15']);
  assert.equal(a.detour,1);
  assert.equal(a.legs[1].crosses,true);
  for(const l of a.legs.slice(1))assert.ok(!l.points.some(p=>p.x===315&&p.y===423));
  assert.equal(route(894).direct,0);
  assert.equal(route(895).direct,-1);
});
test('休息和单摊停留会改变后续路线，离场方向沿用指定选择',()=>{
  const a=route(870,{overrides:{CPB02:15},breaks:[{at:881,duration:15}],exit:'east'});
  assert.equal(a.legs[0].arrive,'14:35');
  assert.equal(a.legs[0].end,'15:05');
  assert.equal(a.legs[1].arrive,'15:15');
  assert.equal(a.legs[1].via,'detour');
  assert.equal(a.rest,15);
  assert.match(a.exit.text,/东登录厅/);
  assert.equal(a.exitAt-a.time.mins,a.shopping+a.walking+a.rest+a.time.plan.leave);
});
test('整摊打卡才推进固定时间，撤销会恢复原定时刻',()=>{
  const saved={items:[{booth:'肆A10',done:true},{booth:'肆A10',done:false}],
    dayPlan:{mode:'fixed',start:870,pace:10,walk:5}};
  P.mark(saved,hall('肆A10'));
  assert.equal(P.clock(saved).stamp,'14:30');
  saved.items[1].done=true;
  assert.equal(P.clock(saved).stamp,'14:45');
  P.unmark(saved,'肆A10');
  assert.equal(P.clock(saved).stamp,'14:30');
});
test('不合规时间回退，空路线和未知图不宣称可直连',()=>{
  for(const s of ['','-1:00','15:67','24:00','abc'])assert.equal(P.parse(s),null);
  assert.equal(P.parse('15:00'),900);
  const t=P.clock({items:[],dayPlan:{mode:'fixed',start:-5,pace:999}});
  assert.equal(t.mode,'now');
  assert.equal(t.pace,10);
  assert.equal(P.make(t,null,[],leg,true).legs.length,0);
  assert.match(P.make(t,null,[],leg,false).hint,/无法核验/);
});
