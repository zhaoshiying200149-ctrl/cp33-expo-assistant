'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=name=>fs.readFileSync(path.join(__dirname,'../cp33-release/src',name+'.js'),'utf8');
const context={};context.window=context;
const read=vm.runInNewContext([source('read'),source('importer'),
  source('cpp-flow').split('// SHARED_CPP_FLOW')[1],'readWishText'].join('\n;\n'),context);
const parse=text=>JSON.parse(JSON.stringify(read(text)));

// Only synthetic wishlist entries belong in the repository.
const head='摊位号\t展品名称\t类型\t热度\t筹备状态\t原作\t社团名称';
const rows=['COMICUP 33          国家会展中心（上海）          2026-12-27\t\t\t\t\t\t','共3件展品\t\t\t\t\t\t',head,
  '壹A02\t','【样例甲】春天2020','漫画\t136\t策划中\t甲作\t春雨社',
  '壹A06\t','【cp33首发】甲乙｜夏天','图集\t860\t准备中\t乙作\t夏日社',
  '贰戊41\t','【秋天】  双空格','漫画\t338\t策划中\t丙作\t秋风社'];
const sample='【'+rows.join('\\\n')+'】';
const expected=[
  {booth:'壹A02',title:'【样例甲】春天2020',type:'漫画',heat:136,status:'策划中',original:'甲作',circle:'春雨社',price:null},
  {booth:'壹A06',title:'【cp33首发】甲乙｜夏天',type:'图集',heat:860,status:'准备中',original:'乙作',circle:'夏日社',price:null},
  {booth:'贰戊41',title:'【秋天】  双空格',type:'漫画',heat:338,status:'策划中',original:'丙作',circle:'秋风社',price:null}
];
function check(raw){
  const data=parse(raw);
  assert.deepEqual(data.items,expected);
  assert.equal(data.event,'COMICUP 33');
  assert.deepEqual(data.days,['2026-12-27']);
  assert.equal(data.expected,3);
  assert.equal(data.skipped,0);
  assert.equal(data.duplicates,0);
}
test('CPP 错行表格识别外层括号、行尾反斜杠与空单元格，保留作品名内的标点和空格',()=>{
  check(sample);
  check(rows.join('\\\r\n'));
  check(rows.join('\n'));
  check(rows.join('\t＼\n'));
  check(sample.replaceAll('\t',' '));
  check(sample.replace(head+'\\',head));
});
test('键盘压平换行或制表符后仍按展品字段分组',()=>{
  check(rows.join('\\'));
  check(sample.replaceAll('\n',' ').replaceAll('\t',' '));
  check(rows.join(' '));
  check(rows.join('\t'));
  check(rows.join(' ').replaceAll('\t',' '));
});
test('错行表格不串入其他场次，同摊不同作品保留，重复条目计数',()=>{
  assert.throws(()=>parse(sample.replace('COMICUP 33','COMICUP 32')),/COMICUP 33/);
  const data=parse([...rows,...rows.slice(3,6)].join('\\\n').replace('壹A06','壹A02'));
  assert.equal(data.items.length,3);
  assert.equal(data.items[1].booth,'壹A02');
  assert.equal(data.items[1].title,expected[1].title);
  assert.equal(data.duplicates,1);
});
test('预览只展示有有效展品的 CP33 场次日期，不从作品名或其他场次提取',()=>{
  const group=(event,day,entries)=>[
    event+' 国家会展中心（上海） '+day,head,...entries
  ];
  const data=parse([
    ...group('COMICUP 32','2025-12-26',rows.slice(3,6)),
    ...group('COMICUP 33','2026-12-26',rows.slice(3,6)),
    ...group('COMICUP 33','2026-12-26',rows.slice(6,9)),
    ...group('COMICUP 33','2026-12-27',rows.slice(9)),
    ...group('COMICUP 33','2026-12-28',[]),
    ...group('COMICUP 34','2027-12-25',rows.slice(9))
  ].join('\n'));
  assert.deepEqual(data.items,expected);
  assert.deepEqual(data.days,['2026-12-26','2026-12-27']);
  for(const day of ['','2026-02-30']){
    const raw=sample.replace('2026-12-27',day).replace('春天2020','春天 2026-12-27');
    assert.deepEqual(parse(raw).days,[]);
  }
});
test('完整 TSV 的反斜杠、引号内换行及括号照常保留，简单摊号列表仍可识别',()=>{
  const data=parse(head+'\n壹A02\t"【甲】A\\B\n第二行"\t漫画\t100\t准备中\t甲作\t【社团】');
  assert.equal(data.items[0].title,'【甲】A\\B\n第二行');
  assert.equal(data.items[0].circle,'【社团】');
  assert.deepEqual(parse('1B12\n2S16').items.map(it=>it.booth),['壹B12','贰S16']);
  assert.equal(parse('【贰W36】作品三').items[0].title,'作品三');
});
