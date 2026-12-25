'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8').replace(/\r\n?/g,'\n');
const shared=name=>read('cp33-release/src/'+name+'.js');
function reader(mini=false){
  const ctx={TextDecoder};ctx.window=ctx;
  const flow=shared('cpp-flow').split('// SHARED_CPP_FLOW')[1];
  const source=[shared('read'),shared('importer')];
  if(mini)source.push(read('xhs-review/paste-fields.js'),read('xhs-review/cpp-flow.js'),
    require('../xhs-review/import-build.cjs').paste(flow));
  else source.push(flow);
  return vm.runInNewContext([...source,'({readWishText,CPImport,CPPReader})'].join('\n;\n'),ctx);
}
const web=reader(),mini=reader(true);
const rows=['摊位号\t作品名\t热度','壹C08\t明信片\t10','CPG01\t动画教室\t20','CPS75\t挂件\t30'];
const expected=[['壹C08','明信片',10],['CPG01','动画教室',20],['CPS75','挂件',30]];
const details=data=>Array.from(data.items,i=>[i.booth,i.title,i.heat]);
const booths=data=>Array.from(data.items,i=>i.booth);
const wrap=['摊位号 展品名称 类型 热度 筹备状态 原作 社团名称','壹C08 明信片 漫画 10 策划中 甲 甲社',
  'CPG01 动画教室 其他 20 策划中 乙 乙社','CPS75 挂件 其他 30 准备中 丙 丙社'];

for(const [app,{readWishText:parse}] of [['网页',web],['小红书',mini]]){
  test(app+'粘贴保留 CPG01 和后续行，兼容全角、大小写、不同分隔符',()=>{
    for(const sep of ['\t',' ', ',']){
      const raw=rows.join('\n').replaceAll('\t',sep);
      assert.deepEqual(details(parse(raw)),expected);
      assert.deepEqual(details(parse(raw.replace('CPG01','ｃｐｇ０１'))),expected);
    }
    assert.deepEqual(booths(parse('CPG01 动画教室\n壹C08 明信片')),['CPG01','壹C08']);
    assert.deepEqual(booths(parse('壹C08 明信片\nCPG01 动画教室')),['壹C08','CPG01']);
    assert.deepEqual(booths(parse('CPS75\nCPG01\nCPC01')),['CPS75','CPG01','CPC01']);
  });
  test(app+'整行、扁平及多行心愿单均保留中间的 CPG01',()=>{
    for(const sep of ['\n',' '])assert.deepEqual(details(parse(wrap.join(sep))),expected);
    assert.deepEqual(details(parse(wrap.join('\n').replace('CPG01 ','CPG01\n'))),expected);
  });
  test(app+'仍按展会分组并检查显式展会列',()=>{
    for(const other of ['COMICUP 32','CPG02','CPGZ01','展会：CPG01']){
      const raw=[rows[0],other,rows[2],rows[1],'CP33',rows[2],rows[3],other,rows[1]].join('\n');
      assert.deepEqual(details(parse(raw)),expected.slice(1));
    }
    const raw='摊位号\t作品名\t展会\n壹C08\t明信片\tCPG01\nCPG01\t动画教室\tCOMICUP 33\nCPS75\t挂件\tCP33';
    assert.deepEqual(booths(parse(raw)),['CPG01','CPS75']);
    assert.throws(()=>parse('CPG02\nCPG01 动画教室\nCPS75 挂件'),/COMICUP 33/);
  });
}
test('CSV、TSV 文件与 Excel 共用的 sheet 解析不会切换场次或丢失日期',async()=>{
  for(const [ext,sep] of [['csv',','],['tsv','\t']]){
    const raw=['COMICUP 33 国家会展中心 2026-12-27',...rows].join('\r\n').replaceAll('\t',sep);
    const bytes=new TextEncoder().encode(raw);
    const result=await web.CPImport.parse({name:'fixture.'+ext,size:bytes.length,arrayBuffer:async()=>bytes.buffer});
    assert.deepEqual(details(result),expected);
    assert.deepEqual(Array.from(result.days),['2026-12-27']);
  }
});
