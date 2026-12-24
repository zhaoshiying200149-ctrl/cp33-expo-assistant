'use strict';
// Synthetic data in fresh browser contexts only. Same-origin GET/HEAD only.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=process.env.CP33_TEST_URL||'http://127.0.0.1:58633/';
const dest=path.join(__dirname,'../output/playwright',root.startsWith('https:')?'live-027':'local-027');
fs.mkdirSync(dest,{recursive:true});
async function run(browser,width,height){
  const touch=width<800,errors=[];
  const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',isMobile:touch,hasTouch:touch,serviceWorkers:'block'});
  await ctx.route('**/*',route=>{
    const r=route.request(),u=new URL(r.url());
    if(u.origin===new URL(root).origin&&['GET','HEAD'].includes(r.method()))return route.continue();
    return route.abort()
  });
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(12000);
  const loc=s=>page.locator(s),tap=s=>touch?loc(s).tap():loc(s).click();
  const shot=name=>page.screenshot({path:path.join(dest,width+'-'+name+'.png')});
  const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('book-hunt-33:v2:guest')).state);
  const add='#list button#routeImport[data-do="cpp"]';
  const clean=async()=>{
    assert.equal(await loc('#tmStrip,.openLibrary,[data-do="catalog"],[data-do="timeManager"]').count(),0);
    assert.doesNotMatch(await loc('body').innerText(),/时间管理|展品库/);
    assert.deepEqual(errors,[]);
  };
  async function review(rows){
    await loc('#raw').fill('摊位号\t作品名\n'+rows);
    await tap('#dlg [data-do=parse]');
    await loc('#cppMerge').waitFor()
  }
  async function openImport(){
    await tap(add);
    await loc('#dlg .cppFlow').waitFor();
    assert.equal(await loc('#dtitle').innerText(),'导入心愿单');
    for(const action of ['import','paste','add'])assert(await loc('#dlg .cppFlow [data-do='+action+']').isVisible());
    await clean()
  }
  try{
    await page.goto(root);
    await tap('.noticeConfirm');await loc('#dlg').waitFor({state:'hidden'});
    await clean();
    await tap('#allTools');await loc('#dlg .toolOptions').waitFor();await clean();await tap('#dlg .close');
    await tap('#welcomeWays [data-do=paste]');
    await review('壹A12\t山谷\n叁U03\t新月\nCPB02\t花园');
    await tap('#dlg [data-do=confirm]');
    await loc('#planNow').waitFor();await clean();
    assert.equal(await loc(add).count(),0);
    await loc('#search').fill('新月');
    assert.deepEqual(await loc('#list .boothCode').allTextContents(),['叁U03']);
    await loc('#search').fill('');
    await tap('#planNow');await loc('#nextSpot').waitFor();
    await clean();
    assert.equal(await loc(add).count(),1);
    const box=await loc(add).evaluate(el=>{
      const r=el.getBoundingClientRect(),entries=[...document.querySelectorAll('#list .entry')];
      return {w:r.width,h:r.height,last:entries.length>0&&entries.every(e=>e.getBoundingClientRect().bottom<=r.top+1)}
    });
    assert.ok(box.w>=48&&box.h>=48&&box.last,JSON.stringify(box));
    await tap('#routebar [data-do=finish]');
    await page.waitForFunction(()=>document.querySelector('#progress b')?.innerText==='1');
    const before=await state();
    assert.equal(before.items.length,3);
    assert.equal(before.items.filter(i=>i.done).length,1);
    await loc(add).scrollIntoViewIfNeeded();await page.waitForTimeout(250);
    await shot('route-import');
    await openImport();await shot('import-choices');await tap('#dlg .close');
    await loc('#dlg').waitFor({state:'hidden'});
    const after=await state();
    assert.deepEqual(after.items,before.items);assert.deepEqual(after.visitTrail,before.visitTrail);
    await openImport();await tap('#dlg [data-do=paste]');
    await review('贰B02\t星光');
    assert.equal(await loc('#replace').isChecked(),false);
    assert.match(await loc('#cppMerge').innerText(),/新增 1/);
    await tap('#dlg [data-do=confirm]');await loc('#dlg').waitFor({state:'hidden'});
    for(const reload of [false,true]){
      if(reload)await page.reload();
      await loc(add).waitFor();await clean();
      assert.equal(await loc('#progress b').innerText(),'1');
      const saved=await state();
      assert.deepEqual(saved.items.map(i=>i.title).sort(),['山谷','新月','花园','星光'].sort());
      assert.deepEqual(saved.items.filter(i=>i.done).map(i=>i.booth),before.items.filter(i=>i.done).map(i=>i.booth));
      assert.deepEqual(saved.visitTrail,before.visitTrail)
    }
    console.log('PASS',width,height,box,'guest tools, search, route import, cancel, merge and reload');
  }catch(e){
    await shot('guest-failed').catch(()=>{});
    console.error(width,e,errors);process.exitCode=1
  }finally{await ctx.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await Promise.all([run(browser,393,852),run(browser,1280,820)])}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
