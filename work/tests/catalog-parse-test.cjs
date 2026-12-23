'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../cp33-release/src/catalog-parse.js');
const {parse}=globalThis.CPDirectoryParse;
const card=(show='COMICUP 33',title='（cp33首发）【原创】春日',heat='2,837')=>
  ['图文志',title,'[ 测试社团 ]','上传者: 小禾','参展: '+show,'热度: '+heat,'#春日'].join('\n');
const head=['图文志·（cp33首发）【原创】春日','总热度 2837','展品详情','参展信息','REPO','参展状态','活动名称','活动日期','摊位名','摊位号'];
const row=['直参','COMICUP 33','2026-12-26','一亩花田','叁D04'];
const tail=['作者 个人创作','小禾','展品 19 | 读者 64'];
const sample={title:'（cp33首发）【原创】春日',booth:'',circle:'测试社团',boothName:'',heat:2837,author:'小禾',event:'COMICUP 33',day:'',type:'图文志'};
test('CPP 搜索卡片没有摊号时不猜测，保留标点',()=>{
  assert.deepEqual(parse(card()),[sample]);
  assert.deepEqual(parse(card('Ｃｏｍｉｃｕｐ３３').replace(/\n/g,'\r\n').replace('上传者: ','上传者：\n').replace('热度: ','热度：\n')),[sample]);
});
test('明确活动名称才能入库，标题、描述、简称和其他场次不算',()=>{
  for(const show of ['CP33','CP 33','33','COMICUP 333','COMICUP 33F','COMICUP 32','我想参加 COMICUP 33','COMICUP 33 新刊','其他活动']){
    assert.deepEqual(parse(card(show,'COMICUP 33 参展')+'\n展品介绍：COMICUP 33\nCOMICUP 33'),[],show);
  }
  assert.deepEqual(parse('漫画\n作品1\n作品说明\nCOMICUP 33\n热度 68'),[]);
});
test('多张搜索卡片、多活动和不同热度不会串行',()=>{
  const text=[card('COMICUP 32【壹C09】 COMICUP 33【贰戊03】'),card('COMICUP 32','乱入作品','100'),card('COMICUP 33、COMICUP 32【叁H31】','作品二','0')].join('\n');
  assert.deepEqual(parse(text),[{...sample,booth:'贰戊03'},{...sample,title:'作品二',heat:0}]);
  assert.deepEqual(parse(card('COMICUP 32\nCOMICUP 33\nCOMICUP 31')),[sample]);
  assert.deepEqual(parse(card('COMICUP33【未公布】')),[sample]);
});
test('热度仅从明确热度字段取值，缺失不会把读者数或日期当热度',()=>{
  const extra='\n展品 42 | 读者 2018\n2026-12-26\n9,888';
  assert.equal(parse(card().replace('热度: 2,837','')+extra)[0].heat,null);
  assert.equal(parse(card('COMICUP33','名称','--')+extra)[0].heat,null);
  assert.equal(parse(card('COMICUP33','名称','1.2万'))[0].heat,12000);
});
test('详情页参展表按标题、摊位和作者生成搜索条目',()=>{
  const got=parse([...head,...row,...tail].join('\n'));
  assert.deepEqual(got,[{...sample,circle:'',day:'2026-12-26',boothName:'一亩花田',booth:'叁D04'}]);
});
test('详情页多场次、双日不同摊位、按制表符复制不串行',()=>{
  const old=['直参','COMICUP 32','2026-05-01','无关摊位','壹A19'];
  const next=['委参','COMICUP33','2026/12/27','第二天摊位','2馆b33'];
  const got=parse([...head.slice(0,5),head.slice(5).join('\t'),old.join('\t'),row.join('\t'),next.join('\t'),...tail].join('\n'));
  assert.deepEqual(got.map(r=>[r.day,r.booth,r.boothName]),[['2026-12-26','叁D04','一亩花田'],['2026-12-27','贰B33','第二天摊位']]);
  assert.deepEqual(parse([...head,...old,...tail].join('\n')),[]);
});
test('缺摊位号、缺摊位名、活动日期错误或无活动表时不移用其他内容',()=>{
  const event=a=>parse([...head,...a,...tail].join('\n'));
  assert.equal(event(row.slice(0,4))[0].booth,'');
  assert.equal(event([...row.slice(0,4),'未公布'])[0].booth,'');
  assert.equal(event([[...row.slice(0,3),'',row[4]].join('\t')])[0].boothName,'');
  assert.deepEqual(event(['直参','COMICUP 33','2026-11-18','测试','壹A06']),[]);
  assert.deepEqual(parse(['漫画·作品','总热度 119',...row].join('\n')),[]);
});
test('空输入和重复复制',()=>{
  assert.deepEqual(parse(''),[]);
  assert.deepEqual(parse(null),[]);
  assert.deepEqual(parse(card()+'\n'+card()),[sample]);
});
test('摊位连号保留完整区间，社团名与摊位名分别保存',()=>{
  for(const code of ['叁D01-D03','叁D01-叁D03','叁D01-03','CPA66-CPA67']){
    const input=[...head,...row.slice(0,4),code,'社团名称：一片森林',...tail].join('\n');
    assert.deepEqual(parse(input),[{...sample,circle:'一片森林',booth:code,boothName:'一亩花田',day:'2026-12-26'}]);
  }
  assert.equal(parse(card('COMICUP 33【叁D01-D03】'))[0].booth,'叁D01-D03');
});
test('详情页排除已退摊、已撤展和 CITYTOUR 行，不回退到页面简介',()=>{
  const tour=['直参','COMICUP CITYTOUR FU','2026-12-26','不可选','壹D16'];
  const removed=['已退摊',...row.slice(1)];
  const inactive=[...row.slice(0,4),'摊主已退摊'];
  assert.deepEqual(parse([...head,...tour,...removed,...inactive,...tail,'参展: COMICUP 33'].join('\n')),[]);
  assert.equal(parse([...head,...tour,...removed,...inactive,...row,...tail].join('\n')).length,1);
  assert.deepEqual(parse(card('COMICUP 33\n已退摊')),[]);
  assert.deepEqual(parse(card('COMICUP CITYTOUR FU')),[]);
  assert.deepEqual(parse([...head,...row,'摊主已退摊',...tail].join('\n')),[]);
  assert.deepEqual(parse(card('COMICUP 33 COMICUP CITYTOUR FU')),[sample]);
  assert.deepEqual(parse(card('COMICUP CITYTOUR FU COMICUP 33')),[sample]);
});
test('不把未识别类别的活动配给上一张卡片',()=>{
  const broken=card().replace('图文志','未知类别');
  assert.deepEqual(parse(card('COMICUP 32','过往作品')+'\n'+broken),[]);
});
