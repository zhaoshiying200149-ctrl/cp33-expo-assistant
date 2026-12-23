'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {chromium}=require('playwright');
const src=path.join(__dirname,'cp33-release/src'),web=path.join(__dirname,'cp33-release/dist'),xhs=path.join(__dirname,'xhs/dist');
const official=require('./test-wishlist.cjs');
const fflate=require(path.join(web,'vendor/fflate.js'));
const bundle=fflate.unzipSync(fs.readFileSync(path.join(__dirname,"xhs/CP33.zip")));const sheet=fflate.unzipSync(official.buffer);
const rawSheet=fflate.strFromU8(sheet['xl/worksheets/sheet1.xml']);
const shared=sheet['xl/sharedStrings.xml']?fflate.strFromU8(sheet['xl/sharedStrings.xml']):'';
async function check(browser,isTool,width){
 const kind=isTool?'xhs':'web',id=kind+'-'+width,root=isTool?xhs:web;
 let ctx,p,errors=[],net=[],seenPrivate=false,stage='init';
 try{
 ctx=await browser.newContext({serviceWorkers:'block',viewport:{width,height:width===390?844:900},hasTouch:true,isMobile:width===390,locale:'zh-CN'});
 if(isTool){
  const storage=new Map();
  await ctx.exposeFunction('loadCPWish',async key=>storage.has(key)?storage.get(key):'');
  await ctx.exposeFunction('saveCPWish',async ({key,data})=>{storage.set(key,data);return {errMsg:'setStorage:ok'}});
  await ctx.addInitScript(()=>{window.xhs={launchOptions:{miniToolEnv:{buildVersion:9460000}},miniTool:{getStorage:async({key})=>({data:await window.loadCPWish(key)}),setStorage:window.saveCPWish,removeStorage:async()=>({errMsg:"removeStorage:ok"})}};Object.defineProperty(navigator,'clipboard',{get(){throw Error('clipboard API was called')}})})
 }
 await ctx.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='https://cpp-offline.test'){net.push(url.hostname);return route.abort()}
   const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
   if(isTool){const data=bundle[file];if(!data)return route.abort();return route.fulfill({body:Buffer.from(data),contentType:({'html':'text/html; charset=utf-8','js':'application/javascript','css':'text/css','svg':'image/svg+xml'})[file.split('.').pop()]})}
   const candidate=path.join(root,file),p=fs.existsSync(candidate)?candidate:!isTool?path.join(web,file):null;
   if(!p||!p.startsWith(__dirname+path.sep)||!fs.existsSync(p))return route.abort();
   return route.fulfill({path:p});
 });
 p=await ctx.newPage();p.setDefaultTimeout(3500);p.on('pageerror',e=>errors.push(e.message.slice(0,100)));
 const L=s=>p.locator(s).first(),click=s=>L(s).tap(),act=k=>click('#dlg [data-do="'+k+'"]'),shot=n=>p.screenshot({path:path.join(__dirname,'output/playwright/paste-'+id+'-'+n+'.png')});
 const list=()=>p.locator('#list .treeEntry').count();
 const open=async()=>{await click('#imports');if(!isTool)await act('paste');await L('#raw').waitFor()};
 const paste=async s=>{await L('#raw').fill(s);await act('parse')};
 const commit=async()=>{await act('confirm');await L('#dlg').waitFor({state:'hidden'})};
 await p.goto('https://cpp-offline.test/');await L('#list .treeEntry').waitFor();
 stage='invalid';await open();if(isTool)assert(!await L('#clipRead').count());await p.waitForTimeout(175);await shot('blank');await paste('https://www.example.com/');assert((await L('#pasteStatus').textContent()).includes('链接'));
 stage='tsv';const block='作品名\t摊位号\t社团名称\tCPP热度\t单价\n第一件\t壹B82\t甲\t120\t40\n第二件\t壹B82\t甲\t130\t50\n第三件\t贰W36\t乙\t650\t25\n第四件\t壹D34\t丙\t\t\n第一件\t壹B82\t甲\t120\t40\n缺少摊号\t\t无\t60\t90';
 await paste(block);await L('.cppStats').waitFor();assert((await L('.cppStats').innerText()).includes('4 件展品 · 3 个摊位'));assert((await L('.cppStats').innerText()).includes('去重 1 条'));await click('.cppNotice summary');assert((await L('.cppNotice').innerText()).includes('第 7 行'));await shot('review');
 stage='back';await click('#backPaste');assert.equal(await L('#raw').inputValue(),block);await act('parse');await commit();assert.equal(await list(),3);assert.equal(await p.locator('#list .rowtitle').count(),4);
 stage='progress';await click('#planNow');await L('#nextSpot').waitFor();stage='timing';await click('#timeChip');await L('#passTime').fill('14:48');await L('#passPace').fill('10');await L('#walkPace').fill('4');await click('#addBreak');await L('.dpRest input[type=time]').fill('15:00');await L('#rest0').fill('13');await L('.dpSlot[data-booth=壹D34] input').fill('31');await L('#exitPick').selectOption('north');await L('#passPace').blur();await p.waitForTimeout(260);await shot('timing');await L('#dayStops').scrollIntoViewIfNeeded();await p.waitForTimeout(350);await shot('slots');await click('#applyDay');await p.waitForTimeout(350);await shot('route');const visited=await L('#nextSpot').getAttribute('data-v');await click('#routebar [data-do=finish]');await click('#asWish');await open();await paste(block);assert((await L('#cppMerge').innerText()).includes('新增 0 件'));await commit();assert.equal(await L('#list .treeEntry[data-booth="'+visited+'"] .treeStatus').textContent(),'已逛');
 stage='short';await open();await paste('壹B82 第一件\n捌A24 新作品 2026\n未知作品\n捌A24 第二件');assert((await L('#cppMerge').innerText()).includes('新增 2 件'));assert((await L('.cppNotice').innerText()).includes('跳过 1 条'));assert(!(await L('.preview').innerText()).includes('热度 2,026'));await commit();
 stage='storage';await p.waitForTimeout(430);await p.reload();await L('#list .treeEntry').waitFor();assert.equal(await list(),4);assert.equal(await L('#list .treeEntry[data-booth="'+visited+'"] .treeStatus').textContent(),'已逛');
 stage='checkTiming';await click('#asRoute');await click('#timeChip');assert.equal(await L('#passTime').inputValue(),'14:48');assert.equal(await L('#exitPick').inputValue(),'north');assert.equal(await L('#rest0').inputValue(),'13');await click('#passBack');await click('#asWish');stage='official';seenPrivate=true;
 const officialText=await p.evaluate(({rawSheet,shared})=>{
   const parser=new DOMParser(),sheet=parser.parseFromString(rawSheet,'application/xml'),strings=shared?[...parser.parseFromString(shared,'application/xml').getElementsByTagName('si')].map(s=>s.textContent):[];
   const quote=s=>/["\t\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
   return [...sheet.getElementsByTagName('row')].map(row=>[...row.getElementsByTagName('c')].map(c=>quote(c.getAttribute('t')==='s'?strings[+c.textContent]:c.textContent)).join('\t')).join('\n');
 },{rawSheet,shared});
 await open();await paste(officialText);await L('.cppStats').waitFor();assert((await L('.cppStats').innerText()).includes('3 件展品 · 3 个摊位'));await click('#replace');await commit();assert.equal(await list(),3);assert(!await L('#viewModes').isVisible());
 if(!isTool){stage='excel';await click('#imports');const [upload]=await Promise.all([p.waitForEvent('filechooser'),act('import')]);await upload.setFiles(official);await L('.cppStats').waitFor();assert((await L('#cppMerge').innerText()).includes('新增 0 件'));await commit();assert.equal(await list(),3)}
 stage='finish';assert.equal(errors.length,0);assert.equal(net.length,0);console.log(id,'PASS: invalid, table, skipped, back, dedup, progress, short, reload, synthetic CPP copy, native XLSX if web, no external requests')
 }catch(e){console.log(id,stage,'FAIL',seenPrivate?e.name:e.message.slice(0,290),errors.length,!seenPrivate?errors:[]);process.exitCode=1}
 finally{if(ctx)await ctx.close()}
}
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{await Promise.all([[true,390],[false,390],[false,1440]].map(pair=>check(browser,...pair)))}finally{await browser.close()}})()



