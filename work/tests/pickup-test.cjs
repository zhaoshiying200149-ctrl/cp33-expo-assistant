'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const src=name=>fs.readFileSync(path.join(__dirname,'../cp33-release/src',name+'.js'),'utf8');
const defs=src('app').split('const uid=')[1].split('const fresh=')[0];
const setup=[src('venue'),src('journey'),'const uid='+defs,src('mobile-pack')].join('\n');
const fflate=require('../cp33-release/assets/vendor/fflate.js');
const {m,mk,pickupCodes,phoneOf,phoneOk,timeOf,pickupMax,phoneLen}=Function('fflate',setup+'\nreturn {m:MobilePack,mk,pickupCodes,phoneOf,phoneOk,timeOf,pickupMax,phoneLen}')(fflate);
const rejects=fn=>assert.throws(fn,/清单不完整或格式不支持/);
const many=n=>Array.from({length:n},(_,i)=>({code:'C'+(i+1),phone:''}));
const paired=rows=>rows.map(c=>[c.code,c.phone]);
function demo(){
 const items=['壹B12','贰S16','肆Z07'].map((booth,i)=>mk({booth,title:'示例'+i}));
 return {items,event:'COMICUP 33',gate:'0',mode:'short',pins:{},arrival:'inside'};
}
function picked(){
 const state=demo();
 Object.assign(state.items[0],{pickup:true,pickupCodes:[{code:'A12',phone:'13812345678'},{code:'A13',phone:''}],pickupTime:'14:30'});
 state.items[1].pickup=true;
 return state;
}
test('新建展品默认不是场取；每个场取码连同手机号保存，空码和完全重复的行被去掉',()=>{
 const plain=mk({booth:'壹C08',title:'本子'});
 for(const key of ['pickup','pickupCodes','pickupTime'])assert.equal(Object.hasOwn(plain,key),false);
 const on=mk({booth:'壹C08',title:'本子',pickup:true,pickupCodes:[
  {code:' A12 ',phone:''},{code:'',phone:'13812345678'},{code:'A12',phone:'138 1234 5678'},
  {code:'A12',phone:'13812345678'},{code:'B-7',phone:'139-1111-2222'}
 ]});
 assert.equal(on.pickup,true);
 // A phone without a code is dropped. The same code under another phone is a different row.
 assert.deepEqual(on.pickupCodes,[{code:'A12',phone:''},{code:'A12',phone:'13812345678'},{code:'B-7',phone:'13911112222'}]);
 // The switch can be on before any code arrives.
 assert.deepEqual(mk({booth:'壹C08',pickup:true}).pickupCodes,[]);
 // Earlier records kept a bare code.
 assert.deepEqual(mk({booth:'壹C08',pickup:true,pickupCodes:['A12',' B-7 ']}).pickupCodes,[{code:'A12',phone:''},{code:'B-7',phone:''}]);
 assert.equal(pickupCodes(many(pickupMax+9)).length,pickupMax);
 assert.deepEqual(pickupCodes('坏数据'),[]);
 assert.deepEqual(pickupCodes([null,7,{code:5,phone:3}]),[{code:'5',phone:'3'}]);
});
test('手机号去掉空格和横线后须是 5 到 20 位数字，可带加号，留空也行',()=>{
 assert.equal(phoneOf('138 1234-5678'),'13812345678');assert.equal(phoneOf(null),'');
 for(const ok of ['13812345678','+8613812345678','12345'])assert.equal(phoneOk(ok),true);
 for(const bad of ['','1234','138abc','138-1234','+86+13812345678','1'.repeat(21)])assert.equal(phoneOk(bad),false);
});
test('场取时间按 24 小时制保存，1030 和 9:5 也认，不成立的时间不保存',()=>{
 assert.equal(timeOf('10:30'),'10:30');assert.equal(timeOf('1030'),'10:30');assert.equal(timeOf('9:5'),'09:05');
 for(const bad of ['24:00','12:60','10','abc','',null,undefined])assert.equal(timeOf(bad),'');
 assert.equal(mk({booth:'壹C08',pickup:true,pickupTime:'930'}).pickupTime,'09:30');
 assert.equal(mk({booth:'壹C08',pickup:true,pickupTime:'25:99'}).pickupTime,'');
 assert.equal(mk({booth:'壹C08',pickup:false,pickupTime:'930'}).pickupTime,undefined);
});
test('个人码、清单文件和备份带走场取开关、场取码、手机号和场取时间，往返后完全一致',()=>{
 const state=picked(),before=structuredClone(state),p=m.pack(state);
 assert.deepEqual(state,before);
 assert.deepEqual(p.pickup,[[0,'14:30',['A12','13812345678'],['A13','']],[1,'']]);
 const url=new URL(m.encode(p,'https://example.test/'));
 assert.ok(url.hash.length>10);
 const shape=items=>items.map(a=>[!!a.pickup,a.pickupCodes||[],a.pickupTime||'']);
 const want=[[true,[{code:'A12',phone:'13812345678'},{code:'A13',phone:''}],'14:30'],[true,[],''],[false,[],'']];
 for(const next of [m.restore(JSON.parse(JSON.stringify(p))),m.restore(m.decode(url.hash))]){
  assert.deepEqual(shape(next.items),want);
  assert.deepEqual(m.pack(next),p);
 }
 // A time that needs padding and the largest list, every code with its own phone, all survive.
 const full=demo();
 Object.assign(full.items[2],{pickup:true,pickupTime:'9:05',pickupCodes:many(pickupMax).map((c,i)=>({code:c.code,phone:'138'+String(i).padStart(8,'0')}))});
 const back=m.restore(m.pack(full));
 assert.deepEqual(shape(back.items).slice(2),[[true,full.items[2].pickupCodes,'09:05']]);
 assert.deepEqual(m.pack(back),m.pack(full));
});
test('没有场取的清单不写入新字段，旧文件读入后全部不是场取',()=>{
 const plain=m.pack(demo());
 assert.equal(Object.hasOwn(plain,'pickup'),false);
 assert.ok(m.restore(plain).items.every(a=>!a.pickup));
 // Only the optional top-level key differs, so an older reader sees the same rows.
 const {pickup,...rest}=m.pack(picked());
 assert.deepEqual(rest,plain);
 assert.deepEqual(m.restore(rest).items.map(a=>!!a.pickup),[false,false,false]);
});
test('场取条目损坏、越界或重复时拒绝整份文件，松散写法会被整理',()=>{
 // entry builds the record of the first work, pair one [code, phone] row.
 const entry=(time,...pairs)=>[0,time,...pairs],pair=(code,phone='')=>[code,phone];
 const base=m.pack(picked()),bad=[
  p=>{p.pickup=7},
  p=>{p.pickup=[[]]},
  p=>{p.pickup=[[0]]},
  p=>{p.pickup=[[3,'']]},
  p=>{p.pickup=[[-1,'']]},
  p=>{p.pickup=[['0','']]},
  p=>{p.pickup=[[0,''],[1,''],[0,'']]},
  // A code is no longer a bare string: it travels as a [code, phone] pair.
  p=>{p.pickup=[entry('','A12')]},
  p=>{p.pickup=[entry('',['A12'])]},
  p=>{p.pickup=[entry('',['A12','13812345678','x'])]},
  p=>{p.pickup=[entry('',['A12',13812345678])]},
  p=>{p.pickup=[entry('',pair('x'.repeat(65)))]},
  p=>{p.pickup=[entry('',pair('A12','1'.repeat(phoneLen)))]},
  p=>{p.pickup=[entry('',pair('A12','abc'))]},
  p=>{p.pickup=[entry('',pair('A12','1234'))]},
  p=>{p.pickup=[entry('',...many(pickupMax+1).map(c=>pair(c.code)))]},
  p=>{p.pickup=[entry('24:00')]},
  p=>{p.pickup=[entry(7)]}
 ];
 for(const change of bad){
  const p=structuredClone(base);change(p);
  rejects(()=>m.restore(p));
 }
 const phones=i=>pair('C'+(i+1),'139-0000-'+String(i).padStart(4,'0'));
 const p=structuredClone(base);
 p.pickup=[entry(' 930 ',pair('A12'),pair('A12'),pair('A12',' 138 1234-5678 '),pair('','13812345678')),[1,'9:5',...many(pickupMax).map((c,i)=>phones(i))]];
 const next=m.restore(p);
 assert.deepEqual(next.items[0].pickupCodes,[{code:'A12',phone:''},{code:'A12',phone:'13812345678'}]);
 assert.equal(next.items[0].pickupTime,'09:30');
 assert.deepEqual(next.items[1].pickupCodes.map(c=>c.phone).slice(0,2),['13900000000','13900000001']);
 assert.equal(next.items[1].pickupTime,'09:05');
 assert.deepEqual(m.pack(next).pickup,[entry('09:30',pair('A12'),pair('A12','13812345678')),[1,'09:05',...many(pickupMax).map((c,i)=>pair(c.code,'1390000'+String(i).padStart(4,'0')))]]);
});
