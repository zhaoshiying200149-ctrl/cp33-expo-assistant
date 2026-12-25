'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../cp33-release/src/booth-view.js'),'utf8');

test('待逛 TXT 和复制文字保留件数、总价和零元，跳过已逛展品及私人信息',async()=>{
  const ordered=[
    {booth:'壹C08',title:'测试图册',quantity:4,price:32,heat:17,memo:'私人备注',
      pickupCodes:[{code:'CONFIDENTIAL',phone:'13800000000'}],pickupImage:'图片凭证',memoImages:['私图']},
    {booth:'壹C08',title:'已取的同摊展品',quantity:3,price:12,done:true},
    {booth:'壹C09',title:'无料',price:0},
    {booth:'壹C10',title:'未填总价',quantity:2},
    {booth:'壹C11',title:'未填件数和价格'}
  ];
  let file;
  const view=vm.runInNewContext(source+'\nBoothView',{
    Blob,S:{event:'COMICUP 33'},ordered,boothIndex:new Map(ordered.map(a=>[a.booth,{}])),
    download(blob){file=blob},close(){}
  });
  const copy=view.downloadText(true);
  assert.equal(file,undefined);
  assert.match(copy,/测试图册\s+4 件\s+总价 ¥32\s+热度 17/);
  assert.match(copy,/无料\s+总价 ¥0/);
  assert.match(copy,/未填总价\s+2 件\n/);
  assert.match(copy,/未填件数和价格$/);
  assert.doesNotMatch(copy,/已取的同摊展品|CONFIDENTIAL|13800000000|私人备注|图片凭证|私图/);
  view.downloadText();
  assert.equal(await file.text(),copy);
});
