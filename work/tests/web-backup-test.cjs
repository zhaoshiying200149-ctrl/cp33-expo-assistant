'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const script=fs.readFileSync(path.join(__dirname,'../cp33-release/web/mobile-pack.js'),'utf8');
const pack=Function(script+'\nreturn MobilePack')();

test('清单文件按 UTF-8 字节校验，备注、引号和换行可以无损读回',async()=>{
  const base={v:1,event:'CP33',items:[['壹C08','画册']]};
  const notes=[[0,'引号 " 与换行\n第二行 😃',[]]];
  const extras=[[0,3,'']];
  for(const data of [base,{...base,notes},{...base,extras},{...base,notes,extras}]){
    const file=pack.fileBlob(data);
    assert.equal(file.type,'application/json');
    assert.equal(file.size,Buffer.byteLength(JSON.stringify(data)));
    assert.deepEqual(JSON.parse(await file.text()),data);
  }
});

test('场取凭证和备注图片合计超出导入上限时不会生成不可恢复的备份',()=>{
  // Reuse the same image string to test the real cap without writing a large file to disk.
  const picture='data:image/jpeg;base64,/9j/'+'A'.repeat(540000);
  const ids=Array.from({length:32},(_,i)=>i);
  const data={v:1,items:ids.map(i=>['壹C08','第'+i+'件']),
    extras:ids.map(i=>[i,2,picture]),
    notes:ids.map(i=>[i,'已有备注',[picture,picture,picture]])};
  assert.ok(ids.length*4*picture.length>pack.maxFile);
  assert.equal(pack.fileBlob(data),null);
  assert.equal(data.notes.length,32);
  assert.equal(data.notes[31][2].length,3);
});
