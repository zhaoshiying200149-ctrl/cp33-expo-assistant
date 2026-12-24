'use strict';
const {chromium}=require('playwright'), assert=require('node:assert/strict');
const url=process.env.CP33_TEST_URL||'http://127.0.0.1:58633/';
async function test(browser,gate,checked=false,custom=false){
  const page=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,locale:'zh-CN',serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(4200);
  await page.addInitScript(({gate,checked,custom})=>{
    const key='book-hunt-33:v2:guest';
    if(localStorage.getItem(key))return;
    const items=['壹A01','贰B02','叁C03'].map((booth,i)=>({booth,title:'测试'+i,uid:'t'+i,done:checked&&i===0}));
    const state={items,gate:custom?'own':gate,ticket:gate,routePlanned:true,panel:'route',mode:'short',event:'COMICUP 33',
      deferred:[],pins:{},visitTrail:checked?[items[0].booth]:[],custom:custom?{x:.3,y:.5}:null};
    localStorage.setItem(key,JSON.stringify({state,at:Date.now()}));localStorage.setItem('cp33.notice.read.v1','true')
  },{gate,checked,custom});
  try{
    await page.goto(url);
    const pins=page.locator('#pins .gate');
    const expected=['0','1','2'].includes(gate)?gate:'unset';
    const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('book-hunt-33:v2:guest')).state);
    await page.locator('#list .entry').first().waitFor();
    const stored=await state();
    assert.equal(stored.gate,custom?'own':expected);assert.equal(stored.ticket,expected);assert.equal(stored.items.length,3);
    assert.deepEqual(stored.visitTrail,checked?['壹A01']:[]);
    if(checked){
      assert.equal(await page.locator('#progress b').innerText(),'1');
      assert.equal(await page.locator('#pins .herePin').count(),1)
    }else if(custom){
      assert.equal(await pins.getAttribute('data-ticket'),'own');
      assert.deepEqual(stored.custom,{x:.3,y:.5})
    }else if(expected==='unset'){
      assert.equal(await pins.count(),0);
      await page.tap('#routebar [data-do=chooseEntry]');
      assert.doesNotMatch(await page.locator('#gateOptions').textContent(),/摊主/);
      await page.tap('#gateOptions [data-gate="2"]');await page.locator('#nextSpot').waitFor();
      assert.equal(await pins.getAttribute('data-ticket'),'2');
      await page.reload();await page.locator('#nextSpot').waitFor();
      assert.equal((await state()).gate,'2');assert.equal(await pins.getAttribute('data-ticket'),'2')
    }else{
      assert.equal(await pins.getAttribute('data-ticket'),expected);
      await page.reload();await page.locator('#nextSpot').waitFor();
      assert.equal((await state()).gate,expected);assert.equal(await pins.getAttribute('data-ticket'),expected)
    }
    assert.deepEqual(errors,[]);console.log('PASS',gate,{checked,custom})
  }finally{await page.close()}
}
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
   await Promise.all([test(b,'3'),test(b,'4'),test(b,'3',true),test(b,'4',false,true),test(b,'unset')]);
   await Promise.all(['0','1','2','ocr常服摊主入口','ocr摊主COSER入口'].map(gate=>test(b,gate)))
 }
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
