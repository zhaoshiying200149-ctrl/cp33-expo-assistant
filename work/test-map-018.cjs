'use strict';
const acceptNotice=require('./qa-accept-notice.cjs');
// Run with "node work/test-map-018.cjs" after build:web, or pass the live HTTPS URL.
// Each run uses disposable contexts. The live check only permits GET/HEAD requests to the provided origin.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const dist = path.resolve(__dirname, 'cp33-release/dist');
const online = !!process.argv[2];
const target = new URL(process.argv[2] || 'https://map018.test/');
assert.equal(target.protocol, 'https:');
assert(!target.username && !target.password);
const out = path.resolve(__dirname, 'output/map018', online ? 'live' : 'local');
const booths = '壹B12 壹D34 壹G17 壹A10 壹R27 贰W36 贰A13 贰E24 贰S16 贰K42 叁H38 叁M35 叁P26 叁Y32 叁D12 肆Z31 肆H32 肆H40 肆S63 肆S95 肆B05 CPB16 CPB28 CPB37 CPA12 CPA28 CPA40 柒B17 柒L23 柒N08 柒Z15 捌B13 捌A13 捌E15 捌F23'.split(' ');
assert.equal(new Set(booths).size, 35);
const names = ['野草生长','海风纪行','纸飞机与山谷','云端画集','夏末晴空','潮汐来信','暖冬日记'];
const text = ['摊位号\t作品名\t社团名称\t热度', ...booths.map((n,i)=>[
  n,names[i%names.length]+' · '+(Math.floor(i/names.length)+1),'星光画社',300+17*i
].join('\t'))].join('\n');
const wait = (p,ms=420)=>p.waitForTimeout(ms);
async function hit(el) {
  return el.evaluate(node=>{
    const rect=node.getBoundingClientRect();
    return rect.width>0 && rect.height>0 && node.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
  });
}
async function test(browser, width, height) {
  const ctx=await browser.newContext({
    viewport:{width,height},hasTouch:true,isMobile:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',
    serviceWorkers:online?'allow':'block',offline:!online,deviceScaleFactor:1
  });
  const errors=[];
  await ctx.route('**/*',r=>{
    const request=r.request(), u=new URL(request.url());
    if(u.origin!==target.origin || !['GET','HEAD'].includes(request.method())) {
      errors.push(request.method()+' '+u.origin);
      return r.abort();
    }
    if(online)return r.continue();
    const file=path.resolve(dist, u.pathname==='/'?'index.html':decodeURIComponent(u.pathname.slice(1)));
    if(!file.startsWith(dist+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())return r.abort();
    return r.fulfill({path:file});
  });
  const p=await ctx.newPage();
  if(width===360)await p.addInitScript(()=>{
    // Simulate an embedded browser with no HTML fullscreen API.
    for(const name of ['requestFullscreen','webkitRequestFullscreen']) {
      Object.defineProperty(Element.prototype,name,{configurable:true,value:undefined});
    }
  });
  p.setDefaultTimeout(online ? 15000 : 6500);
  p.on('pageerror',e=>errors.push(e.message));
  const L=s=>p.locator(s).first(),tap=s=>L(s).tap(),visible=s=>L(s).waitFor(),hidden=s=>L(s).waitFor({state:'hidden'});
  let stage='start';
  const shot=async tag=>{
    stage=tag;
    await p.screenshot({path:path.join(out,p.viewportSize().width+'-'+tag+'.png')});
  };
  async function noTime(){
    assert.equal(await p.locator('#timeChip:visible,.stopTime:visible,[data-do=passage]:visible').count(),0);
    assert.doesNotMatch(await L('body').innerText(),/时间规划|预计离场|预计逛完|停留\s*\d+\s*分|\d{1,2}:\d\d\s*到|\d{1,2}:\d\d\s*[–—-]\s*\d{1,2}:\d\d/);
  }
  async function info(){
    return p.evaluate(()=>{
      const rect=s=>{
        const el=document.querySelector(s);if(!el)return null;
        const {x,y,width,height}=el.getBoundingClientRect();
        return [x,y,width,height].map(Math.round);
      };
      return {classes:document.documentElement.className,view:rect('#view'),world:rect('#world'),
        handle:rect('.grabList'),list:rect('#list'),route:rect('#routebar'),screen:[innerWidth,innerHeight]};
    });
  }
  async function checkHandle(){
    await visible('.grabList');
    assert(await hit(L('.grabList')),'handle covered');
  }
  async function checkButtons(){
    stage='sheet-buttons';
    for(const [button,mode] of [['.snapDown','mapOnly'],['.snapUp','tallList'],['.snapUp','split']]){
      assert(await hit(L(button)),button+' covered');
      await tap(button);await wait(p,270);
      const m=await info();
      if(mode==='split')assert(!/\b(mapOnly|tallList)\b/.test(m.classes),'button did not restore split');
      else assert(m.classes.split(' ').includes(mode),'button did not open '+mode);
    }
  }
  async function drag(to){
    stage='drag-'+to;
    await checkHandle();
    const handle=await L('.grabList').boundingBox();
    const x=handle.x+handle.width/2,y=handle.y+handle.height/2;
    await p.mouse.move(x,y);await p.mouse.down();
    await p.mouse.move(x,to==='tallList'?2:p.viewportSize().height-2,{steps:14});
    await p.mouse.up();await wait(p);
    const result=await info();
    assert(result.classes.split(' ').includes(to),'drag to '+to+' failed '+JSON.stringify(result));
    return result;
  }
  async function checkEmpty(){
    await visible('#imports');await wait(p);
    assert.equal(await p.locator('#list .treeEntry').count(),0);
    assert.equal(await p.locator('#pins .pin').count(),0,'no simulated booths on the map');
    assert.match(await L('#welcomeTip').innerText(),/CPP.*Excel/);
    assert(!await L('#planNow').isVisible(),'no empty route to start');
    assert.doesNotMatch(await L('body').innerText(),/橘子汽水与晴天|示例清单|示例心愿单|云端往来书/);
    assert(await hit(L('#imports')),'import is offscreen or covered');
    await noTime();await shot('welcome');
  }
  async function checkMap(landscape){
    const m=await info(), [w,h]=m.screen;
    assert(m.classes.split(' ').includes('mapOnly'),'expected map view');
    assert(m.view[2]>=w*.92 && m.view[3]>=h*(landscape ? .68 : .76),'map not using available area '+JSON.stringify(m));
    assert(m.world[2]>0&&m.world[3]>0&&m.world[0]>=m.view[0]-2&&m.world[1]>=m.view[1]-2&&
      m.world[0]+m.world[2]<=m.view[0]+m.view[2]+2&&m.world[1]+m.world[3]<=m.view[1]+m.view[3]+2,'map is cut off '+JSON.stringify(m));
    await checkHandle();await noTime();
    assert(await hit(L('#openMap')),'fullscreen control covered');
    await shot('map');console.log(w,'map',JSON.stringify(m));
  }
  async function checkList(){
    const m=await drag('tallList');
    const [w,h]=m.screen;
    assert(m.handle[1]<=Math.max(70,h*.16),'list handle does not reach top '+JSON.stringify(m));
    assert(m.list[3]>=(w>h?h*.23:h*.5),'full list too short '+JSON.stringify(m));
    await noTime();await shot('list');
    const box=await L('#list').boundingBox();
    await p.mouse.move(box.x+box.width/2,box.y+box.height*.65);
    await p.mouse.wheel(0,6000);await wait(p,480);
    await shot('last');
    const last=p.locator('#list .treeEntry').last();
    assert(await hit(last),'last row inaccessible in full-list view');
    assert(await L('#list').evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight<=2),'cannot reach list bottom');
    console.log(w,'full list to last',JSON.stringify(m));
  }
  async function fullscreen(){
    stage='opening-fullscreen';
    await tap('#openMap');await visible('#bigMap[open]');await wait(p,550);
    await noTime();
    const m=await info(), [w,h]=m.screen;
    const exit=await L('#exitMap').boundingBox();
    assert(await hit(L('#exitMap')),'exit control covered');
    assert(m.view[2]>=w*.94&&m.view[3]>=h*(w>h ? .74 : .71),'full screen chrome too large '+JSON.stringify(m));
    assert(m.world[0]>=m.view[0]-2 && m.world[1]>=m.view[1]-2 &&
      m.world[0]+m.world[2]<=m.view[0]+m.view[2]+2 && m.world[1]+m.world[3]<=m.view[1]+m.view[3]+2,
      'fullscreen must start with a fitted map '+JSON.stringify(m));
    if(w>h)assert(exit.height<=44,'landscape exit button too tall');
    await shot('fullscreen');
    console.log(w,'full map',JSON.stringify(m),'exit height',Math.round(exit.height),'native',
      await p.evaluate(()=>!!document.fullscreenElement));
    if(w>h){
      const blank=()=>p.touchscreen.tap(Math.round(w*.22),Math.round(h*.5));
      await blank();await visible('#bigMap.cleanMap');await wait(p);
      await shot('clean');await blank();await hidden('#bigMap.cleanMap');await wait(p);
    }
    await tap('#exitMap');await hidden('#bigMap');await wait(p);
  }
  try{
    const response=await p.goto(target.href,{timeout:30000});
    assert.equal(response.status(),200);
    await acceptNotice(p);
    console.log(width,'build',await L('meta[name=cp33-build]').getAttribute('content'));
    await checkEmpty();
    if(width===393){
      await p.setViewportSize({width:852,height:280});await wait(p,480);
      await checkEmpty();
      await p.setViewportSize({width,height});await wait(p,540);
    }
    stage='import';
    await tap('#welcomeWays [data-do=add]');await visible('#editor');await tap('#dlg .close');await hidden('#dlg');
    await tap('#welcomeWays [data-do=paste]');await visible('#raw');await tap('#dlg .close');await hidden('#dlg');
    assert.equal(await p.locator('#list .treeEntry').count(),0,'cancelled tasks must leave the list empty');
    await tap('#imports');await tap('#dlg [data-do=paste]');await L('#raw').fill(text);await tap('#dlg [data-do=parse]');
    assert.match(await L('.cppStats').innerText(),/35 个摊位/);
    await tap('#dlg [data-do=confirm]');await hidden('#dlg');
    await visible('#planNow');assert.equal(await p.locator('#list .treeEntry').count(),35);
    await tap('#planNow');await visible('#nextSpot');await hidden('#toast');await wait(p);
    await noTime();
    const mid=await info();
    assert(!/\b(mapOnly|tallList)\b/.test(mid.classes),'expected split view');
    assert(mid.list[3]>60 && mid.view[3]>60,'split view needs visible map and list');
    assert.equal(await L('#progress b').innerText(),'0');
    await shot('route');
    await checkButtons();
    await checkList();await drag('mapOnly');await checkMap(false);await fullscreen();
    await p.reload();await visible('#nextSpot');await wait(p);
    await drag('mapOnly');await checkMap(false);
    await drag('tallList');await checkHandle();
    await tap('.grabList');await wait(p);
    stage='mark';
    const next=await L('#nextSpot').getAttribute('data-v');
    assert(await hit(L('#routebar [data-do=finish]')),'mark button covered');
    await tap('#routebar [data-do=finish]');await wait(p,540);
    assert.equal(await L('#progress b').innerText(),'1');
    assert.notEqual(await L('#nextSpot').getAttribute('data-v'),next);
    await p.reload();await visible('#nextSpot');await wait(p);
    assert.equal(await L('#progress b').innerText(),'1');
    await noTime();await shot('saved');
    if(width===393){
      stage='rotation';
      await p.setViewportSize({width:852,height:280});await wait(p,750);
      await checkMap(true);await fullscreen();await checkList();
      await p.setViewportSize({width,height});await wait(p,650);
      await checkHandle();await noTime();
      assert.equal(await L('#progress b').innerText(),'1');
      await shot('rotated-back');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',width,height,'fresh profile, 35 booths, both drag endpoints, fullscreen, visit + reload, no schedule');
  }catch(e){
    console.error('FAIL',width,height,stage,e.stack.slice(0,800),errors,JSON.stringify(await info().catch(()=>null)));
    await shot(width+'-'+stage+'-failed').catch(()=>{});
    process.exitCode=1;
  }finally{await ctx.close()}
}
(async()=>{
  if(!online)assert(fs.existsSync(path.join(dist,'index.html')),'Run build:web first');
  fs.mkdirSync(out,{recursive:true});
  const b=await chromium.launch({channel:'chrome',headless:true});
  try{await Promise.all([test(b,393,671),test(b,360,690)])}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
