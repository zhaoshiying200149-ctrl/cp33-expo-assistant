'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replace(/\r\n?/g,'\n');
const shared=file=>read('../cp33-release/src/'+file+'.js');
const wishBuild=require('./import-build.cjs');
const ctx={};ctx.window=ctx;
const source=[
  read('paste-fields.js'),read('cpp-flow.js'),
  shared('read').split('  const tag=n=>')[0]+'\nroot.CPPReader=Object.freeze({fromText,fromTable,parseLines,booth,booths,canonicalCode,needsCompanyPrefix,amount,clipboardText});})(window);',
  shared('importer').split('  // Decode only the visible sheets')[0]+'\nroot.CPImport=Object.freeze({paste});})(window);',
  wishBuild.paste(shared('cpp-flow').split('// SHARED_CPP_FLOW')[1]),
  shared('app').split('\n').filter(line=>/^const (norm|key|sameItem)=/.test(line)).join('\n'),
  'function importKey(a)'+shared('cpp-assistant').split('function importKey(a)')[1],
  '({readWishText,combinedRows})'
].join('\n;\n');
const {readWishText:parse,combinedRows}=vm.runInNewContext(source,ctx);
const sample='09:53\nCp33 新刊:星球手记\n星星\nSTAR\n总热度 639\n图集 · Cp33 新刊:星球手记\n原作：星空之旅\n乙女 星空之旅 星星\n推荐 心愿单 线上申领 策划中\n上传人 作者\n模拟用户 模拟用户\n展品详情 图文试阅 参展信息 REPO\nCOMICUP 33 摊位号：肆己 13\n2026-12-26 摊位名：灯塔小卖部';
function triple(s){
  const r=parse(s).items;
  assert.equal(r.length,1,s);
  return [r[0].booth,r[0].heat,r[0].circle];
}
for(const s of [
  sample,
  sample.replace(/\n/g,' '),
  '摊位号：肆己13 摊位名：灯塔小卖部 总热度：639',
  '摊位号：肆己13摊位名：灯塔小卖部总热度639',
  '摊位号 肆己13 摊位名 灯塔小卖部 总热度 639',
  '肆己13 摊位名：灯塔小卖部 总热度639',
  '摊位号：肆己13\n总热度639\n社团名称：灯塔小卖部',
  '总热度 639\nCOMICUP 33\n2026-12-26\n摊位号：肆 己 １３\n摊位名：灯塔小卖部',
  '总热度\n639\n摊位号\n肆己 13\n摊位名\n灯塔小卖部',
  '摊位号 热度 摊位名\n肆己 13 639 灯塔小卖部',
  '摊位号\n热度\n摊位名\n肆己13\n639\n灯塔小卖部',
  '摊位号 摊位名 热度\n肆己13 灯塔小卖部 639',
  '摊位号\t摊位名\t热度\n肆己13\t灯塔小卖部\t639'
])assert.deepEqual(triple(s),['肆己13',639,'灯塔小卖部'],s);
const card=parse(sample).items[0];
assert.equal(card.title,'Cp33 新刊:星球手记');assert.equal(card.day,'2026-12-26');
assert.equal(card.original,'星空之旅');assert.equal(card.type,'图集');
assert.equal(parse(sample+'\n'+sample).items.length,2);
assert.deepEqual(triple('摊位号: 壹C08 热度: 0 摊位名: 星光社'),['壹C08',0,'星光社']);
assert.deepEqual(triple('摊位号：肆己13 摊位名：S TEST 总热度：1.2万'),['肆己13',12000,'S TEST']);
// Mimic clipped titles, multi-word names and two booths with two works
// each, without keeping a transcription of a personal wishlist.
const rows=Array.from({length:24},(_,i)=>[
  '壹C'+String(i+1).padStart(2,'0'),'【首发】第 '+(i+1)+' 本',i%2?'漫画':'图集',
  10+i*37,i%3?'仅供现场':'策划中','星空之旅','Studio 第 '+(i+1)+' 号'
]);
rows[4][0]='壹R60壹R6…';
rows[10][0]=rows[11][0]='叁乙53';
rows[12][0]=rows[13][0]='肆D15';
rows[12][1]=rows[13][1]='【新刊';
rows[12][6]=rows[13][6]='月光社';
const header='摊位号 展品名称 类型 热度 筹备状态 原作 社团名称'.split(' ');
for(const sep of ['\t',' ','\n','flat']){
  const raw=('我的心愿单列表 3\nCOMICUP 33 国家会展中心（上海） 2026-12-27\n共24件展品\n'+[header,...rows].map(r=>r.join(sep==='flat'?' ':sep)).join('\n')).replace(/\n/g,sep==='flat'?' ':'\n');
  const data=parse(raw);
  assert.equal(data.expected,24);assert.equal(data.days[0],'2026-12-27');
  assert.equal(data.items.length,24);assert.equal(combinedRows([],data.items).length,24);
  assert.equal(combinedRows(data.items,data.items).length,24);
  assert.equal(new Set(data.items.map(a=>a.booth)).size,22);
  assert.equal(data.items[4].published,rows[4][0]);
  for(const [i,r] of rows.entries()){
    const a=data.items[i];assert.deepEqual([a.booth,a.heat,a.circle,a.day],[i===4?'壹R60':r[0],r[3],r[6],'2026-12-27']);
  }
}
for(const [v,out] of Object.entries({'壹创摊16':'壹创16','创摊 98':'壹创98','5.1馆 CPB 15':'CPB15','6.1馆 17':'CPA17','企业馆CPS45':'CPS45','企A7':'CPA07','企业17':'','壹A01':'壹A01','肆己13':'肆己13','CP33':'','1H40':'壹H40'})){
  assert.equal(ctx.CPPReader.booth(v),out,v);
}
assert.equal(parse('壹B82 32 1080p 第3版').items[0].heat,null);
assert.equal(parse('壹B82 有 空格的标题 2026').items[0].heat,null);
assert.equal(parse('1B12 2S16').items.length,2);
assert.equal(parse('创摊 98\n企业馆 CPS 45\n肆己 13').items.map(a=>a.booth).join(' '),'壹创98 CPS45 肆己13');
assert.equal(parse('摊位号\t类型\t摊位名\t热度\n壹C08\t漫画\t月光社\t103').items[0].circle,'月光社');
assert.equal(parse('名称,摊号,热度,社团,单价\n"第一,本",壹B82,36,作者,46').items[0].title,'第一,本');
assert.equal(parse('摊位号 作品名 热度 壹B82 一 100 壹D34 二 251').items[1].heat,251);
assert.throws(()=>parse('COMICUP 32\n总热度90\n摊位号：壹D12\n摊位名：另一届'));
assert.throws(()=>parse('09:53\nCOMICUP 33\n2026-12-26\n摊位号：未定\n摊位名：暂未公布\n热度：982'));
assert.throws(()=>parse('COMICUP 33\n2026-12-26\n总热度 639'));
for(const input of [
  '作品名：连摊手册\n摊位号：壹R60壹R61',
  '摊位号：壹R60/壹R61 摊位名：星光社 总热度：135',
  header.join('\t')+'\n壹R60壹R61\t连摊手册\t漫画\t135\t策划中\t作品\t星光社',
  header.join(' ')+'\n壹R60壹R61 连摊手册 漫画 135 策划中 作品 星光社'
]){
  const result=parse(input);
  assert.equal(result.exhibits,1);
  assert.equal(result.items.map(i=>i.booth).join('+'),'壹R60+壹R61');
  assert.equal(result.jointGroups[0].join(','),'0,1');
}
console.log('CPP paste tests passed: detail, 24-item spreadsheet as TSV and spaced text, aliases, dates, deduplication, bad input and legacy formats.');
