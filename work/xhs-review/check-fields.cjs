'use strict';
// Run: node check-fields.cjs [detail.jpg table.jpg]
// Both file arguments are optional. Private screenshots never enter the zip.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

async function run() {
  const inputs = process.argv.slice(2);
  assert([0, 2].includes(inputs.length), 'Pass both screenshots, or neither');
  const browser = await chromium.launch({channel:'chrome', headless:true});
  try {
    const page = await browser.newPage();
    await page.route('**/*', route => route.abort());
    for (const file of ['shot-scan.js', 'shot-fields.js', 'shot-labels.js']) {
      await page.addScriptTag({path:path.join(__dirname,file)});
    }
    const codes = ['创摊11','创35','企业01','企99','CPS75','CPA53','CPB07','壹创51','伍企31',
      '陆S39','捌C07','贰甲52','肆壬19','肆己11','壹C88','叁Z75','贰C63','肆C15','壹W40','壹Q11','贰乙30','壹C24'];
    const heat = [12345,0,null,899,11,243,8476];
    const tests = await page.evaluate(async ({codes,heat}) => {
      function grid(font,event,header=true) {
        const c=CPPShot.canvas(940,120+(codes.length+1)*39),g=c.getContext('2d');
        g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
        g.strokeStyle='#d9dbe1';g.lineWidth=2;
        const rows=[[header?'摊位号':'预算','展品名称','类型',header?'热度':'数量','筹备状态','原作','社团名称'],
          ...codes.map((code,i)=>[code,'测试标题','图集',heat[i%heat.length],'仅供现场','原作','社团'])];
        g.font='24px '+font+', "Microsoft YaHei", sans-serif';
        g.fillStyle='#111';
        for(let i=0;i<rows.length;i++)for(let j=0;j<7;j++){
          const x=12+j*130,y=55+39*i;
          g.strokeRect(x,y,130,39);
          if(rows[i][j]!=null)g.fillText(String(rows[i][j]),x+4,y+28);
        }
        if(event){
          for(let j=0;j<7;j++)g.strokeRect(12+130*j,16,130,39);
          g.fillText('COMICUP '+event,17,45);
        }
        return c;
      }
      function card(event,showHeat=true) {
        const c=CPPShot.canvas(1179,2150),g=c.getContext('2d');
        g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
        g.font='bold 45px Arial';g.fillStyle='#222';g.fillText('COMICUP '+event,150,1791);
        g.font='36px "Microsoft YaHei"';g.fillStyle='#555';
        g.fillText('摊位号：叁乙63',687,1783);
        g.font='36px "PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif';
        g.fillText('摊位名：星光流转',687,1843);
        g.fillStyle='#ebd398';g.fillRect(830,832,285,76);
        g.fillStyle='#fff';g.font='bold 38px "Microsoft YaHei"';
        g.fillText(showHeat?'总热度 427':'当前值 826',868,882);
        return c;
      }
      function scan(c) {
        try {
          const result=WishFields.scan(c);
          return result&&result.rows.map(r=>[r.booth,r.heat,r.eventUncertain]);
        } catch(e) {
          if(!e.message.includes('请换成 COMICUP 33'))throw e;
          return 'other event';
        } finally {
          c.width=c.height=0;
        }
      }
      const c=card(33),fields=WishFields.scan(c),active=()=>true;
      await WishLabels.fill(c,fields,active,()=>{});
      WishLabels.release(active);
      c.width=c.height=0;
      return {
        circle:fields.rows[0].circle,
        grids:['"Times New Roman"','Arial','"Microsoft YaHei"'].map(font=>[
          scan(grid(font,33)),scan(grid(font,null)),scan(grid(font,32)),scan(grid(font,34))]),
        other:scan(grid('Arial',null,false)),
        cards:[scan(card(33)),scan(card(32)),scan(card(33,false))]
      };
    },{codes,heat});
    for(const [verified,missing,old,future] of tests.grids){
      assert.deepEqual(verified,codes.map((code,i)=>[code,heat[i%heat.length],false]));
      assert.deepEqual(missing,codes.map((code,i)=>[code,heat[i%heat.length],true]));
      assert.equal(old,'other event');assert.equal(future,'other event');
    }
    assert.equal(tests.other,null);
    assert.equal(tests.circle,'星光流转');
    assert.deepEqual(tests.cards,[[['叁乙63',427,false]],'other event',[['叁乙63',null,false]]]);
    console.log('Synthetic OCR checks passed: 3 fonts, 22 codes, zero/empty heat, event guards, unrelated grid.');
    if(!inputs.length)return;
    const shots = await page.evaluate(async sources => {
      const all=[];
      for(const source of sources){
        const image=new Image();
        image.src='data:image/jpeg;base64,'+source;
        await image.decode();
        const sizes=[];
        for(const w of [image.width,1080,900,750]){
          const c=CPPShot.canvas(w,Math.round(image.height*w/image.width));
          c.getContext('2d').drawImage(image,0,0,c.width,c.height);
          const data=WishFields.scan(c);
          sizes.push(data.rows.map(r=>[r.booth,r.heat,r.truncated,r.eventUncertain]));
          c.width=c.height=0;
        }
        all.push(sizes);
      }
      return all;
    },inputs.map(file=>fs.readFileSync(file).toString('base64')));
    // Same optional external fixtures as check-field-flow.cjs.
    const expected=JSON.parse(process.env.CP33_FIELD_EXPECTED||'null');
    assert(expected,'Set CP33_FIELD_EXPECTED to the expected fields for these fixtures');
    const {detail,heats:values,truncated}=expected;
    const expectedCodes=expected.codes.split(' ');
    for(const rows of shots[0])assert.deepEqual(rows,[[detail[0],detail[1],false,false]]);
    for(const rows of shots[1])assert.deepEqual(rows,expectedCodes.map((code,i)=>[code,values[i],i===truncated,false]));
    console.log('Real examples passed: first visible code + heat on detail and 24 rows at 4 sizes. Clipped row flagged for truncation.');
  } finally {
    await browser.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});
