'use strict';
const path=require('path'),fs=require('fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const base=require('url').pathToFileURL(path.resolve(__dirname,'../outputs/CP33-今日行程本地版.html')).href||'http://127.0.0.1:57960/',mobile=process.argv[3]!=='desktop',mini=base==='mini';
const tag='local-preview'||(mini?'xhs':(base.startsWith('https')?'tcb':'web')+(mobile?'390':'1440'));
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});const ctx=await b.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},hasTouch:mobile,isMobile:mobile,locale:'zh-CN',timezoneId:'Asia/Shanghai'});
 if(mini){
  const entries=require('./cp33-release/dist/vendor/fflate.js').unzipSync(fs.readFileSync(path.join(__dirname,'xhs/CP33.zip')));
  await ctx.route('**/*',r=>{const f=entries[new URL(r.request().url()).pathname.slice(1)];if(!f)return r.abort();return r.fulfill({status:200,body:Buffer.from(f),contentType:r.request().url().endsWith('js')?'application/javascript':r.request().url().endsWith('css')?'text/css':r.request().url().endsWith('svg')?'image/svg+xml':'text/html'})});
  await ctx.addInitScript(()=>{window.xhs={launchOptions:{miniToolEnv:{buildVersion:9460001}},miniTool:{getStorageInfo:async()=>({keys:Object.keys(localStorage)}),getStorage:async({key})=>({data:localStorage.getItem(key)}),setStorage:async({key,data})=>{localStorage.setItem(key,data);return {errMsg:'setStorage:ok'}},removeStorage:async({key})=>localStorage.removeItem(key),getWindowInfo:async()=>({windowHeight:innerHeight,safeArea:{top:30,bottom:innerHeight-22},menuButtons:{capsule:{width:80,height:35,bottom:76}}})}}})
 }
 const p=await ctx.newPage();p.setDefaultTimeout(4400);
 const err=[];p.on('pageerror',e=>{err.push(e.message);console.log(tag,e.message.slice(0,160))});
 const L=s=>p.locator(s),click=s=>mobile?L(s).first().tap():L(s).first().click(),act=a=>click('#dlg [data-do="'+a+'"]'),val=(s,v)=>L(s).first().fill(v),wait=ms=>p.waitForTimeout(ms),shot=async s=>{await wait(210);await p.screenshot({path:path.join(__dirname,'output/playwright/day-'+tag+'-'+s+'.png')})};
 try{
  const r=await p.goto(mini?'https://offline.invalid/index.html':base,{timeout:20000});assert.equal(r.status(),200);await L('.treeEntry').first().waitFor();if(!mini)await L('#offlineState[data-state="ok"]').waitFor({timeout:14000});await ctx.setOffline(true);
  assert(!await L('#timeChip').count());await click('#imports');if(!mini)await act('paste');
  await val('#raw','摊位号\t作品名\t热度\n肆B05\t作品一\t100\n肆B05\t作品二\t90\nCPB16\t作品三\t80\n贰W36\t作品四\t20');
  await act('parse');await act('confirm');await click('#planNow');await click('#sortTrigger');await click('#hot');await wait(150);
  if(await L('#hot').isVisible())await click('#sortTrigger');await click('#timeChip');await val('#passTime','14:34');await val('#walkPace','5');await val('#passPace','10');
  await val('.dpSlot[data-booth="肆B05"] input','15');assert((await L('#slotRows').innerText()).includes('直连'));
  await val('#passTime','14:35');assert((await L('#slotRows').innerText()).includes('绕行'));await val('#passTime','14:30');
  await click('#addBreak');await val('.dpRest input[type=time]','14:41');await val('#rest0','15');await L('#exitPick').selectOption('east');
  await shot('form');console.log(tag,'slots',await L('#slotRows').innerText());console.log(tag,'summary',await L('#daySummary').innerText(),await L('#peakHint').innerText());
  assert.equal(await L('.dpSlot').count(),3);assert((await L('#slotRows').innerText()).includes('14:35–15:05'));assert((await L('#slotRows').innerText()).includes('绕行'));assert((await L('#slotRows').innerText()).includes('15:15–15:25'));
  await click('#addBreak');await val('.dpRest:nth-child(2) input[type=time]','14:42');assert(await L('#applyDay').isDisabled());await click('.dpRest:nth-child(2) button');
  await L('#slotTitle').evaluate(e=>e.scrollIntoView({block:'center'}));await shot('slots');await click('#applyDay');await L('#dlg').waitFor({state:'hidden'});await wait(3800);await shot('route');await p.reload();await L('#nextSpot').waitFor();assert((await L('#list').innerText()).includes('14:35–15:05'));await click('#routebar [data-do=finish]');await wait(450);await click('#timeChip');
  console.log('progress',tag,await L('#timeMode').innerText(),await L('#slotRows').innerText());assert((await L('#timeMode').innerText()).includes('15:05'));assert((await L('#slotRows').innerText()).includes('15:15–15:25'));await click('#passBack');
  for(let i=0;i<2;i++){await click('#routebar [data-do=finish]');await wait(360)}
  await L('.exitSummary').waitFor();console.log('done',tag,await L('.exitSummary').innerText());await click('.exitSummary');assert((await L('#peakHint').innerText()).includes('东登录厅'));await shot('done');assert.deepEqual(err,[]);console.log('OK',tag)
 }catch(e){await shot('failure');console.log('FAIL',tag,e.message.slice(0,270));process.exitCode=1}finally{await b.close()}
})()

