'use strict';
const {chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 const page=await b.newPage({viewport:{width:1280,height:900},timezoneId:'Asia/Shanghai',offline:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6500);
 await page.goto(pathToFileURL(path.resolve('outputs/融合版体验.html')).href);
 const f=page.frameLocator('#app');
 await f.locator('.treeEntry').first().waitFor();await page.screenshot({path:'outputs/融合体验.png'});
 await f.locator('#planNow').click();await f.locator('#nextSpot').waitFor();
 await page.locator('[data-mode="1"]').click();await f.locator('#miniLoading').waitFor({state:'attached'});await f.locator('#imports').click();await f.locator('#raw').waitFor();
 await page.setViewportSize({width:1100,height:1260});
 await page.locator('#compare').click();await page.locator('#left').evaluate(i=>i.decode());await page.locator('#right').evaluate(i=>i.decode());await page.waitForTimeout(250);await page.locator('#board').screenshot({path:'outputs/手机实测对比.png'});
 for(const n of [1,2,3]){await page.locator('[data-shot="'+n+'"]').click();await page.locator('#right').evaluate(i=>i.decode());await page.locator('#left').evaluate(i=>i.decode())}
 await page.locator('#exit').click();
 for(const [width,height] of [[390,844],[360,690],[840,660],[1366,768]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(100);
  const extra=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  console.log(width,'overflow',extra);
  assert(extra<=1)
 }
 assert.deepEqual(errors,[]);console.log('PASS offline portal, both live frames, plan, mini import, 4 comparisons and responsive widths');
 }finally{await b.close()}
})();
