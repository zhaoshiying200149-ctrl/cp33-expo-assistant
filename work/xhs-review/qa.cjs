'use strict';
const acceptNotice=require('../qa-accept-notice.cjs');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const entries=require('../cp33-release/assets/vendor/fflate.js').unzipSync(fs.readFileSync(path.join(__dirname,'CP33.zip')));
async function run(b,width,height,old=false){
 const ext='https://offline.invalid/',errors=[],external=[];
 const ctx=await b.newContext({viewport:{width,height},hasTouch:true,isMobile:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',offline:true});
 const name='mini-'+width;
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
  const noManual=async()=>{
   assert.equal(await L('#photo,#entry,[data-do=mapInfo],[data-do=place],[data-do=placeStart],[data-do=customPos],[data-do=choosePhoto]').count(),0);
   assert(!/场地图|底图|标记入口|校正位置|手动定位|待定位/.test(await L('body').innerText()))
  };
  await tap('#allTools');await noManual();await shot('tools');await close();
  await tools('guide');await noManual();await close();
  await tools('manageList');await noManual();await close();
  await tap('#openMap');await L('#bigMap[open]').waitFor();await tap('#exitMap');assert.equal(await L('#bigMap').isVisible(),false);
  await tap('#imports');await shot('paste');
  const tab='摊位号\t作品名\t热度\n壹B82\t作品一\t101\n壹D34\t作品二\t102\n壹I59\t作品三\t103\n贰W36\t作品四\t105\n肆B05\t作品五\t155';
  await L('#raw').fill(tab);await act('parse');await act('confirm');await L('#dlg').waitFor({state:'hidden'});assert.equal(await L('#list .treeEntry').count(),5);
  await tap('#appearanceToggle');await tap('[data-look=bunny]');await p.waitForTimeout(230);assert.equal(await L('.brand img').evaluate(e=>e.naturalWidth>0),true);
  await tap('#appearanceToggle');await tap('[data-look=simple]');
  const state=()=>p.evaluate(()=>CPLinked.snapshot());
  const wait=()=>p.waitForTimeout(360);
  const split=async()=>{if(await L('html.mapOnly').count()&&!await L('#bigMap').isVisible())await tap('.grabList');await wait()};
  const switchDay=async d=>{
    await tap('#lkDay');await tap('[data-do=lkSwitch][data-v="'+d+'"]');
    await p.waitForFunction(d=>linkedDay===d&&document.querySelector('#miniLoading').hidden,d);
    await wait()
  };
  assert.equal((await state()).points,10745);
  assert.match(await L('.lkByline').innerText(),/铁狼&江江&pigeonry/);
  await tap('#chooseGate');await shot('gate');assert.equal(await L('#gateOptions button[data-gate]').count(),4);
  await tap('[data-gate="1"]');assert.equal((await state()).start,'VIP');
  await tap('#chooseGate');await tap('[data-gate=pick]');await shot('choose-start');await tap('#pick button');await split();
  assert.equal(await L('#gateCaption').textContent(),'VIP');
  await tools('save');await act('boothPng');await L('#sheetImage').waitFor();await tap('#sheetAlbum');await p.waitForFunction(()=>window.hasImage>2000);await p.evaluate(()=>window.rejected=true);await tap('#sheetAlbum');
  assert((await L('#sheetInfo').innerText()).includes('未保存'));
  await p.evaluate(()=>{window.rejected=false;window.failureMessage=true});await tap('#sheetAlbum');
  assert((await L('#sheetInfo').innerText()).includes('未保存'));await close();
  await tools('save');await act('txt');assert((await L('#plainList').inputValue()).includes('肆B05'));await close();
  await p.reload();await L('#list .treeEntry').first().waitFor();assert((await L('#list').innerText()).includes('肆B05'));await tools('profiles');await close();
  await tap('#planNow');await L('#nextSpot').waitFor();await wait();await shot('plan');
  const aligned=async()=>assert.deepEqual((await state()).route,await p.evaluate(()=>trip.map(g=>g.booth)));
  await aligned();
  const n=(await state()).route.length;assert(n>=3);assert((await state()).markers.some(m=>m.n===1));
  await tap('#mapkey .legView');await wait();assert.equal((await state()).route.length,1);
  await tap('#mapkey .legView');await wait();await aligned();
  await tap('#nextSpot');await L('#bubble [data-do=edit]').waitFor();await noManual();await shot('bubble');
  await tap('#bubble [data-do=linkedDoors]');await tap('#dlg [data-do=lkShowExit]');await wait();assert((await state()).exit);
  await tap('#lkBack');await tap('#lkSearch');await L('#lkQ').fill('全职高手');
  await tap('[data-do=lkZoneList]');await tap('.lkResults [data-do=lkZone]');await wait();assert.equal((await state()).chosen,'蝴蝶蓝的世界');
  await tap('#fit');await split();
  await tap('#routebar [data-do=finish]');await tap('#routebar [data-do=later]');await tap('#asWish');await shot('status');assert.equal(await L('.cancelLater').count(),1);
  await tap('#asRoute');await tap('#lkSearch');await L('#lkQ').fill('CPS75');await act('lkSpot');await act('lkStart');await wait();
  assert.equal((await state()).start,'CPS75');
  await p.reload();await L('#nextSpot').waitFor();assert.equal((await state()).start,'CPS75');await aligned();
  await tools('save');await act('png');await L('#sheetImage').waitFor();await shot('routeImage');await close();
  await switchDay('27');assert.equal((await state()).route.length,0);assert.equal(await L('#list .treeEntry').count(),0);
  await tap('#lkSearch');await L('#lkQ').fill('壹创01');await act('lkSpot');await act('lkAdd');
  assert.equal(await L('#code').inputValue(),'壹创01');await L('#book').fill('手动测试');await tap('#pickup');await tap('#editor [type=submit]');await L('#dlg').waitFor({state:'hidden'});
  await wait();await p.reload();await L('#list .treeEntry').first().waitFor();
  assert.equal(await p.evaluate(()=>S.items[0].pickup),true);assert.equal((await L('#lkDay').innerText()).trim(),'12.27');
  await switchDay('26');await aligned();assert.equal((await state()).start,'CPS75');assert.equal(await p.evaluate(()=>S.items.length),5);
  await tap('#chooseGate');await tap('[data-gate="0"]');assert.equal((await state()).start,'普票');
  assert.equal(await L('#mapkey [data-do=passage],#photo,[data-do=choosePhoto]').count(),0);
  assert(!/时间规划|上传场地图/.test(await L('body').innerText()));
  await tools('booths');await tap('#lkWalk');await L('#nextSpot').waitFor();
  await tap('#asWish');await tap('#imports');await act('add');await L('#code').fill('Z99');await L('#book').fill('未匹配测试');await tap('#editor [type=submit]');
  const row='.treeEntry[data-booth="Z99"]';
  assert.equal(await L(row+' .tag.pending').innerText(),'核对摊号');
  await tap('#hint [data-do=todo]');await tap(row+' .idrow');assert.equal(await L('#code').inputValue(),'Z99');await noManual();
  await L('#code').fill('贰S16');await tap('#editor [type=submit]');await p.waitForTimeout(230);
  assert.equal(await L('#list .treeEntry').count(),6);assert.equal(await L(row).count(),0);
  await tap('#asRoute');await L('#nextSpot').waitFor();await noManual();await aligned();
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(name,'PASS offline CSP, gate, album, linked route pins, next leg, doors, zones, visits, pickups, independent days, restore, pending edits');
 }catch(err){await shot('error');console.error(name,errors,external,err.stack.slice(0,440));process.exitCode=1}
 finally{await ctx.close()}
}
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{await Promise.all([run(browser,390,844),run(browser,360,690,true)])}finally{await browser.close()}})().catch(e=>{console.error(e.message.slice(0,255));process.exitCode=1});
