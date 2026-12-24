'use strict';
// Headless Chrome, temporary profiles only. A clean localhost visit is followed
// by a hard offline reload, including all five posters and ticket selection.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const preview=pathToFileURL(path.resolve(__dirname,'../outputs/CP33-今日行程本地版.html')).href;
const dest=path.resolve(__dirname,'../output/playwright');
const root=process.env.CP33_TEST_URL||'http://127.0.0.1:58633/';
const build=fs.readFileSync(path.resolve(__dirname,'cp33-release/dist/index.html'),'utf8').match(/name="cp33-build" content="(.+?)"/)[1];
const jpg=['入场路线','地铁与票种','打车与停车','离场路线','离场交通'];
fs.mkdirSync(dest,{recursive:true});
async function run(browser,width,height,local){
  const touch=width<950,ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',isMobile:touch,hasTouch:touch,offline:local,timezoneId:'Asia/Shanghai'});
  const page=await ctx.newPage(),errors=[];
  page.setDefaultTimeout(root.startsWith('https:')?20000:6000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(local||!r.url().startsWith(root)))errors.push(r.url())});
  const l=s=>page.locator(s).first(),tap=s=>touch?l(s).tap():l(s).click();
  const shot=async name=>{
    if(width!==393&&width!==1280&&name!=='failed')return;
    if(name==='route')await l('#toast').waitFor({state:'hidden'});
    await page.waitForTimeout(320);
    await page.screenshot({path:path.join(dest,width+'-'+name+'.png')})
  };
  const text=()=>l('.tg-content').innerText();
  async function bounds(){
    assert.doesNotMatch(await l('#tg').innerHTML(),/摊主/);
    const delta=await l('#dlg').evaluate(el=>el.scrollWidth-el.clientWidth);
    assert(delta<2,'Dialog overflow '+delta);
    const dims=await l('#tg').evaluate(el=>Array.from(el.querySelectorAll('.tg-picks button,.tg-tabs button')).map(b=>[b.scrollWidth-b.clientWidth,b.offsetHeight]));
    assert(dims.every(([x,h])=>x<2&&h<=44),JSON.stringify(dims));
  }
  async function posters(){
    await tap('#dlg .dhead .tg-original');
    for(let i=0;i<5;i++){
      await l('#tgViewer img').evaluate(img=>img.decode());
      assert.equal(await l('#tgViewer img').getAttribute('alt'),jpg[i]);
      assert.equal(await l('#tgViewer img').evaluate(img=>img.naturalWidth),800);
      if(i===0){
        await tap('[data-zoom]');assert(await l('.tg-scroll').evaluate(el=>el.scrollWidth>el.clientWidth));
        await tap('[data-zoom]')
      }
      await tap('#tgViewer [data-step="1"]');
    }
    await tap('#tgViewer [data-back]');
    assert(await l('#tg').isVisible());
  }
  try{
    await page.goto(local?preview:root);
    await tap('.noticeConfirm');await l('#dlg').waitFor({state:'hidden'});
    assert.equal(await l('meta[name=cp33-build]').getAttribute('content'),build);
    if(!local){
      await page.waitForFunction(()=>document.getElementById('offlineState').dataset.state==='ok');
      await ctx.setOffline(true);
      await page.reload();await l('#transport').waitFor();
      assert.equal(await l('meta[name=cp33-build]').getAttribute('content'),build)
    }
    await shot('home');
    await tap('#chooseGate');
    assert.deepEqual(await page.locator('#gateOptions [data-gate]').evaluateAll(rows=>rows.map(b=>b.dataset.gate)),['0','1','2','pick']);
    assert.match(await l('#gateOptions [data-gate="0"]').innerText(),/常服普票.*7\.1 馆/s);
    assert.match(await l('#gateOptions [data-gate="1"]').innerText(),/VIP.*COSER.*1、2 号馆之间/s);
    assert.match(await l('#gateOptions [data-gate="2"]').innerText(),/普票 COSER.*东登录厅/s);
    assert.match(await l('#entry').textContent(),/常服普票.*普票 COSER/);
    assert.doesNotMatch(await l('#gateOptions').innerHTML()+await l('#entry').innerHTML(),/摊主/);
    await shot('gates');await tap('#gateClose');
    await tap('#transport');
    await bounds();assert.match(await text(),/7\.1 馆.*缓冲区/s);
    assert.match(await text(),/盈港东路.*P3/s);
    assert.doesNotMatch(await text(),/北广场停车场/);await shot('regular');
    await tap('#tg summary');assert.match(await text(),/上海虹桥站.*上海火车站.*上海南站.*浦东国际机场/s);
    await tap('#tg summary');
    await posters();
    await tap('[data-visitor="2"]');await bounds();assert.match(await text(),/分流点.*橙线.*东登录厅.*涞港路.*P8/s);
    assert.doesNotMatch(await text(),/北广场停车场/);await shot('coser');
    await tap('[data-visitor="1"]');await bounds();assert.match(await text(),/北广场.*直接入馆.*VIP COSER.*崧泽大道.*北广场停车场/s);await shot('vip');
    assert.equal(await l('#gateCaption').innerText(),'常服 7.1馆');
    await tap('[data-phase=exit]');await bounds();
    assert.match(await text(),/4、5.*天桥.*西南.*5、6.*天桥/s);
    assert.match(await text(),/约 15:00 关闭.*约 15:00 启用/s);await shot('metro');
    await tap('[data-ride=shuttle]');await bounds();assert.match(await text(),/P2.*15:00–19:00.*北广场停车场.*16:00–19:00.*3 号馆与北登录厅/s);
    await shot('shuttle');
    await tap('[data-ride=taxi]');await bounds();assert.match(await text(),/P15.*1、8.*天桥.*800.*丽宝广场/s);await shot('taxi');
    await tap('[data-phase=entry]');await tap('[data-use="1"]');
    await l('#dlg').waitFor({state:'hidden'});await page.reload();
    await page.waitForFunction(()=>document.getElementById('gateCaption').textContent==='VIP');
    await tap('#chooseGate');await tap('#gatePanel [data-do=transport]');
    assert(await l('#tg[data-kind=vip]').isVisible());await tap('#dlg .close');
    await tap('#openMap');await tap('.bigHead [data-do=transport]');await bounds();await tap('#dlg .close');await tap('#exitMap');
    if(width===393||!touch){
      await tap('#welcomeWays [data-do=paste]');
      await l('#raw').fill('摊位号\t作品名\n壹A12\t山谷\n叁U03\t新月\nCPB02\t花园');
      await tap('#dlg [data-do=parse]');await tap('#dlg [data-do=confirm]');await tap('#planNow');
      await l('#nextSpot').waitFor();await shot('route');
      assert.equal(await l('#pins .gate').getAttribute('data-ticket'),'1');
      await tap('#transport');await tap('[data-visitor="2"]');await tap('[data-use="2"]');
      assert.equal(await l('#pins .gate').getAttribute('data-ticket'),'2');
      await tap('#routebar [data-do=finish]');await tap('#transport');await tap('[data-visitor="0"]');
      assert.equal(await page.locator('[data-use]').count(),0);await tap('#dlg .close');
      assert.equal(await l('#progress b').innerText(),'1');
      await tap('#routebar [data-do=finish]');await tap('#routebar [data-do=finish]');
      await tap('#routebar .leaveGuide');assert(await l('#tg[data-kind=metro]').isVisible());
      await tap('#dlg .close');assert.equal(await l('#progress b').innerText(),'3')
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',width,height,local?'standalone':'web offline',build)
  }catch(e){
    await shot('failed').catch(()=>{});
    console.error(width,e,errors);process.exitCode=1
  }finally{await ctx.close()}
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{for(const args of [[393,852,false],[360,690,true],[320,568,true],[1280,820,false]])await run(browser,...args)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
