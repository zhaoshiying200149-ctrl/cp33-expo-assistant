'use strict';
// Run after build.cjs. Fixtures stay outside the project. No screenshot,
// filename or content of the user's wishlist is written to disk or to logs.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const {unzipSync}=require('../cp33-release/assets/vendor/fflate.js');
const [detail,table]=process.argv.slice(2);
if(![detail,table].every(p=>p&&fs.existsSync(p))){
  console.error('Usage: node check-field-flow.cjs <CPP detail screenshot> <24-row wishlist screenshot>');
  process.exit(2);
}
// CP33_FIELD_EXPECTED JSON is kept outside source control. It contains
// detail: [booth,heat,circle], codes: space-separated codes, heats:
// 24 numbers, and truncated: zero-based index of the one clipped row.
const expected=JSON.parse(process.env.CP33_FIELD_EXPECTED||'null');
assert(expected,'Set CP33_FIELD_EXPECTED to the expected fields for these fixtures');
const {detail:[number,heat,name],heats,truncated}=expected;
const codes=expected.codes.split(' ');
assert(codes.length===24&&heats.length===24&&truncated>=0&&truncated<10);
const key='cp33.wish.v1';
const origin='https://offline.invalid/';
const files=unzipSync(fs.readFileSync(process.argv[4]||path.join(__dirname,'CP33.zip')));
let stage='start';
async function run(browser){
  const context=await browser.newContext({
    viewport:{width:360,height:780},isMobile:true,hasTouch:true,
    locale:'zh-CN',timezoneId:'Asia/Shanghai',offline:true,serviceWorkers:'block'
  });
  let external=0,errors=0;
  const mime={js:'application/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml'};
  await context.route('**/*',route=>{
    const url=route.request().url(),name=url.slice(origin.length);
    if(!url.startsWith(origin)||!Object.hasOwn(files,name)){external++;return route.abort()}
    return route.fulfill({body:Buffer.from(files[name]),headers:{
      'content-type':mime[path.extname(name).slice(1)]+'; charset=utf-8',
      'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'"
    }});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(45000);
  page.on('pageerror',()=>errors++);
  page.on('console',m=>{if(m.type()==='error')errors++});
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:undefined});
    window.xhs={launchOptions:{miniToolEnv:{buildVersion:9560010,userDataPath:'mock://files'}},miniTool:{
      getStorageInfo:async()=>({keys:Object.keys(localStorage)}),
      getStorage:async({key})=>({data:localStorage.getItem(key)}),
      setStorage:async({key,data})=>{localStorage.setItem(key,data);return {errMsg:'setStorage:ok'}},
      removeStorage:async({key})=>{localStorage.removeItem(key);return {errMsg:'removeStorage:ok'}},
      getWindowInfo:async()=>({windowHeight:innerHeight,safeArea:{top:34,bottom:innerHeight-24},menuButtons:{capsule:{width:80,height:36,bottom:74}}})
    }};
  });
  const find=selector=>page.locator(selector);
  const tap=selector=>find(selector).tap();
  const row=i=>find('.shotRow[data-index="'+i+'"]');
  const review=async images=>{
    await find('#welcomeTip,#list .treeEntry').first().waitFor();
    await tap('#imports');
    await find('#shotFiles').setInputFiles(images);
    await row(0).waitFor();
    await find('#shotConfirm:enabled').waitFor();
    assert(await find('#dlg').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
  };
  const confirm=async count=>{
    await tap('#shotConfirm');
    await find('#dlg').waitFor({state:'hidden'});
    await page.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k))?.state?.items?.length===n,[key,count]);
  };
  const items=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).state.items,key);
  await page.goto(origin+'index.html');
  await require('../qa-accept-notice.cjs')(page);
  stage='detail preview';
  await review([detail]);
  assert.equal(await row(0).locator('.shotBooth').inputValue(),number);
  assert.equal(await row(0).locator('.shotHeat').inputValue(),String(heat));
  assert.equal(await row(0).locator('.shotCircle').inputValue(),name);
  await confirm(1);
  const first=(await items())[0];
  assert(first.booth===number&&first.heat===heat&&first.circle===name);
  stage='table preview';
  await review([table]);
  assert.match(await find('#shotSummary').innerText(),/24 件/);
  assert.match(await row(truncated).locator('.shotFlag').innerText(),/截断/);
  await tap('#shotCut');
  assert(await row(truncated).evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}));
  let filled=0;
  for(let i=0;i<codes.length;i++){
    stage='table row '+(i+1);
    if(i&&i%10===0)await tap('#shotNext');
    assert.equal(await row(i).locator('.shotBooth').inputValue(),codes[i]);
    assert.equal(await row(i).locator('.shotHeat').inputValue(),String(heats[i]));
    if((await row(i).locator('.shotCircle').inputValue()).trim())filled++;
  }
  assert(filled>0);
  stage='correct fields across pages';
  await find('#shotPage').selectOption('0');
  await row(0).locator('.shotBooth').fill('壹C09');
  await row(0).locator('.shotHeat').fill('0');
  await row(0).locator('.shotCircle').fill('模拟修正社团');
  await tap('#shotNext');
  await row(12).locator('.shotHeat').fill('-6');
  await tap('#shotPrev');
  await tap('#shotConfirm');
  await find('#shotWarning').waitFor();
  assert(await row(12).locator('.shotHeat').evaluate(el=>el===document.activeElement));
  await row(12).locator('.shotHeat').fill(String(heats[12]));
  await confirm(25);
  stage='row preservation';
  const all=await items(),user=all[1];
  assert.equal(first.uid,all[0].uid);
  assert(user.booth==='壹C09'&&user.heat===0&&user.circle==='模拟修正社团');
  assert.equal(new Set(all.map(x=>x.shotKey)).size,25);
  for(let i=1;i<codes.length;i++){
    assert.equal(all[i+1].booth,codes[i]);assert.equal(all[i+1].heat,heats[i]);
  }
  stage='reload and duplicate import';
  await page.reload();
  await review([table,detail]);
  assert.match(await find('#shotCounts').innerText(),/新增 0 件/);
  assert.equal(await row(0).locator('.shotBooth').inputValue(),'壹C09');
  assert.equal(await row(0).locator('.shotHeat').inputValue(),'0');
  assert.equal(await row(0).locator('.shotCircle').inputValue(),'模拟修正社团');
  await confirm(25);
  await page.waitForTimeout(400);
  const after=await items();
  assert.deepEqual(after.map(x=>[x.uid,x.heat,x.circle,x.booth]),all.map(x=>[x.uid,x.heat,x.circle,x.booth]));
  assert.equal(errors+external,0);
  await context.close();
  console.log('PASS offline 360px: detail 3/3, 24 table booth/heat pairs, '+filled+' name suggestions, truncation, paging, validation, edits, persistence, reimport');
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{await run(browser)}finally{await browser.close()}
})().catch(err=>{console.error('FAIL offline field review at '+stage,err.name,err.stack.split('\n').filter(x=>x.includes('check-field-flow.cjs')).join(' '));process.exitCode=1});
