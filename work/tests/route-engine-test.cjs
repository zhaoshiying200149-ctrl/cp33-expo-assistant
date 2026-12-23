const assert = require('node:assert/strict');
const {test} = require('node:test');
global.window={};
require('../cp33-release/src/route-engine.js');
const {plan}=window.CPRoute;
const s = (booth,x,y=0,heat=null,flags={}) =>
  Object.freeze({booth,x,y,hall:booth[0],must:false,urgent:false,heat,...flags});
const order = (stops, entry={x:0,y:0}, mode='short') =>
  plan(stops,entry,mode).map(t=>t.booth).join(' ');
test('empty, singleton, immutability, preserving exact objects',()=>{
  const e=Object.freeze({x:0,y:0});
  const a=s('壹C04',5), b=s('贰戊03',20);
  assert.deepEqual(plan([],e),[]);
  assert.equal(plan([a],e)[0],a);
  const input=Object.freeze([b,a]);
  const out=plan(input,e);
  assert.equal(out[0],a);assert.equal(out[1],b);assert.equal(input[0],b);
});
test('entrance affects direction and route has no return stop',()=>{
  const x=[s('壹A1',0),s('壹A2',10),s('壹A3',20)];
  assert.equal(order(x,{x:-1,y:0}),'壹A1 壹A2 壹A3');
  assert.equal(order(x,{x:21,y:0}),'壹A3 壹A2 壹A1');
});
test('mandatory is hard for distance only, hot ignores both priority flags',()=>{
  const z=[s('壹A1',1,0,9000,{urgent:true}),s('壹A3',100,0,2,{must:true,urgent:true}),
    s('壹A2',30,0,7000,{must:true}),s('壹A4',105,0,8000)];
  assert.equal(order(z,undefined,'hot'),'壹A1 壹A4 壹A2 壹A3');
  assert.equal(order(z).split(' ').slice(0,2).join(' '),'壹A2 壹A3');
});
test('shared pin uses natural booth numbers for distance and stable input order for tied heat',()=>{
  const z=[s('壹C10',2),s('壹C2',2),s('壹C1',2),s('壹C05',2)];
  assert.equal(order(z),'壹C1 壹C2 壹C05 壹C10');
  assert.equal(order(z.slice().reverse()),order(z));
  assert.equal(order(z,undefined,'hot'),'壹C10 壹C2 壹C1 壹C05');
  assert.equal(order(z.slice().reverse(),undefined,'hot'),'壹C05 壹C1 壹C2 壹C10');
});
test('hot mode may split adjacent booths and cross halls to keep heat descending',()=>{
  const z=[s('壹C05',935,1150,800),s('壹C04',935,1150,1200),s('贰戊03',800,1020,2600)];
  const e={x:860,y:1780};
  assert.equal(order(z,e),'壹C04 壹C05 贰戊03');
  assert.equal(order(z,e,'hot'),'贰戊03 壹C04 壹C05');
  const adjacent=[s('甲1',1,0,800),s('甲2',2,0,1),s('乙3',40,0,790)];
  assert.equal(order(adjacent,undefined,'hot'),'甲1 乙3 甲2');
});
test('hot mode sorts numbers numerically and treats known zero above unknown heat',()=>{
  const z=Object.freeze([s('甲1',0,0,null,{must:true,urgent:true}),s('甲2',1,0,0),s('甲3',1,0,9,{must:true}),s('乙4',70,0,10),s('乙5',80,0,100)]);
  for(const entry of [{x:0,y:0},{x:200,y:70}]) {
    const out=plan(z,entry,'hot');
    assert.deepEqual(out,z.slice().reverse());
    assert.ok(out.every(stop=>z.includes(stop)));
  }
});
test('hot mode preserves the supplied order of numeric ties and of null/undefined heat',()=>{
  const a=s('甲1',0,0,null,{heat:undefined}),b=s('乙2',80,0,11),c=s('甲3',1,0,null,{must:true}),d=s('甲4',1,0,11,{urgent:true}),e=s('乙5',90,0,0);
  assert.deepEqual(plan([a,b,c,d,e],{x:0,y:0},'hot'),[b,d,e,a,c]);
  assert.deepEqual(plan([e,d,c,b,a],{x:0,y:0},'hot'),[d,b,e,c,a]);
});
test('route is scale invariant, preserves every stop, ties are deterministic',()=>{
  const z=Array.from({length:90},(_,i)=>s(String.fromCharCode(65+i%3)+i,(i*17)%67,(i*43)%83,i%6?i*41:null,{must:!(i%5),urgent:i%13===0}));
  for(const m of ['hot','short']){
    const raw=plan(z,{x:0,y:0},m);
    assert.equal(new Set(raw).size,z.length);
    assert.equal(order(z,undefined,m),order(z.map(a=>({...a,x:a.x/1000,y:a.y/1000})),undefined,m));
    if(m==='short'){
      assert.equal(order(z,undefined,m),order(z.slice().reverse(),undefined,m));
      assert.ok(raw.slice(0,18).every(b=>b.must));
    }else{
      const byHeat=(a,b)=>(b.heat??-1)-(a.heat??-1);
      assert.deepEqual(raw,z.slice().sort(byHeat));
      assert.deepEqual(plan(z.slice().reverse(),{x:0,y:0},m),z.slice().reverse().sort(byHeat));
    }
  }
});
