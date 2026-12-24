'use strict';
const acceptNotice=require('./qa-accept-notice.cjs');
// node work/test-sort-019.cjs [https://your-host/]
// No persistent profile. Mock the local build by default. Permit only same-origin GET on live sites.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright');
const online=!!process.argv[2],site=new URL(process.argv[2]||'https://sort019.test/');
assert(site.protocol==='https:'&&!site.username&&!site.password);
const dist=path.resolve(__dirname,'cp33-release/dist');
const out=path.resolve(__dirname,'output/sort019',online?'live':'local');
const booths='壹B12 壹D34 壹G17 壹A10 壹R27 贰W36 贰A13 贰E24 贰S16 贰K42 叁H38 叁M35 叁P26 叁Y32 叁D12 肆Z31 肆H32 肆H40 肆S63 肆S95 肆B05 CPB16 CPB28 CPB37 CPA12 CPA28 CPA40 柒B17 柒L23 柒N08 柒Z15 捌B13 捌A13 捌E15 捌F23'.split(' ');
const csv=['摊位号\t作品名\t社团名称\t热度', ...booths.map((n,i)=>[n,['野草生长','海风纪行','纸飞机与山谷','云端画集','夏末晴空'][i%5]+' · '+(Math.floor(i/5)+1),'星光画社',300+17*i].join('\t'))].join('\n');
const titles={intelligent:'AI智能排序',hot:'按热度',short:'按距离',custom:'自定义'};
async function run(browser){
  const ctx=await browser.newContext({isMobile:true,hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',serviceWorkers:'block',offline:!online,viewport:{width:414,height:650}});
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
  async function more(tag){
    await tap('#allTools');await l('#dlg .toolOptions').waitFor();
    const menu=await l('#dlg .toolOptions').innerText();
    assert.match(menu,/管理心愿单/);
    assert.doesNotMatch(menu,/上传场地图|更换场地图/);
    assert.equal(await p.locator('#dlg [data-do=upload],#dlg [data-do=choosePhoto]').count(),0);
    await shot(tag);
    await tap('#dlg .close');await hidden('#dlg');
  }
  async function check(active){
    await l('#sortTools').waitFor();
    assert.equal(await l('#sortTrigger').getAttribute('aria-expanded'),'true');
    assert.equal((await l('#sortTrigger').innerText()).replace(/\s/g,''),titles[active]);
    const data=await l('#modes').evaluate(el=>{
      const box=r=>[r.left,r.top,r.right,r.bottom];
      const buttons=Array.from(el.querySelectorAll('button'),b=>{
        const r=b.getBoundingClientRect();
        const w=document.createTreeWalker(b,NodeFilter.SHOW_TEXT),rects=[];
        while(w.nextNode()){
          const t=w.currentNode;if(!t.textContent.trim()||t.parentElement.closest('svg'))continue;
          const range=document.createRange();range.selectNodeContents(t);
          rects.push(...Array.from(range.getClientRects(),box));
        }
        return {id:b.id,name:b.innerText.replace(/\s/g,''),on:b.getAttribute('aria-pressed'),b:box(r),rects,hit:[.12,.5,.88].every(x=>b.contains(document.elementFromPoint(r.left+r.width*x,r.top+r.height/2)))};
      });
      const hint=document.querySelector('#sortHint');
      return {buttons,viewport:[0,0,innerWidth,innerHeight],panel:box(el.getBoundingClientRect()),hint:hint?box(hint.getBoundingClientRect()):[0,0,0,0]};
    });
    const {buttons,viewport,panel,hint}=data,detail=JSON.stringify(data);
    const inside=(a,b)=>a[0]>=b[0]-1&&a[1]>=b[1]-1&&a[2]<=b[2]+1&&a[3]<=b[3]+1;
    const overlap=(a,b)=>Math.min(a[2],b[2])-Math.max(a[0],b[0])>1&&Math.min(a[3],b[3])-Math.max(a[1],b[1])>1;
    assert.deepEqual(buttons.map(b=>b.id),Object.keys(titles));
    for(const [i,item] of buttons.entries()){
      assert.equal(item.on,item.id===active?'true':'false');
      assert.equal(item.name,titles[item.id]);
      assert(item.hit&&inside(item.b,viewport)&&inside(item.b,panel)&&!overlap(item.b,hint),detail);
      assert(item.rects.length&&item.rects.every(t=>inside(t,item.b)),detail);
      assert(Math.abs(item.b[1]-buttons[0].b[1])<2&&!buttons.slice(0,i).some(prev=>overlap(prev.b,item.b)),detail);
    }
    if(active==='short'){
      const select=l('#strategy');
      assert(await select.isVisible());
      const size=await select.evaluate(s=>{const css=getComputedStyle(s);return s.clientWidth-parseFloat(css.paddingRight)-parseFloat(css.paddingLeft)-s.selectedOptions[0].text.length*parseFloat(css.fontSize)});
      assert(size>=-1,'distance option is cropped by '+(-size)+'px');
    }
    assert.equal(await l('#sum').innerText(),'35');
  }
  async function choose(id){
    await tap('#'+id);
    if(!await l('#sortTools').isVisible())await tap('#sortTrigger');
    await check(id);
  }
  try{
    const response=await p.goto(site.href,{timeout:30000});
    assert.equal(response.status(),200);
    await l('#welcomeTip').waitFor();
    await acceptNotice(p);
    console.log('Build',await l('meta[name=cp33-build]').getAttribute('content'));
    await more('more-empty');
    assert.equal(await p.locator('#photo').count(),0);
    const prevented=await p.evaluate(()=>{
      const data=new DataTransfer();
      data.items.add(new File(['test'],'venue.pdf',{type:'application/pdf'}));
      return !document.dispatchEvent(new DragEvent('drop',{dataTransfer:data,cancelable:true,bubbles:true}));
    });
    assert(prevented);assert(!await l('#dlg').isVisible());
    await tap('#imports');await tap('#dlg [data-do=paste]');await l('#raw').fill(csv);await tap('#dlg [data-do=parse]');
    assert.match(await l('.cppStats').innerText(),/35 个摊位/);
    await tap('#dlg [data-do=confirm]');await hidden('#dlg');await tap('#planNow');await l('#nextSpot').waitFor();await hidden('#toast');
    await more('more');
    await tap('#sortTrigger');await choose('intelligent');await hidden('#toast');
    await tap('#sortTrigger');await hidden('#sortTools');
    for(const [width,height] of [[414,650],[393,671],[320,650],[852,280]]){
      await p.setViewportSize({width,height});await p.waitForTimeout(420);
      if(width>height){await tap('.snapUp');await l('html.tallList').waitFor();await p.waitForTimeout(280)}
      await tap('#sortTrigger');await check('intelligent');await shot('ai');
      await choose('hot');await shot('hot');
      await choose('short');await shot('short');
      await choose('custom');await shot('custom');
      const first=l('#list .treeEntry');
      const prior=await first.getAttribute('data-booth');
      await l('#list .grip').press('ArrowDown');
      assert.notEqual(await first.getAttribute('data-booth'),prior);
      await choose('intelligent');
      await tap('#sortTrigger');await hidden('#sortTools');
      console.log('PASS',width,height,'AI, heat, distance, custom, manual move and non-overlap');
    }
    assert.deepEqual(errors,[]);
  }catch(e){await shot('failed').catch(()=>{});throw e}finally{await ctx.close()}
}
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await run(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

