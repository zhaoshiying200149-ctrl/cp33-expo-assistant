'use strict';
const acceptNotice=require('./qa-accept-notice.cjs');
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const out=path.resolve(__dirname,'../outputs'),shots=path.resolve(__dirname,'output/playwright/mobile-merge');
fs.mkdirSync(shots,{recursive:true});
async function test(b,mini){
 const label=mini?'mini':'web', errors=[];
 const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block',timezoneId:'Asia/Shanghai',locale:'zh-CN'});
 const page=await ctx.newPage(),start=pathToFileURL(path.join(out,mini?'CP33-小红书模拟体验.html':'CP33-今日行程本地版.html')).href;
 page.setDefaultTimeout(5000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.url()!==start&&!/^(blob:|data:)/.test(r.url()))errors.push(r.url().slice(0,100))});
 const l=s=>page.locator(s).first(),tap=s=>l(s).tap(),inDlg=k=>'#dlg [data-do="'+k+'"]';
 const shot=async name=>{await page.waitForTimeout(200);await page.screenshot({path:path.join(shots,label+'-'+name+'.png')})};
 const dialog=async()=>{await tap('#imports');if(!mini)await tap(inDlg('paste'));await l('#raw').waitFor()};
 const parse=async text=>{await l('#raw').fill(text);await tap(inDlg('parse'))};
 const names=['春日寄信','纸飞机与山谷','海岸通信','雨天散步','星星日记'];
 const list=['摊位号\t作品名\t热度\t社团名称',...names.map((s,i)=>'壹B82\t'+s+'\t'+(300+10*i)+'\t山海画室'),'贰W36\t寄往云端\t121\t飞鸟社','叁H38\t潮汐来信\t299\t夏日放映室'].join('\n');
 try{
  await page.goto(start);await l('#welcomeTip').waitFor();
  await acceptNotice(page);
  await tap('#appearanceToggle');await tap('[data-look=bunny]');
  await page.waitForFunction(()=>document.querySelector('.brand img').naturalWidth>0);
  await tap('#appearanceToggle');await tap('[data-look=simple]');
  await dialog();await shot('import');
  await parse('COMICUP 32\n壹A02\t春天\nCOMICUP 33\n壹A06\t夏天');
  assert.match(await l('.cppStats').innerText(),/1 件展品 · 1 个摊位/);
  assert.equal(await l('.preview').innerText().then(t=>t.includes('春天')),false);
  await tap('#backPaste');
  await parse('壹A02\t春天\n壹A06 夏天\n贰D03\t秋天');
  assert.match(await l('.cppStats').innerText(),/3 件展品 · 3 个摊位/);
  await tap('#backPaste');
  await parse('摊位号\t展品名称\t类型\t热度\t筹备状态\t原作\t社团名称\n壹A02\t\n【春】春天2020\n漫画\t136\t策划中\t甲作\t春雨社');
  const t=await l('.preview').innerText();assert(t.includes('136')&&t.includes('春雨社'),t);
  await tap('#backPaste');await parse(list);await tap(inDlg('confirm'));
  await tap('.rowtitle[title="纸飞机与山谷"]');await l('#bubble').waitFor();
  assert.equal(await l('#bubble .chosenWork').innerText().then(t=>t.includes('纸飞机与山谷')),true);
  await shot('selected');await tap('#bubble [data-do=edit]');
  assert.equal(await l('#book').inputValue(),'纸飞机与山谷');
  await l('#book').fill('纸飞机与山谷 · 加印版');await tap('#editor button[type=submit]');
  await l('#dlg').waitFor({state:'hidden'});await page.waitForTimeout(350);
  for(let i=0;i<5;i++){
   await tap('#allTools');await tap('#dlg .close');await page.reload();
   await l('.rowtitle[title="纸飞机与山谷 · 加印版"]').waitFor();await l('.rowtitle[title="春日寄信"]').waitFor()
  }
  await tap('#planNow');await l('#nextSpot').waitFor();await tap('#routebar [data-do=finish]');
  await page.waitForTimeout(340);await page.reload();await l('#nextSpot').waitFor();
  assert.equal(await l('#progress b').innerText(),'1');
  await tap('#asWish');await dialog();
  await parse('共1件展品\n摊位号\t展品名称\n壹R60壹R61\t花与四季');
  assert.match(await l('.cppStats').innerText(),/1 件展品 · 2 个摊位/);
  await shot('linked');
  {
   // Preserve progress when selecting just one booth on a linked work.
   assert.equal(await l('#cppJoint0').inputValue(),'all');
   await l('#cppJoint0').selectOption('壹R61');
   assert.match(await l('.cppStats').innerText(),/1 件展品 · 1 个摊位/);
   await tap(inDlg('confirm'));await l('[data-booth=壹R61]').waitFor();
   assert.equal(await page.locator('[data-booth=壹R60]').count(),0);
   assert.equal(await l('#progress b').innerText(),'1');
  }
  assert.deepEqual(errors,[]);
  console.log(label,'PASS standalone offline · event filter · mixed separators · split metadata · selection/save · 5 immediate reloads · visit persistence · linked booths');
 }catch(e){await shot('failure');console.error(label,errors,e.stack.slice(0,600));process.exitCode=1}finally{await ctx.close()}
}
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{await test(b,false);await test(b,true)}finally{await b.close()}})();
