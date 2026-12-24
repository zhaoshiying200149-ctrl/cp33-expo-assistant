'use strict';
const acceptNotice=require('./qa-accept-notice.cjs');
// Run after npm run build. Each case uses a distinct in-memory browser profile.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, 'cp33-release/dist');
const url = 'https://cp33-preview.test/';
const shots = path.resolve(__dirname, 'output/playwright/mobile-merge');
const many = ['摊位号\t作品名', ...Array.from({length:14}, (_,i)=>'壹B'+(11+i)+'\t测试图册'+(i+1)), '贰W36\t同人画册','叁H38\t潮汐'].join('\n');
const same = n => ['摊位号\t作品名', ...Array.from({length:n}, (_,i)=>'壹B82\t同摊作品'+(i+1)), '贰W36\t另一摊'].join('\n');

// A visible bounding box alone says nothing about clipping or a list covering it.
// Probe button hit targets before Playwright can auto-scroll to reveal them.
async function hit(locator) {
  return locator.evaluate(el => {
    const r=el.getBoundingClientRect();
    return r.width>0 && r.height>0 && [0.25,0.5,0.75].every(fraction=>{
      const target=document.elementFromPoint(r.left+r.width/2, r.top+r.height*fraction);
      return !!target && el.contains(target);
    });
  });
}
async function mobile(browser, width, height) {
  const failures=[];
  async function check(name, test) {
    const errors=[];
    const ctx=await browser.newContext({
      viewport:{width,height}, locale:'zh-CN', timezoneId:'Asia/Shanghai',
      hasTouch:true, isMobile:true, serviceWorkers:'block', deviceScaleFactor:1
    });
    const p=await ctx.newPage();
    p.setDefaultTimeout(4200);
    const first=s=>p.locator(s).first(), tap=s=>first(s).tap(), visible=s=>first(s).waitFor(),
      hidden=s=>first(s).waitFor({state:'hidden'}), pause=ms=>p.waitForTimeout(ms),
      shot=tag=>p.screenshot({path:path.join(shots, width+'-'+tag+'.png')});
    const paste=async text=>{
      await tap('#imports'); await tap('#dlg [data-do=paste]');
      await first('#raw').fill(text); await tap('#dlg [data-do=parse]');
      await tap('#dlg [data-do=confirm]'); await hidden('#dlg');
    };
    p.on('pageerror',e=>errors.push(e.message));
    await ctx.route('**/*',route=>{
      const req=new URL(route.request().url());
      if (req.origin+'/'!==url) {
        errors.push('external '+req.hostname);
        return route.abort();
      }
      const file=path.resolve(root, req.pathname==='/'?'index.html':req.pathname.slice(1));
      if(!file.startsWith(root+path.sep) || !fs.existsSync(file))return route.abort();
      return route.fulfill({path:file});
    });
    try {
      await p.goto(url); await visible('#welcomeTip');
      await acceptNotice(p);
      await test({p,first,tap,visible,hidden,pause,shot,paste});
      assert.deepEqual(errors,[]);
      console.log(width,name,'PASS');
    } catch(err) {
      failures.push(name);
      await shot(name+'-failed').catch(()=>{});
      console.error(width,name,err.stack.slice(0,600),errors);
    } finally {await ctx.close()}
  }

  await check('cross-event',async({p,paste,pause,visible,shot})=>{
    await paste('COMICUP 32\n壹A02\t春天\nCOMICUP 33\n壹A06\t夏天');
    const works=p.locator('#list .rowtitle');
    assert.deepEqual(await works.allTextContents(),['夏天']);
    await pause(700); await p.reload(); await visible('#list .treeEntry');
    assert.deepEqual(await works.allTextContents(),['夏天']);
    await shot('cross-event');
  });
  await check('edit-back',async({p,first,tap,visible,hidden,paste,shot})=>{
    await paste(same(2));
    await first('.rowtitle[title="同摊作品2"]').tap();
    await visible('#bubble');
    assert(!await first('#bigMap').isVisible());
    await tap('#bubble [data-do=edit]');
    await visible('#book');
    assert.equal(await first('#book').inputValue(),'同摊作品2');
    await shot('edit-second');
    await p.goBack(); await hidden('#dlg'); await visible('#bubble');
    await p.goBack(); await hidden('#bubble'); await visible('#list');
    assert.equal(p.url(),url);
  });
  await check('map-quick-close',async({p,tap,visible,hidden,first,paste})=>{
    await paste('壹B12 纸飞机');
    await p.evaluate(()=>{
      window.tapTimes=[];
      addEventListener('pointerup',()=>window.tapTimes.push(performance.now()),true);
    });
    await p.getByRole('button',{name:/查看摊位 壹B12/}).first().tap();
    assert.equal(await first('#progress b').innerText(),'0','Touch landed on the new card and marked the booth visited');
    await visible('#bubble');
    assert(!await first('#bigMap').isVisible());
    await tap('#bubble [data-do=dismiss]');
    const dt=await p.evaluate(()=>window.tapTimes[1]-window.tapTimes[0]);
    assert(dt>=0 && dt<500, 'Close tap outside 500ms regression window: '+dt);
    await hidden('#bubble');
    assert.equal(await first('#progress b').innerText(),'0');
    console.log(width,'tap interval (ms)',Math.round(dt));
  });
  await check('bottom-more',async({p,first,paste,pause,shot,tap,visible})=>{
    await paste(many);
    await first('#list').evaluate(el=>el.scrollTop=el.scrollHeight);
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await p.locator('.moreAct').last().tap();
    await pause(220);
    await shot('bottom-more');
    for(const k of ['edit','remove']){
      assert(await hit(first('.rowMore:visible [data-do='+k+']')),k+' clipped');
    }
    await tap('.rowMore:visible [data-do=remove]');
    await p.getByRole('button',{name:'确认删除'}).tap();
    await visible('#undoDelete');
    assert.equal(await p.locator('.treeEntry').count(),15);
    assert(await hit(first('#undoDelete')));
    await tap('#undoDelete');
    assert.equal(await p.locator('.treeEntry').count(),16);
  });
  for(const count of [4,24])await check('detail-'+count,async({p,first,paste,tap,pause,shot})=>{
    await paste(same(count)); await tap('.rowtitle'); await pause(160);
    const finish=first('#bubble [data-do=finish]');
    if(!await hit(finish)) {
      // Reveal the footer through a scrollable card, never by forcing a tap.
      await finish.scrollIntoViewIfNeeded(); await pause(150);
    }
    await shot('detail-'+count);
    assert(await hit(finish),'Card footer still obscured after scrolling');
    await finish.tap();
    assert.equal(await first('#progress b').innerText(),'1');
    assert.match(await p.locator('.treeEntry[data-booth=壹B82] .treeStatus').innerText(),/已逛/);
  });
  await check('route',async({p,first,paste,tap,visible,pause,shot})=>{
    await paste(many); await tap('#planNow'); await visible('#nextSpot');
    await first('#toast').waitFor({state:'hidden',timeout:5500});
    const listHeight=async()=>Math.round((await first('#list').boundingBox()).height);
    await pause(240);
    const before=await listHeight(); await shot('route');
    await tap('.grabList'); await pause(380);
    const after=await listHeight(); await shot('expanded');
    assert(after>=before,'Expanded list shrank: '+before+' -> '+after);
    console.log(width,'route list height',before,after);
    await tap('.grabList'); await pause(280);
    await tap('#allTools'); await tap('#dlg [data-do=booths]'); await pause(320);
    await visible('#mapInfo [data-do=booths]'); await shot('booths');
    const next=()=>first('#nextSpot').getAttribute('data-v');
    const a=await next(); await tap('#routebar [data-do=later]');
    const b=await next(); assert.notEqual(a,b); assert(await first('.laterCount').isVisible());
    await tap('#routebar [data-do=finish]');
    assert.equal(await first('#progress b').innerText(),'1');
    assert.notEqual(await next(),b);
    await tap('#mapInfo [data-do=booths]'); await pause(200);
    assert.equal(await first('#progress b').innerText(),'1');
    await shot('visited');
  });
  return failures.map(name=>width+':'+name);
}
(async()=>{
  assert(fs.existsSync(path.join(root,'index.html')),'Run npm run build first');
  fs.mkdirSync(shots,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const results=await Promise.all([mobile(browser,390,844),mobile(browser,360,690)]);
    assert.deepEqual(results.flat(),[]);
    console.log('Mobile merge regression passed. Screenshots:',shots);
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
