'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const same=(actual,expected)=>assert.equal(JSON.stringify(actual),JSON.stringify(expected));
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=name=>fs.readFileSync(path.join(__dirname,'../cp33-release/src',name+'.js'),'utf8');
const context={};context.window=context;context.globalThis=context;
const parse=vm.runInNewContext([src('read'),src('importer'),src('cpp-flow').split('// SHARED_CPP_FLOW')[1],'readWishText'].join('\n;\n'),context);
const booths=vm.runInNewContext(src('read')+'\nCPPReader.booths',context);

const header='摊位号\t展品名称\t类型\t热度\t筹备状态\t原作\t社团名称';
const rows=[
  ['壹C06','作品甲','漫画','10','策划中','原作甲','社团甲'],
  ['壹R27','作品乙','漫画','20','仅供现场','原作乙','社团乙'],
  ['壹R60壹R61','连摊作品','漫画','30','仅供现场','原作丙','社团丙'],
  ['贰F56','作品丁','图集','40','仅供现场','原作丁','社团丁']
];
const tsv=list=>list.map(row=>row.join('\t')).join('\n');
const spaces=list=>list.map(row=>row.join(' ')).join('\n');
const full=[ 'COMICUP 33          国家会展中心（上海）          2026-12-27','共4件展品',header,...rows.map(r=>r.join('\t')) ].join('\n');

function titles(data){return data.items.map(item=>[item.booth,item.title])}

test('连写摊位号会拆成两个摊位',()=>{
  same(booths('壹R60壹R61'),['壹R60','壹R61']);
  same(booths('壹R60/壹R61'),['壹R60','壹R61']);
  same(booths('壹R60'),['壹R60']);
  same(booths('壹R60ABC'),[]);
});

test('整表复制、去掉开头两行、带表头的部分行都能识别连写摊位',()=>{
  for(const text of [full, header+'\n'+tsv(rows), header+'\n'+tsv([rows[1],rows[2],rows[3]])]){
    const data=parse(text);
    assert.equal(data.items.filter(item=>item.title==='连摊作品').map(item=>item.booth).join('+'),'壹R60+壹R61');
    assert.equal(data.items.find(item=>item.booth==='壹R27').circle,'社团乙');
    assert.equal((data.issues||[]).length,0);
  }
  assert.equal(parse(full).exhibits,4);
  assert.equal(parse(full).items.length,5);
});

test('没有表头的制表符行和空格分隔行也能识别连写摊位',()=>{
  for(const text of [tsv(rows), tsv([rows[1],rows[2]]), spaces(rows), ['COMICUP 33 国家会展中心','共4件展品',header.replace(/\t/g,' '),...rows.map(r=>r.join(' '))].join('\n')]){
    const data=parse(text);
    assert.ok(data.items.some(item=>item.booth==='壹R60'&&item.title==='连摊作品'),text);
    assert.ok(data.items.some(item=>item.booth==='壹R61'&&item.title==='连摊作品'),text);
    assert.equal(data.items.find(item=>item.booth==='壹R27').circle,'社团乙');
  }
});

test('没有表头时，短行会导入，待定和拆不开的摊位号会留下原因',()=>{
  const mixed=parse('壹C06\t作品甲\t漫画\t10\t策划中\t原作甲\t社团甲\n壹R27\t短行作品\n贰F56\t作品丁\t图集\t40\t仅供现场\t原作丁\t社团丁');
  same(titles(mixed),[['壹C06','作品甲'],['壹R27','短行作品'],['贰F56','作品丁']]);

  const pending=parse('壹C06\t作品甲\t漫画\t10\t策划中\t原作甲\t社团甲\n待定\t未定作品\t漫画\t9\t策划中\t原作\t社团\n贰F56\t作品丁\t图集\t40\t仅供现场\t原作丁\t社团丁');
  same(titles(pending),[['壹C06','作品甲'],['贰F56','作品丁']]);
  assert.match(pending.issues.join('\n'),/待定/);

  const pendingSpaces=parse('壹C06 作品甲 漫画 10 策划中 原作甲 社团甲\n待定 未定作品 漫画 9 策划中 原作 社团\n贰F56 作品丁 图集 40 仅供现场 原作丁 社团丁');
  same(titles(pendingSpaces),[['壹C06','作品甲'],['贰F56','作品丁']]);
  assert.match(pendingSpaces.issues.join('\n'),/待定/);

  const bad=parse(header+'\n壹C06\t作品甲\n壹R60ABC\t拆不开\n贰F56\t作品丁');
  same(titles(bad),[['壹C06','作品甲'],['贰F56','作品丁']]);
  assert.match(bad.issues.join('\n'),/壹R60ABC/);
});
