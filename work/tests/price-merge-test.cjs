'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=(file,dir='src')=>fs.readFileSync(path.join(__dirname,'../cp33-release',dir,file+'.js'),'utf8');
const noop=()=>{};
function load(dir){
  const ctx={TextDecoder,S:{items:[]},pending:[],forgetRemoval:noop,close:noop,dismiss:noop,
    fit:noop,CPLinked:{home:noop},refresh:noop,toast:noop,isPlanned:()=>false};
  ctx.window=ctx;
  return vm.runInNewContext([src('read'),src('importer'),
    src('app',dir).split('\n').filter(line=>/^const (norm|key|sameItem)=/.test(line)).join('\n'),
    src('cpp-assistant'),src('cpp-flow',dir).split('// SHARED_CPP_FLOW')[1],
    '({CPImport,readWishText,combinedRows,commitWishImport,S})'].join('\n;\n'),ctx);
}
const api=load('web');
const old={uid:'test',booth:'壹C08',title:'测试图册',circle:'原社团',quantity:4,price:32,
  heat:1,done:true,must:true,urgent:true,memo:'保留备注',pickup:true,pickupCodes:[{code:'21'}]};
const table=(header,value)=>'摊位号\t作品名\t热度\t'+header+'\n壹C08\t测试图册\t33\t'+value;
const paste=(header,value)=>api.readWishText(table(header,value)).items;
function merge(item,incoming){
  const preview=api.combinedRows([],incoming);
  const merged=api.combinedRows([item],preview);
  assert.equal(merged.length,1);
  return merged[0];
}

test('CSV 和粘贴单价只更新热度，保留手填总价、件数、领取信息和进度',async()=>{
  const data=new TextEncoder().encode('\ufeff'+table('单价（元）','9').replaceAll('\t',','));
  const csv=await api.CPImport.parse({name:'价格.csv',size:data.length,arrayBuffer:async()=>data.buffer});
  for(const incoming of [csv.items,paste('单价','9')]){
    assert.equal(incoming[0].price,9);
    assert.deepEqual({...merge(old,incoming)},{...old,heat:33});
  }
  assert.equal(old.heat,1);
});

test('手填零价、默认一件、旧版件数为空和未提供新价格时都保留总价',()=>{
  for(const quantity of [4,1,null,'']){
    const item={...old,quantity};
    assert.equal(merge(item,paste('单价','7')).price,32);
    assert.equal(merge({...item,price:0},paste('总价','52')).price,0);
    assert.equal(merge(item,paste('价格','')).price,32);
  }
});

test('有件数但没填金额时，明确的单价按分合计，总价优先，模糊价格不猜',()=>{
  const item={...old,price:null};
  assert.equal(merge(item,paste('单价','8.15')).price,32.6);
  assert.equal(merge({...item,quantity:3},paste('单价','0.10')).price,0.3);
  assert.equal(merge(item,paste('单价','无料')).price,0);
  assert.equal(merge(item,paste('总价','27.80')).price,27.8);
  assert.equal(merge(item,paste('单价\t总价','8\t29')).price,29);
  assert.equal(merge(item,paste('价格','8')).price,null);
});

test('普通导入仍可刷新价格，价格来源不会写入网页或小工具清单',()=>{
  const previous={booth:old.booth,title:old.title,price:12};
  assert.equal(merge(previous,paste('价格','8')).price,8);
  assert.equal(merge(previous,paste('价格','')).price,12);
  for(const dir of ['web','src']){
    const app=load(dir);
    const incoming=app.readWishText(table('单价','7')).items;
    app.commitWishImport(app.combinedRows([previous],incoming),1,'',1);
    assert.equal(app.S.items[0].price,7);
    assert.equal('priceBasis' in app.S.items[0],false);
  }
});
