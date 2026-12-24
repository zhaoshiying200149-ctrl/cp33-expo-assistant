'use strict';
const acceptNotice=require('../qa-accept-notice.cjs');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const entries=require('../cp33-release/dist/vendor/fflate.js').unzipSync(fs.readFileSync(path.join(__dirname,process.argv[2]==='full'?'../xhs/CP33.zip':'CP33.zip')));
async function run(b,width,height,old=false){
 const ext='https://offline.invalid/',errors=[],external=[];
 const ctx=await b.newContext({viewport:{width,height},hasTouch:true,isMobile:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',offline:true});
 const name=(process.argv[2]==='full'?'mini-full-qa020-':'mini-qa020-')+width;
 await ctx.route('**/*',async route=>{
  const url=route.request().url(),key=url.slice(ext.length);
  if(url.startsWith(ext)&&entries[key]){
    return route.fulfill({body:Buffer.from(entries[key]),status:200,headers:{'content-type':({js:'application/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml'})[key.split('.').pop()]+'; charset=utf-8','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'"}})
  }
  external.push(url.slice(0,90));return route.abort()
 });
 const p=await ctx.newPage();p.setDefaultTimeout(6500);
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,154))});
 p.on('pageerror',e=>errors.push(e.message.slice(0,175)));
 await p.addInitScript(({old})=>{
   if(old){
     delete HTMLDialogElement.prototype.showModal;delete HTMLDialogElement.prototype.close;
     delete Array.prototype.at;delete Array.prototype.flatMap;delete Array.prototype.flat;delete String.prototype.matchAll;delete String.prototype.replaceAll;delete HTMLFormElement.prototype.requestSubmit;
     delete Element.prototype.replaceChildren;delete Object.hasOwn;delete Object.fromEntries;delete window.ResizeObserver;delete Blob.prototype.arrayBuffer;delete CanvasRenderingContext2D.prototype.roundRect;
   }
   window.xhs={launchOptions:{miniToolEnv:{buildVersion:old?9460001:9560010,userDataPath:'mock://files'}},miniTool:{
    getStorageInfo:async()=>({keys:Object.keys(localStorage)}),getStorage:async({key})=>({data:localStorage.getItem(key)}),
    setStorage:async({key,data})=>{localStorage.setItem(key,data);return {errMsg:'setStorage:ok'}},
    removeStorage:async({key})=>{localStorage.removeItem(key);return {errMsg:'removeStorage:ok'}},
    getWindowInfo:async()=>({windowHeight:innerHeight,safeArea:{top:34,bottom:innerHeight-24},menuButtons:{capsule:{width:80,height:36,bottom:74}}}),
    saveImageToPhotosAlbum:async({filePath})=>{if(window.failureMessage)return {errMsg:'saveImageToPhotosAlbum:fail permission denied'};if(!filePath.startsWith('data:image/png;base64,')||window.rejected)throw Error();window.hasImage=filePath.length;return {errMsg:'saveImageToPhotosAlbum:ok'}}
   }};
 },{old});
 const L=s=>p.locator(s),tap=s=>L(s).first().tap(),act=k=>tap('#dlg [data-do="'+k+'"]'),shot=async tag=>{await p.waitForTimeout(200);await p.screenshot({path:path.join(__dirname,name+'-'+tag+'.png')})},close=()=>tap('#dlg .close');
 const tools=async k=>{await tap('#allTools');const txt=await L('#dlg').innerText();assert(!/分享工具|传到手机|下载|离线使用|账号同步|PDF/.test(txt));await act(k)};
 try{
  await p.goto(ext+'index.html');await L('#miniLoading').waitFor({state:'hidden'});await L('#welcomeTip').waitFor();
  await acceptNotice(p);assert.equal(await L('#list .treeEntry').count(),0);await shot('start');
  assert(!await L('#viewModes').isVisible());assert.equal(await L('[target=_blank],a[download],#xlsx').count(),0);
  const h=await L('#allTools').boundingBox();if(!old)assert(h.y>=74);
  await tap('#openMap');await L('#bigMap[open]').waitFor();await tap('#exitMap');assert.equal(await L('#bigMap').isVisible(),false);
  await tap('#imports');await shot('paste');
  const tab='摊位号\t作品名\t热度\n壹B82\t作品一\t101\n壹D34\t作品二\t102\n壹I59\t作品三\t103\n贰W36\t作品四\t105\n肆B05\t作品五\t155';
  await L('#raw').fill(tab);await act('parse');await act('confirm');await L('#dlg').waitFor({state:'hidden'});assert.equal(await L('#list .treeEntry').count(),5);

  await shot('list');
  await tap('#planNow');await L('#nextSpot').waitFor();await tap('.snapUp');await tap('#sortTrigger');await tap('#custom');await tap('#sortTrigger');
  const rows=()=>L('#list .treeEntry').evaluateAll(els=>els.map(el=>el.dataset.booth));
  const initial=await rows(),one=await L('#list .grip').nth(0).boundingBox(),two=await L('#list .grip').nth(1).boundingBox();
  assert(await L('#list .rowtitle').first().evaluate(el=>getComputedStyle(el).webkitUserSelect==='none'&&!el.dispatchEvent(new Event('contextmenu',{bubbles:true,cancelable:true}))));
  const x=one.x+one.width*.5,y=one.y+one.height*.5;
  await p.mouse.move(x,y);await p.mouse.down();await p.waitForTimeout(510);
  await p.mouse.move(x,two.y+two.height*.68,{steps:5});await L('.drag-ghost').waitFor();await shot('drag');
  await p.mouse.up();await p.waitForTimeout(450);
  assert.notEqual((await rows())[0],initial[0]);
  await tap('#routebar [data-do=finish]');await tap('#routebar [data-do=later]');await tap('#asWish');await tap('#deleteWishes');await L('#wipeList').waitFor();
  assert.equal(await L('#wipeList input').count(),5);
  await L('#wipeQuery').fill('壹');await tap('#wipeAll');await L('#wipeQuery').fill('');
  assert.equal(await L('#wipeList input:checked').count(),3);
  await shot('delete');
  await tap('#wipeDelete');await tap('#cancelWipe');assert.equal(await L('#wipeList input:checked').count(),3);
  await tap('#wipeDelete');await tap('#confirmWipe');
  const saved=n=>p.waitForFunction(n=>JSON.parse(localStorage.getItem('cp33.wish.v1')).state.items.length===n,n);
  await saved(2);await p.reload();await L('#list .treeEntry').first().waitFor();assert.equal((await rows()).length,2);
  await tap('#deleteWishes');await tap('#wipeClear');await tap('#confirmWipe');await saved(0);await p.reload();await L('#welcomeTip').waitFor();await shot('empty');
  const state=await p.evaluate(()=>JSON.parse(localStorage.getItem('cp33.wish.v1')).state);
  assert(!state.routePlanned&&!(state.manualOrder||[]).length&&!state.deferred.length&&!state.visitTrail.length&&!state.diagramStart);
  assert.equal(await L('#pins .pin').count(),0);assert.equal(await L('#wire path').count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(name,'PASS long press + drag, search, select, cancel, delete, saved count, wipe, empty state',process.argv[2]||'review');
 }catch(err){await shot('error');console.error(name,errors,external,err.stack.slice(0,780));process.exitCode=1}
 finally{await ctx.close()}
}
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{await Promise.all([run(browser,390,844),run(browser,360,690,true)])}finally{await browser.close()}})().catch(e=>{console.error(e.message.slice(0,255));process.exitCode=1});
