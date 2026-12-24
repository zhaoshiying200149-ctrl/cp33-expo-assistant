'use strict';
const acceptNotice=require('./qa-accept-notice.cjs');
// node work/test-drag-020.cjs [https://deployed-host/]
// Disposable test data only. Isolate storage and restrict all traffic to same-origin GET.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const online=!!process.argv[2],site=new URL(process.argv[2]||'https://drag020.test/');
assert(site.protocol==='https:'&&!site.username&&!site.password);
const dist=path.resolve(__dirname,'cp33-release/dist');
const out=path.resolve(__dirname,'output/drag020',online?'live':'local');
const booths='壹B12 壹D34 壹G17 壹A10 壹R27 贰W36 贰A13 贰E24 贰S16 贰K42 叁H38 叁M35 叁P26 叁Y32 叁D12 肆Z31 肆H32 肆H40 肆S63 肆S95 肆B05 CPB16 CPB28 CPB37 CPA12 CPA28 CPA40 柒B17 柒L23 柒N08 柒Z15 捌B13 捌A13 捌E15 捌F23'.split(' ');
const csv=['摊位号\t作品名\t社团名称\t热度',...booths.map((n,i)=>[n,'海风与山谷 · '+(i+1),'星光画社',300+17*i].join('\t'))].join('\n');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function test(browser){
  const ctx=await browser.newContext({viewport:{width:393,height:671},deviceScaleFactor:2,isMobile:true,hasTouch:true,
    locale:'zh-CN',timezoneId:'Asia/Shanghai',serviceWorkers:'block',offline:!online});
  const errors=[];
  await ctx.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(req.method()!=='GET'||u.origin!==site.origin){errors.push(req.method()+' '+u.origin);return r.abort()}
    if(online)return r.continue();
    const file=path.resolve(dist,u.pathname==='/'?'index.html':decodeURIComponent(u.pathname.slice(1)));
    if(!file.startsWith(dist+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.abort();
    return r.fulfill({path:file});
  });
  const p=await ctx.newPage(),cdp=await ctx.newCDPSession(p);
  p.setDefaultTimeout(online?15000:7500);
  p.on('pageerror',e=>errors.push(e.message));
  const one=s=>p.locator(s).first(),tap=s=>one(s).tap(),hidden=s=>one(s).waitFor({state:'hidden'});
  const shot=tag=>p.screenshot({path:path.join(out,tag+'.png'),scale:'css'});
  const list=one('#list'),ghost=one('.drag-ghost'),scroll=()=>list.evaluate(el=>el.scrollTop);
  const touch=(type,pos)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pos?[{...pos,id:1,radiusX:4,radiusY:4,force:.7}]:[]});
  const start=pos=>touch('touchStart',pos),move=pos=>touch('touchMove',pos),end=()=>touch('touchEnd'),cancel=()=>touch('touchCancel');
  async function sweep(a,b,n=5){
    for(let j=1;j<=n;j++){
      await move({x:a.x+(b.x-a.x)*j/n,y:a.y+(b.y-a.y)*j/n});
      await wait(14);
    }
  }
  async function point(i,selector='.grip'){
    const row=p.locator('#list .treeEntry').nth(i),el=row.locator(selector).first();
    return el.evaluate(e=>{
      const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      if(!e.contains(document.elementFromPoint(x,y)))throw Error('Drag test target obscured: '+e.className);
      return {x,y,code:e.closest('[data-booth]').dataset.booth};
    });
  }
  const xy=a=>({x:a.x,y:a.y});
  async function observe(){
    await p.evaluate(()=>{
      const log=window.dragObservation={selection:false,menus:0,unhandledMenus:0};
      document.addEventListener('selectionchange',()=>{if(String(getSelection()).trim())log.selection=true});
      document.addEventListener('contextmenu',e=>{
        if(!e.target.closest('#list,.drag-ghost'))return;
        log.menus++;
        setTimeout(()=>{if(!e.defaultPrevented)log.unhandledMenus++},0);
      },true);
    });
  }
  async function noSelection(){
    const log=await p.evaluate(()=>({...window.dragObservation,selected:String(getSelection()).trim().length}));
    assert.equal(log.selected,0,'selected text during touch');
    assert.equal(log.selection,false,'selection briefly appeared during touch');
    assert.equal(log.unhandledMenus,0,'native context menu not prevented');
    return log.menus;
  }
  // Route numbers express the order even when the list groups rows by hall.
  async function order(){
    const data=await list.locator('.treeEntry').evaluateAll(rows=>rows.map(e=>({
      booth:e.dataset.booth,rank:Number(e.querySelector('.visit b')?.textContent)
    })).sort((a,b)=>a.rank-b.rank));
    assert.deepEqual(data.map(r=>r.rank),booths.map((_,i)=>i+1));
    assert.deepEqual(data.map(r=>r.booth).sort(),[...booths].sort(),'a booth was lost or duplicated');
    assert.equal(await one('#sum').innerText(),'35');
    assert.equal(await one('#progress b').innerText(),'0');
    assert.equal(await one('#nextSpot').getAttribute('data-v'),data[0].booth);
    assert(!await one('#dlg').isVisible(),'unexpected dialog after gesture');
    assert(!await one('#undoBox').isVisible(),'gesture removed a wishlist item');
    return data.map(r=>r.booth);
  }
  function reordered(before,from,to,after){
    const expected=before.filter(n=>n!==from);
    expected.splice(expected.indexOf(to)+Number(after),0,from);
    return expected;
  }
  async function settle(){
    await hidden('.drag-ghost');
    await wait(200);
    await noSelection();
    return order();
  }
  async function fullList(){
    if(!await one('html.tallList').count())await tap('.snapUp');
    await one('html.tallList').waitFor();
    await wait(350);
  }
  async function reload(expected){
    await wait(550);
    assert.equal((await p.reload({timeout:30000})).status(),200);
    await one('#list .grip').waitFor();await fullList();
    assert.deepEqual(await order(),expected,'route order did not persist');
    await observe();
  }
  let step='initialization';
  try{
    assert.equal((await p.goto(site.href,{timeout:30000})).status(),200);
    await one('#welcomeTip').waitFor();
    await acceptNotice(p);
    console.log('Build',await one('meta[name=cp33-build]').getAttribute('content'));
    await tap('#imports');await tap('#dlg [data-do=paste]');await one('#raw').fill(csv);
    await tap('#dlg [data-do=parse]');assert.match(await one('.cppStats').innerText(),/35 个摊位/);
    await tap('#dlg [data-do=confirm]');await hidden('#dlg');await tap('#planNow');await one('#nextSpot').waitFor();
    await hidden('#toast');await fullList();
    await tap('#sortTrigger');await tap('#hot'); // Stable, adjacent booths for the first two moves.
    if(!await one('#sortTools').isVisible())await tap('#sortTrigger');
    await tap('#custom');
    if(await one('#sortTools').isVisible())await tap('#sortTrigger');
    await one('#list .grip').waitFor();await wait(240);await observe();
    const initial=await order();
    await shot('01-ready');

    step='long hold and move';
    const a=await point(1),b=await point(2);
    await start(xy(a));await wait(790);await noSelection();
    await sweep(a,{x:b.x,y:b.y+5});await ghost.waitFor();await wait(75);
    const g=await ghost.boundingBox();
    assert(Math.abs(g.y+g.height/2-b.y-5)<20,'drag preview does not follow the fingertip');
    await noSelection();await shot('02-hold-drag');await end();
    const held=await settle();
    assert.deepEqual(held,reordered(initial,a.code,b.code,true));
    console.log('PASS held drag, preview follows finger, no text selection or menu');

    step='immediate adjacent move';
    const c=await point(2),d=await point(1);
    await start(xy(c));await move({x:c.x,y:c.y-8});await ghost.waitFor({timeout:1000});
    await move({x:d.x,y:d.y-4});await end();
    const quick=await settle();
    assert.deepEqual(quick,reordered(held,c.code,d.code,false));
    console.log('PASS direct drag without a long-press delay, release commits final position');

    step='native touch cancellation';
    const e=await point(1),f=await point(3);
    await start(xy(e));await sweep(e,f);await ghost.waitFor();await cancel();
    assert.deepEqual(await settle(),quick,'touchcancel changed the route');

    step='hold on the title';
    const title=await point(1,'.rowtitle');
    await start(xy(title));await wait(760);await noSelection();await cancel();
    assert.deepEqual(await settle(),quick);
    console.log('PASS touch cancel and long hold on title, intercepted context events',await noSelection());

    step='edge scrolling';
    const h=await point(1),frame=await list.boundingBox(),nearBottom={x:h.x,y:frame.y+frame.height-9};
    const before=await scroll();
    await start(xy(h));await sweep(h,nearBottom,8);await ghost.waitFor();
    await p.waitForFunction(y=>document.querySelector('#list').scrollTop>y+70,before,{timeout:3000});
    await noSelection();await shot('03-edge-scroll');
    const delta=await scroll()-before;
    await end();const edge=await settle();
    assert(edge.indexOf(h.code)>quick.indexOf(h.code),'edge drag did not move the intended booth down');
    assert.deepEqual(edge.filter(x=>x!==h.code),quick.filter(x=>x!==h.code),'edge drag scrambled other booths');
    await reload(edge);await shot('04-reloaded');
    console.log('PASS automatic edge scroll',Math.round(delta),'px, all 35 booths retained and order restored on reload');

    step='normal list scrolling';
    const r=await list.boundingBox(),from={x:r.x+r.width*.53,y:r.y+r.height*.76},top=await scroll();
    await start(from);await sweep(from,{x:from.x,y:from.y-r.height*.46},9);await end();await wait(350);
    assert(await scroll()>top+30,'ordinary swiping failed to scroll the list');
    assert.deepEqual(await settle(),edge,'ordinary scrolling changed the route');
    assert.deepEqual(errors,[]);
    console.log('PASS regular row swipe scrolls without reordering, checking off or deleting items');
  }catch(e){
    console.error('FAIL',step,errors);await shot('failed').catch(()=>{});throw e;
  }finally{await ctx.close()}
}
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await test(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
