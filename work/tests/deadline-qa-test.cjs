'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
require('../cp33-release/src/smart-rank.js');
require('../cp33-release/src/order.js');
const read=name=>fs.readFileSync(__dirname+'/../cp33-release/src/'+name+'.js','utf8');
const app=read('app');
// Reuse the actual scheduling policy so manual and automatic routes use the same clock.
const date='2026-12-26';
class Clock extends Date {static now(){return Date.parse(date+'T13:00:00+08:00')}}
const {Atlas,plan}=Function('module','Date',[
  read('venue'),read('itinerary'),read('passages'),
  app.slice(app.indexOf('function planForTime('),app.indexOf('function item(')),
  'const M=null,W=1120,H=840,isSmart=()=>false,visited=[{}];let start;',
  'return {Atlas,plan(state,groups){start={...groups[0].pos,id:"current"};return planForTime(state,groups)}}'
].join('\n'))(undefined,Clock);
const fromFour=['肆A20','肆B05','肆U36','CPB02'];
const fromFive=['CPB01','CPB02','CPB10','肆U36'];

// The first booth is checked in. Remaining booths use the public map positions,
// including the shared CPB hall marker. Each booth consumes one time slot.
function schedule(codes,{at='14:35',pace=10,closed=false,must=[],manual}={}){
  const [hours,minutes]=at.split(':').map(Number);
  const groups=codes.map((booth,i)=>{
    const pos=Atlas.locate(booth);
    return {booth,pos,hall:pos.hall,x:pos.x*1120,y:pos.y*840,done:i===0,must:must.includes(booth),heat:50};
  });
  const items=groups.map(({booth,done,must,heat})=>({uid:booth,booth,done,must,heat}));
  const state={items,visitTrail:[codes[0]],deferred:[],autoRank:!manual,manualOrder:manual,
    routePlanned:true, mode:'custom',dayPlan:{mode:'fixed',start:hours*60+minutes,pace,walk:5,closed,date}};
  const {trip,info}=plan(state,groups);
  const booths=trip.map(g=>g.booth);
  assert.deepEqual([...booths].sort(),codes.slice(1).sort());
  return {...info,booths};
}

for(const [direction,codes,other] of [['4 → 5',fromFour,'CPB02'],['5 → 4',fromFive,'肆U36']]){
  test(direction+' 馆，14:35 每摊十分钟，AI 把过馆安排在仍可直连的前两段',()=>{
    const p=schedule(codes);
    const crossing=p.booths.indexOf(other);
    assert.ok(crossing<2,p.booths.join(' → ')+'，过馆过晚');
    assert.equal(p.legs[crossing].via,'direct');
    assert.ok(p.legs.slice(2).every(l=>l.via!=='direct'));
  });
}
test('同一清单，不能为了赶过馆而跳过两个必买摊位',()=>{
  const p=schedule(fromFour,{must:['肆B05','肆U36']});
  assert.equal(p.booths[2],'CPB02');
  assert.equal(p.legs[2].via,'detour');
});
test('手动排序保留，即使按原顺序会错过直连',()=>{
  const manual=['肆U36','肆B05','CPB02'];
  const p=schedule(fromFour,{manual:[...manual]});
  assert.deepEqual(p.booths,manual);
  assert.equal(p.legs[2].via,'detour');
});
test('预计恰好 15:00 到达、已到散场时段、现场提前封路，均不得使用直连',()=>{
  for(const options of [{at:'14:55'},{at:'15:00'},{closed:true}]){
    const p=schedule(['肆A20','CPB02'],options);
    assert.equal(p.legs[0].via,'detour');
    assert.equal(p.direct,-1);
  }
});
