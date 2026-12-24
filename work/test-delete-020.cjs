'use strict';
const acceptNotice=require('./qa-accept-notice.cjs');
// node work/test-delete-020.cjs [https://your-host/]
// No persistent profile. Mock the local build by default. Permit only same-origin GET on live sites.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright');
const online=!!process.argv[2],site=new URL(process.argv[2]||'https://delete020.test/');
assert(site.protocol==='https:'&&!site.username&&!site.password);
const dist=path.resolve(__dirname,'cp33-release/dist');
const out=path.resolve(__dirname,'output/delete020',online?'live':'local');
const booths='壹B12 壹D34 壹G17 壹A10 壹R27 贰W36 贰A13 贰E24 贰S16 贰K42 叁H38 叁M35 叁P26 叁Y32 叁D12 肆Z31 肆H32 肆H40 肆S63 肆S95 肆B05 CPB16 CPB28 CPB37 CPA12 CPA28 CPA40 柒B17 柒L23 柒N08 柒Z15 捌B13 捌A13 捌E15 捌F23'.split(' ');
const csv=['摊位号\t作品名\t社团名称\t热度', ...booths.map((n,i)=>[n,['野草生长','海风纪行','纸飞机与山谷','云端画集','夏末晴空'][i%5]+' · '+(Math.floor(i/5)+1),'星光画社',300+17*i].join('\t'))].join('\n');
const titles={intelligent:'AI智能排序',hot:'按热度',short:'按距离',custom:'自定义'};
async function run(browser){
  const ctx=await browser.newContext({isMobile:true,hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',serviceWorkers:'block',offline:!online,viewport:{width:393,height:671}});
  const errors=[];
  await ctx.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(req.method()!=='GET'||u.origin!==site.origin){errors.push(req.method()+' '+u.origin);return r.abort()}
    if(online)return r.continue();
    const file=path.resolve(dist,u.pathname==='/'?'index.html':decodeURIComponent(u.pathname.slice(1)));
    if(!file.startsWith(dist+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.abort();
    return r.fulfill({path:file});
  });
  const p=await ctx.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(online?16000:7000);
  const l=s=>p.locator(s).first(),tap=s=>l(s).tap(),hidden=s=>l(s).waitFor({state:'hidden'});
  const shot=tag=>p.screenshot({path:path.join(out,p.viewportSize().width+'-'+tag+'.png'),animations:'disabled'});

  const n=async s=>p.locator(s).count();
  const pause=ms=>p.waitForTimeout(ms);
  async function load(){
    await tap('#imports');await tap('#dlg [data-do=paste]');await l('#raw').fill(csv+'\n壹B12\t蓝天特别版\t星光画社\t300');await tap('#dlg [data-do=parse]');
    assert.match(await l('.cppStats').innerText(),/35 个摊位/);
    await tap('#dlg [data-do=confirm]');await hidden('#dlg');await pause(440);
    assert.equal(await n('#list .workLine'),36)
  }
  try{
    await p.goto(site.href,{timeout:35000});await l('#welcomeTip').waitFor();
    await acceptNotice(p);
    console.log('Build',await l('meta[name=cp33-build]').getAttribute('content'));
    await hidden('#deleteWishes');await load();
    await tap('#planNow');await tap('#routebar [data-do=finish]');await pause(450);
    await tap('#routebar [data-do=later]');await pause(450);await tap('#asWish');
    await hidden('#toast');await shot('wish');
    for(const [width,height] of [[320,650],[852,280],[393,671]]){
      await p.setViewportSize({width,height});await pause(450);
      if(width>height){await tap('.snapUp');await pause(400)}
      await l('#deleteWishes').waitFor();
      const rects=await p.locator('#listName,#sum,#deleteWishes,#imports').evaluateAll(els=>els.map(el=>{const b=el.getBoundingClientRect();return [b.left,b.right,b.width,el.scrollWidth,el.clientWidth]}));
      assert(rects.every((r,i)=>r[0]>=0&&r[1]<=width&&r[2]>0&&r[3]<=r[4]+1&&(!i||r[0]>=rects[i-1][1]-.5)),JSON.stringify(rects));
      await shot('entry');await tap('#deleteWishes');await l('#wipePanel').waitFor();await pause(300);
      await tap('#wipeList input');await tap('#wipeList label:nth-child(4) input');await shot('select');
      assert.equal(await n('#wipeList input:checked'),2);
      if(width!==393){await tap('#dlg .close');await hidden('#dlg');await pause(280)}
    }
    await tap('#wipeDelete');await tap('#cancelWipe');
    assert.equal(await n('#wipeList input:checked'),2);
    await tap('#wipeAll');assert.equal(await n('#wipeList input:checked'),36);
    await tap('#wipeAll');assert.equal(await n('#wipeList input:checked'),0);
    await l('#wipeQuery').fill('蓝天特别版');await tap('#wipeAll');assert.equal(await n('#wipeList input:checked'),1);
    await l('#wipeQuery').fill('贰W36');await tap('#wipeAll');assert.match(await l('#wipeCount').innerText(),/已选 2/);
    await tap('#wipeDelete');await tap('#confirmWipe');await pause(500);
    assert.equal(await n('#list .workLine'),34);
    assert.equal(await n('#list [data-booth=壹B12] .workLine'),1);assert.equal(await n('#list [data-booth=贰W36]'),0);
    assert.equal(await l('#progress b').innerText(),'1');await p.reload();await l('#deleteWishes').waitFor();
    assert.equal(await n('#list .workLine'),34);await tap('#asRoute');assert.equal(await n('#list [data-booth=贰W36]'),0);await tap('#asWish');
    console.log('PASS selection, cancel, filter, same-booth survivor, route+progress and reload');
    await tap('#deleteWishes');await l('#wipeQuery').fill('海风');await tap('#wipeClear');await shot('confirm');
    await tap('#cancelWipe');await tap('#wipeClear');await tap('#confirmWipe');await l('#welcomeTip').waitFor();
    for(const sel of ['#deleteWishes','#viewModes','#historyBtn','#undoBox','#routebar','#planNow'])await hidden(sel);
    assert.equal(await n('#list .workLine'),0);assert.equal(await n('#pins .pin'),0);
    await pause(550);await p.reload();await l('#welcomeTip').waitFor();await shot('empty');
    await load();assert.equal(await l('#progress b').innerText(),'0');await hidden('#historyBtn');await tap('#planNow');
    assert.equal(await l('#sum').innerText(),'35');assert.equal(await n('#list .laterTag'),0);
    await tap('#allTools');await tap('#dlg [data-do=manageList]');await tap('#dlg [data-do=clear]');await tap('#confirmWipe');await l('#welcomeTip').waitFor();
    assert.deepEqual(errors,[]);console.log('PASS clear, return to welcome, reload, reimport, menu clear and no stale state');
  }catch(e){await shot('failed').catch(()=>{});throw e}finally{await ctx.close()}
}
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await run(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

