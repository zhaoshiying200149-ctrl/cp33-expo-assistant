'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const index=require('../cp33-release/src/catalog.js');
const raw=require('node:fs').readFileSync(__dirname+'/../cp33-release/src/catalog-data.js','utf8');
const rows=JSON.parse(raw.slice(raw.indexOf('=[')+1,raw.lastIndexOf(';')));
const one={title:'测试作品',type:'漫画',circle:'社团一',boothName:'摊位甲',author:'小明',heat:1389,booth:'叁D01-D03',event:'COMICUP 33',day:'2026-12-26',cppId:'234'};
test('嵌入的快照只含本届展品，摊位均附有可核查的 CPP 详情',()=>{
 assert.ok(rows.length>0);
 for(const r of rows){
   assert.equal(r.event,'COMICUP 33');assert.ok(r.title&&r.circle);
   assert.ok(Number.isInteger(r.heat)&&r.heat>=0);
   assert.ok(!Object.keys(r).some(name=>!['event','title','type','circle','author','heat','booth','boothName','day','cppId'].includes(name)));
   if(r.booth){
     assert.ok(r.boothName&&r.day);assert.match(index.link(r),/^https:\/\/www\.allcpp\.cn\/d\/\d+\.do#tabType=2$/);
     for(const b of index.codes(r.booth))assert.match(b,/^[壹贰叁肆伍陆柒捌]([A-Z]+|[甲乙丙丁戊己庚辛壬癸])\d+$/);
   }else assert.match(index.link(r),/^https:\/\/cp\.allcpp\.cn\/search\/djs\?search=/);
 }
 assert.equal(index.fuse(rows,rows).length,rows.length);
});
test('多词、摊位名、社团、作者、热度、全角编号、范围编号都可检索',()=>{
 for(const q of ['cp33','COMICUP 33','测试作品','摊位甲','小明','小明 社团一','1,389','热度1389','3d2','三D03','叁Ｄ０２','叁D01-D03'])assert.ok(index.matches(one,q),q);
 for(const q of ['肆D02','叁D04','同名社团','1386','测试作品 甲乙'])assert.equal(index.matches(one,q),false,q);
 assert.deepEqual(index.codes('贰A08贰A09'),['贰A08','贰A09']);
 assert.ok(index.has([{booth:'叁D02',title:one.title}],one,'3D2'));
});
test('混场、名称蹭词和相似场次不进入展品库，允许不同参展日，未知热度排最后',()=>{
 const another={...one,day:'2026-12-27',heat:2128};
 const unknown={...one,title:'测试2',day:'',heat:null,booth:''};
 const tried=index.fuse([one],[one,another,unknown,...['CP33','COMICUP 330','COMICUP CITYTOUR FU',''].map(event=>({...one,title:'cp33',event}))]);
 assert.equal(tried.length,3);assert.deepEqual(index.filter(tried,'','2026-12-27'),[another]);
 assert.deepEqual(index.filter(tried,'','known'),[another,one]);assert.deepEqual(index.filter(tried,'','','hot'),[another,one,unknown]);
 assert.equal(index.link({...unknown,cppId:'1" onclick',title:'?x=1&x=2'}),index.lookup('?x=1&x=2'));
 assert.equal(new URL(index.lookup('?x=1&x=2')).searchParams.size,1);
});
