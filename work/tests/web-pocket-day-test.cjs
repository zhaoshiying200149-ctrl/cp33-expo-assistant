'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const web=name=>read('../cp33-release/web/'+name+'.js');
const qrcode=require('../cp33-release/src/qrcode.js');
const fflate=require('../cp33-release/assets/vendor/fflate.js');
const defs='const uid='+web('app').split('const uid=')[1].split('const fresh=')[0];
const setup=[web('profiles').split('const Profiles=')[0],web('journey'),defs,web('mobile-pack'),web('mobile')].join('\n');
const points=new Map([
  ['叁E53',{x:0.3641717153284671,y:0.20685519159456117}],
  ['创001',{x:0.5,y:0.3}],['CPS75',{x:0.7,y:0.6}]
]);
const map=read('../../fusion/map.js');
const CPLinked=Function('arr','by',
  read('../../fusion/ids.js')+'\nfunction idAtPoint('+map.split('function idAtPoint(')[1].split('function reorder(')[0]+
  '\nreturn {idAtPoint,position:id=>by.get(toLinked(id))}'
)([...points].map(([id,p])=>({id,pt:[p.x*1644,p.y*1618]})),points);

function profile(day,search=''){
  const state={event:'COMICUP 33',gate:'own',ticket:'0',mode:'short',pins:{},
    custom:{...points.get('叁E53'),linked:'叁E53'},items:[{booth:'捌B13',title:'晴空'}]};
  const actions={},out={};
  const scope={
    fflate,qrcode,CPLinked,location:{search},localStorage:{getItem:()=>day,setItem:()=>{}},
    S:state,M:null,groups:[{}],actions,ready:true,isPlanned:()=>false,modeTitle:()=>'按距离',
    esc:String,ic:()=>'',button:(act,label,kind,icon,value)=>'<button data-do="'+act+'" data-v="'+value+'">'+label+'</button>',
    end:(...buttons)=>buttons.join(''),modal:(title,html)=>Object.assign(out,{title,html}),$:()=>({}),
    download:(data,name)=>Object.assign(out,{data,name})
  };
  return {...Function(...Object.keys(scope),setup+'\nreturn {m:MobilePack,webPocket,receivePocket,publicHome,linkedDay}')( ...Object.values(scope)),actions,out,state}
}

test('从网页实际生成的个人码选择正确日期，普通分享入口不带个人参数',async()=>{
  for(const day of ['26','27']){
    const {m,webPocket,publicHome,out,state,actions}=profile(day);
    const payload=m.pack(state);
    const base=publicHome();
    assert.equal(new URL(base).pathname,'/');
    assert.equal(new URL(base).search+new URL(base).hash,'');
    const link=m.encode(payload,base);
    assert.ok(link.startsWith(base+'map-035.html?day='+day+'#cp33='));
    const qr=qrcode(0,'M');qr.addData(link,'Byte');qr.make();
    webPocket();
    assert.ok(out.html.includes(qr.createSvgTag(5,20)));
    actions.savePocketFile();
    assert.ok(out.name.endsWith('12月'+day+'日.cp33.json'));
    const file=JSON.parse(await out.data.text());
    assert.equal(file.day,day);
    assert.deepEqual(file,m.decode(new URL(link).hash));
    const recipient=profile(day==='26'?'27':'26', new URL(link).search);
    assert.equal(recipient.linkedDay,day);
    recipient.receivePocket(file);
    assert.ok(recipient.out.html.includes('12 月 '+day+' 日'));
    assert.match(recipient.out.html,/data-do="acceptPocket"/);
  }
});
test('完整个人码地址最多 1450 字符，超长时改用文件',()=>{
  const {m,state,publicHome}=profile('27');
  const data=m.pack(state),base=publicHome(),normal=m.encode(data,base);
  const padded=base+'a'.repeat(1449-normal.length)+'/';
  assert.equal(m.encode(data,padded).length,1450);
  assert.equal(m.encode(data,padded+'x'),null);
});
test('跨日文件不可合并或覆盖，旧文件提示核对接收日期',()=>{
  const {m,state,receivePocket,out,actions}=profile('26');
  const before=structuredClone(state),payload=m.pack(state);
  receivePocket({...payload,day:'27'});
  assert.match(out.html,/12 月 27 日.*12 月 26 日/);
  assert.match(out.html,/data-do="lkSwitch" data-v="27"/);
  assert.doesNotMatch(out.html,/takePocket|acceptPocket/);
  actions.acceptPocket();assert.deepEqual(state,before);
  delete payload.day;
  receivePocket(payload);
  assert.match(out.html,/旧版清单未记录日期.*12 月 26 日/);
  assert.match(out.html,/data-do="acceptPocket"/);
  for(const day of [27,'28','',null])assert.throws(()=>m.restore({...payload,day}));
});
test('自定起点保留联图原始摊号，旧坐标只恢复精确匹配的摊位',()=>{
  const {m,state,receivePocket,out}=profile('27');
  for(const [linked,point] of points){
    const custom={...point,linked};
    const pack=m.pack({...state,custom});
    assert.deepEqual(pack.own,[point.x,point.y]);
    assert.equal(pack.ownLinked,linked);
    const fromCode=m.restore(m.decode(new URL(m.encode(pack,'https://example.test/')).hash));
    assert.equal(fromCode.gate,'own');
    assert.deepEqual(fromCode.custom,custom);
    delete pack.ownLinked;
    assert.deepEqual(m.restore(pack).custom,custom);
    pack.own[0]+=0.00001;
    assert.equal(m.restore(pack).gate,'0');
    receivePocket(pack);
    assert.match(out.html,/未能定位原起点/);
    assert.doesNotMatch(out.html,/自定起点/);
  }
  const payload=m.pack(state);
  for(const ownLinked of [1,'',null,{},'x'.repeat(49)])assert.throws(()=>m.restore({...payload,ownLinked}));
  assert.equal(m.restore({...payload,ownLinked:'不存在'}).custom,null);
});
