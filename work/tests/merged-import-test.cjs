'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=file=>fs.readFileSync(path.join(__dirname,'../cp33-release/src',file+'.js'),'utf8');
const context={TextDecoder};context.window=context;
const api=vm.runInNewContext([src('read'),src('importer'),src('cpp-flow').split('// SHARED_CPP_FLOW')[1],
  '({readWishText,preview,CPImport,CPPReader})'].join('\n;\n'),context);
const snapshot=value=>JSON.parse(JSON.stringify(value));
const parse=text=>snapshot(api.readWishText(text));
const pairs=parsed=>parsed.items.map(i=>[i.booth,i.title]);
const head='摊位号\t展品名称\t类型\t热度\t筹备状态\t原作\t社团名称';
const spring='壹A02\t春天\t漫画\t136\t准备中\t甲作\t春雨社';
const joint='壹R60壹R61\t【连摊】图册\t图集\t405\t准备中\t丙作\t前进社';
const jointItems=[['壹R60','【连摊】图册'],['壹R61','【连摊】图册']];

test('有表头、无表头、短行和空格表都按展会分组，只保留 CP33',()=>{
  for(const rows of [
    ['壹A02\t春天','壹A06\t夏天'],
    ['摊位号\t作品名','壹A02\t春天','壹A06\t夏天'],
    ['摊位号 作品名','壹A02 春天','壹A06 夏天'],
    [head,spring,spring.replace('春天','夏天')],
    [spring,spring.replace('春天','夏天')]
  ]){
    const [prev,current]=rows.splice(-2);
    const result=parse([...rows,'COMICUP 32',prev,'COMICUP 33',current,'COMICUP 34',prev].join('\n'));
    assert.deepEqual(result.items.map(i=>i.title),['夏天']);
    assert.throws(()=>parse([...rows,'COMICUP 32',prev].join('\n')),/COMICUP 33/);
  }
});

test('展会列与日期列优先，作品标题里的场次不会改变分组',()=>{
  const data=parse('展会\t日期\t作品名\t摊位号\nCOMICUP 32\t2025-12-26\t旧作\t壹A02\nCP33\t2026-12-27\t新作\t壹A06');
  assert.deepEqual(data.days,['2026-12-27']);
  assert.deepEqual(pairs(data),[['壹A06','新作']]);
  const works=parse('作品名\t摊位号\nCOMICUP 32 纪念册\t壹A06\n作品二\t壹A06');
  assert.deepEqual(pairs(works),[['壹A06','COMICUP 32 纪念册'],['壹A06','作品二']]);
  const dated=parse(['COMICUP 33 国家会展中心 2026-02-30',head,spring,
    'COMICUP 33 国家会展中心 2026-12-26',head,joint,'COMICUP 33 2026-12-27',head].join('\n'));
  assert.deepEqual(dated.days,['2026-12-26']);
});

test('混合空格与制表符保留中间的短行及同摊不同作品',()=>{
  for(const input of [
    '壹A02\t春天\n壹A02 夏天\n贰D03\t秋天',
    '摊位号\t作品名\n壹A02\t春天\n壹A02 夏天\n贰D03\t秋天',
    [spring,'壹A02 夏天','贰D03\t秋天'].join('\n'),
    [head,spring,'壹A02 夏天','贰D03\t秋天'].join('\n')
  ]){
    assert.deepEqual(pairs(parse(input)),[['壹A02','春天'],['壹A02','夏天'],['贰D03','秋天']]);
  }
});

test('连摊在空格表、卡片、错行、无表头和带价格表格中仍按一件计数',()=>{
  for(const input of [
    joint,joint.replaceAll('\t',' '),joint.replace('壹R60','壹R60 ').replaceAll('\t',' '),
    '壹R60 壹R61 【连摊】图册','【连摊】图册\t壹R60/壹R61',
    '作品名：【连摊】图册\n摊位号：壹R60壹R61','展品名称：【连摊】图册\nCOMICUP 33【壹R60壹R61】',
    [head,joint.replace('\t','\t\n')].join('\n'),
    [head,'壹R60壹R61\t','【连摊】图册','图集\t405\t准备中\t丙作\t前进社'].join('\n')
  ]){
    const data=parse(input);
    assert.deepEqual(pairs(data),jointItems,input);
    assert.equal(data.exhibits,1,input);
  }
  const data=parse(joint+'\t￥30');
  assert.deepEqual(data.items.map(i=>[i.heat,i.price]),[[405,30],[405,30]]);
  assert.deepEqual(snapshot(api.CPPReader.booths('1R60／１Ｒ６１')),['壹R60','壹R61']);
  assert.deepEqual(snapshot(api.CPPReader.booths('壹R60ABC')),[]);
});

test('预览显示一件展品、两个摊位和两条记录，没有错误的原文件数提示',()=>{
  let html='';
  const merge={};
  Object.assign(context,{mk:x=>x,valid:()=>true,combinedRows:(a,b)=>a.concat(b),S:{items:[]},esc:String,
    format:String,button:()=>'',end:()=>'',modal:(_,body)=>{html=body},$:id=>id==='cppMerge'?merge:id==='cppJoint0'?{value:'all'}:null,actions:{}});
  api.preview(parse(['共1件展品',head,joint].join('\n')));
  assert.match(html,/1 件展品 · 2 个摊位/);
  assert.match(html,/2 条记录/);
  assert.doesNotMatch(html,/原文标有/);
});

test('文件上传和粘贴使用相同的连摊、错误行、去重与场次判断',async()=>{
  const raw=[head,'COMICUP 32',spring,'COMICUP 33',joint,joint,'待定\t待定作品','壹R60ABC\t错误作品'].join('\n');
  const bytes=new TextEncoder().encode(raw);
  const file={name:'fixture.tsv',size:bytes.length,arrayBuffer:async()=>bytes.buffer};
  for(const data of [parse(raw),snapshot(await api.CPImport.parse(file))]){
    assert.deepEqual(pairs(data),jointItems);
    assert.equal(data.exhibits,1);
    assert.equal(data.duplicates,2);
    assert.equal(data.skipped-data.duplicates,2);
    assert.match(data.issues.join('\n'),/第 7 行，摊位号待定/);
    assert.match(data.issues.join('\n'),/第 8 行，摊位号无法识别 · 壹R60ABC/);
  }
});

test('Excel 助手按作品显示总件数，按摊位导出并可完整回读',async()=>{
  const elements=new Map();
  const node=()=>({textContent:'',children:[],classList:{toggle(){},remove(){},add(){}},
    append(...children){this.children.push(...children)},querySelector(){return {}}});
  const get=id=>{if(!elements.has(id))elements.set(id,node());return elements.get(id)};
  const document={getElementById:get,createElement:node,addEventListener(){}};
  const companion=fs.readFileSync(path.join(__dirname,'../xlsx-companion/main.js'),'utf8');
  const app=src('app'),utils=app.slice(app.indexOf('const norm=s=>'),app.indexOf('const mk=o=>'));
  const combined=src('cpp-assistant').slice(src('cpp-assistant').indexOf('function importKey(a)'));
  const select=vm.runInNewContext([utils,combined,companion,'selectFile'].join('\n;\n'),{...api,document});
  async function load(raw){
    const bytes=new TextEncoder().encode(raw);
    await select({name:'works.tsv',size:bytes.length,arrayBuffer:async()=>bytes.buffer});
    assert.equal(get('state').textContent,'');
    assert.equal(get('nItem').textContent,'1');
  }
  await load(head+'\n'+joint);
  assert.equal(get('nBooth').textContent,'2');
  assert.equal(get('pageMeta').textContent,'2 条记录');
  assert.deepEqual(pairs(parse(get('data').value)),jointItems);
  await load(head+'\n'+spring);
  assert.equal(get('nBooth').textContent,'1');
  assert.equal(get('pageMeta').textContent,'1 件');
});

test('连摊默认全选，单独选择只改变同一原始行，预览、合并数量和确认清单同步',()=>{
  const nodes={cppJoint0:{value:'all'},cppSummary:{},cppRows:{},cppRecordCount:{},cppMerge:{},replace:{checked:false}};
  const combined=src('cpp-assistant').slice(src('cpp-assistant').indexOf('function importKey(a)'));
  const state={items:[{booth:'壹R60',title:'【连摊】图册',circle:'前进社',done:true}]};
  let html='',saved;
  const runtime={
    mk:x=>x,valid:()=>true,key:s=>s,sameItem:x=>JSON.stringify([x.booth,x.title,x.circle||'']),
    S:state,esc:String,format:String,button:()=>'',end:()=>'',modal:(_,body)=>{html=body},$:id=>nodes[id],actions:{},
    save:(rows,prior,event,count)=>{saved={rows:snapshot(rows),count}}
  };
  const show=vm.runInNewContext([combined,src('cpp-flow').split('// SHARED_CPP_FLOW')[1],
    'commitWishImport=save;preview'].join('\n;\n'),runtime);
  const source=parse([head,joint,spring.replace('春天','【连摊】图册')].join('\n'));
  assert.deepEqual(source.jointGroups,[[0,1]]);
  show(source);
  assert.match(html,/select [^>]*id="cppJoint0"/);
  assert.match(html,/全部保留 · 壹R60、壹R61/);
  assert.match(nodes.cppMerge.textContent,/新增 2 条记录，合并已有 1 条记录/);
  nodes.cppJoint0.value='壹R60';nodes.cppJoint0.onchange();
  assert.equal(nodes.cppSummary.textContent,'2 件展品 · 2 个摊位');
  assert.equal(nodes.cppRecordCount.textContent,'2 条记录');
  assert.match(nodes.cppMerge.textContent,/新增 1 条记录，合并已有 1 条记录/);
  assert.doesNotMatch(nodes.cppRows.innerHTML,/壹R61/);
  assert.match(nodes.cppRows.innerHTML,/壹A02/);
  assert.equal(state.items.length,1);
  runtime.actions.confirm();
  assert.equal(saved.rows.length,2);
  assert.equal(saved.rows[0].done,true);
  assert.equal(saved.count,2);
  nodes.cppJoint0.value='壹R61';nodes.cppJoint0.onchange();
  assert.match(nodes.cppMerge.textContent,/新增 2 条记录，合并已有 0 条记录/);
  nodes.replace.checked=true;nodes.replace.onchange();runtime.actions.confirm();
  assert.deepEqual(saved.rows.map(i=>i.booth),['壹R61','壹A02']);
  nodes.cppJoint0.value='all';nodes.cppJoint0.onchange();
  assert.equal(nodes.cppSummary.textContent,'2 件展品 · 3 个摊位');
  runtime.actions.confirm();
  assert.equal(saved.rows.length,3);
  show(parse('壹A02 同名作品\n壹A06 同名作品'));
  assert.doesNotMatch(html,/data-joint/);
});
