'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
require('../cp33-release/src/smart-rank.js');
const { plan }=globalThis.SmartRank;
const gate=Object.freeze({x:0,y:0});
const p=(booth,x,y=0,heat=0,rest={})=>Object.freeze({booth,x,y,heat,...rest});
const codes=rows=>rows.map(a=>a.booth);
function identities(before,after){
  assert.notStrictEqual(before,after);
  assert.equal(before.length,after.length);
  const unique=new Set(before);
  for(const row of after)assert.ok(unique.delete(row));
  assert.equal(unique.size,0);
}

test('handles empty, singleton, omitted heat and equal points without mutating callers',()=>{
  assert.deepEqual(plan([],gate),[]);
  const a=p('P',3,2,null);
  assert.strictEqual(plan([a],gate)[0],a);
  const rows=Object.freeze([p('A10',2,1,NaN),p('A2',2,1,NaN),p('F',2,1,1),p('D',2,1,90),p('N',2,1,null)]);
  const route=plan(rows,gate);
  identities(rows,route);
  assert.deepEqual(codes(route),['D','F','A2','A10','N']);
  assert.deepEqual(codes(plan([...rows].reverse(),gate)),codes(route));
  assert.deepEqual(codes(rows),['A10','A2','F','D','N']);
});

test('entry affects walking and next visit starts from the previous stop',()=>{
  const rows=[p('M',5),p('R',9),p('L',1)];
  assert.deepEqual(codes(plan(rows,gate)),['L','M','R']);
  assert.deepEqual(codes(plan(rows,{x:10,y:0})),['R','M','L']);
  assert.deepEqual(codes(plan([p('X',2),p('Z',5),p('Y',-3)],gate)),['X','Z','Y']);
});

test('mandatory hard tier wins over urgency, heat and distance; same coordinate uses heat',()=>{
  const rows=[p('hot',1,0,9999,{urgent:true}),p('cool',99,0,4,{must:true}),
    p('other',99,0,23,{must:true}),p('missing',120,0,null,{must:true})];
  const output=plan(rows,gate);
  assert.deepEqual(codes(output),['other','cool','missing','hot']);
  identities(rows,output);
});

test('urgency and heat can each prioritize a slightly farther stop but do not dominate all distance',()=>{
  const a=p('A',100);
  assert.equal(plan([a,p('B',110,0,700)],gate)[0].booth,'B');
  assert.equal(plan([a,p('B',110,0,null,{urgent:true})],gate)[0].booth,'B');
  assert.equal(plan([p('X',1),p('Y',900,0,40000)],gate)[0].booth,'X');
});

test('prefers current hall for an otherwise short crossing, and preserves scale and deterministic ties',()=>{
  const entry={x:0,y:0,hall:'B'};
  const rows=[p('A',100,0,200,{hall:'A'}),p('B',103,0,200,{hall:'B'})];
  assert.equal(plan(rows,entry)[0].booth,'B');
  const scaled=rows.map(s=>({...s,x:500+1.7*s.x,y:12+1.7*s.y}));
  assert.deepEqual(codes(plan(scaled,{...entry,x:500,y:12})),codes(plan(rows,entry)));
  const tie=[p('S11',10),p('S2',-10)];
  assert.equal(plan(tie,gate)[0].booth,'S2');
  assert.equal(plan([...tie].reverse(),gate)[0].booth,'S2');
});

test('2,000 synthetic unique stops complete and return only the same objects',t=>{
  const rows=Object.freeze(Array.from({length:2000},(_,i)=>p('X'+i,(i*67)%2003,(i*89)%809,
    i%7===0?null:i%767,{urgent:i%37===0,hall:'h'+i%8})));
  const began=performance.now(),result=plan(rows,gate);
  const ms=performance.now()-began;
  t.diagnostic('Node, 2,000 distinct coordinates in one tier: '+ms.toFixed(1)+' ms');
  identities(rows,result);
  assert.deepEqual(codes(plan(rows,gate)),codes(result));
  assert.ok(ms<5000,'unexpectedly slow local inference');
});
